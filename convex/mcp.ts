// Public actions behind the MCP route's four tools. Each takes the agent's raw
// key (from the route's Authorization header) and verifies it in Convex before
// touching data; the team comes from the key, never from the caller.
import { ConvexError, v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, type ActionCtx } from "./_generated/server";
import type { AgentCaller } from "./agentKeys";
import { embeddingsEnabled, embedText } from "./embeddings";
import { hashKey } from "./lib/keys";
import { rateLimiter } from "./lib/limits";
import { agentMemory, LIMITS, memoryInput, memoryType, orgRepoKey } from "./lib/validators";

type AgentMemory = Infer<typeof agentMemory>;
const QUERY_MAX = 1000;
const OVERFETCH = 3;
// Reciprocal rank fusion constant; the usual default.
const RRF_K = 60;

function clamp(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new ConvexError(`limit must be a whole number from 1 to ${max}.`);
  }
  return value;
}

export const remember = action({
  args: { apiKey: v.string(), ...memoryInput.fields },
  returns: v.object({ id: v.id("memories") }),
  handler: async (ctx, { apiKey, ...memory }) => {
    const keyHash = await hashKey(apiKey);
    const id: Id<"memories"> = await ctx.runMutation(internal.memories.rememberWithKey, {
      keyHash,
      memory,
    });
    return { id };
  },
});

export const supersede = action({
  args: { apiKey: v.string(), oldId: v.string(), ...memoryInput.fields },
  returns: v.object({ id: v.id("memories"), replaced: v.string() }),
  handler: async (ctx, { apiKey, oldId, ...memory }) => {
    const keyHash = await hashKey(apiKey);
    const id: Id<"memories"> = await ctx.runMutation(internal.memories.supersedeWithKey, {
      keyHash,
      oldId,
      memory,
    });
    return { id, replaced: oldId };
  },
});

export const recall = action({
  args: {
    apiKey: v.string(),
    query: v.string(),
    repo: v.optional(v.string()),
    types: v.optional(v.array(memoryType)),
    limit: v.optional(v.number()),
  },
  returns: v.array(agentMemory),
  handler: async (ctx, args) => {
    const search = parseRecallArgs(args);
    const caller: AgentCaller = await ctx.runMutation(internal.agentKeys.authenticate, {
      keyHash: await hashKey(args.apiKey),
    });
    const { hits } = await searchMemories(ctx, caller.orgId, search);
    const results = hits.map((h) => h.memory);
    await logRecalls(ctx, caller, search.query, results);
    await logFirstCall(ctx, caller, "recall", results.length);
    return results;
  },
});

type RecallSearch = {
  query: string;
  repo: string | undefined;
  types: Infer<typeof memoryType>[] | undefined;
  limit: number;
};

// Validates and normalizes recall's arguments. Shared with the dashboard's
// recall playground, so both reject the same inputs.
export function parseRecallArgs(args: {
  query: string;
  repo?: string;
  types?: Infer<typeof memoryType>[];
  limit?: number;
}): RecallSearch {
  const query = args.query.trim();
  if (!query) throw new ConvexError("query is required: describe the task you are starting.");
  if (query.length > QUERY_MAX) {
    throw new ConvexError(`query is too long: max ${QUERY_MAX} characters.`);
  }
  return {
    query,
    repo: args.repo?.trim() || undefined,
    types: args.types,
    limit: clamp(args.limit, LIMITS.recallDefault, LIMITS.recallMax),
  };
}

export type RecallHit = {
  memory: AgentMemory;
  // Fused rank score scaled to 0..1: 1 means first in every search that ran.
  score: number;
  matched: { vector: boolean; text: boolean };
};

export type RecallSearchResult = {
  hits: RecallHit[];
  // Matches left out because a newer memory replaced them.
  hidden: number;
  // "off": no Gemini key; "capped": daily embedding cap; "failed": Gemini errored.
  vector: "used" | "off" | "capped" | "failed";
};

// The search behind the MCP `recall` tool: full text and vector search, fused.
// The vector half is skipped (text-only recall) without a Gemini key, over the
// daily embedding cap, or if the embedding call fails.
export async function searchMemories(
  ctx: ActionCtx,
  orgId: string,
  { query, repo, types, limit }: RecallSearch,
  // Extra gate on the vector half, checked before the shared `embed` cap so a
  // refusal doesn't spend it. The playground uses it for its own slice.
  mayEmbed: () => Promise<boolean> = async () => true,
): Promise<RecallSearchResult> {
  const candidates = limit * OVERFETCH;

  const text: { hits: AgentMemory[]; hiddenIds: Id<"memories">[] } = await ctx.runQuery(
    internal.memories.textSearch,
    { orgId, query, repo, types, limit: candidates },
  );

  let vector: RecallSearchResult["vector"] = "off";
  let vectorHalf: { hits: AgentMemory[]; hiddenIds: Id<"memories">[] } = { hits: [], hiddenIds: [] };
  if (embeddingsEnabled()) {
    const allowed = (await mayEmbed()) && (await rateLimiter.limit(ctx, "embed", { key: orgId })).ok;
    vector = allowed ? "failed" : "capped";
    const embedding = allowed ? await embedText(query, "RETRIEVAL_QUERY") : null;
    if (embedding !== null) {
      vector = "used";
      const results = await ctx.vectorSearch("memories", "by_embedding", {
        vector: embedding,
        limit: candidates,
        filter: (q) =>
          repo === undefined ? q.eq("orgId", orgId) : q.eq("orgRepo", orgRepoKey(orgId, repo)),
      });
      vectorHalf = await ctx.runQuery(internal.memories.hydrate, {
        orgId,
        ids: results.map((r) => r._id),
        types,
      });
    }
  }

  const rankings = [text.hits, vectorHalf.hits];
  const hits = fuse(rankings, vector === "used" ? 2 : 1).slice(0, limit).map((h) => ({
    ...h,
    matched: {
      text: text.hits.some((m) => m.id === h.memory.id),
      vector: vectorHalf.hits.some((m) => m.id === h.memory.id),
    },
  }));
  const hidden = new Set([...text.hiddenIds, ...vectorHalf.hiddenIds]).size;
  return { hits, hidden, vector };
}

// Records which cards the agent got back, for "Recalled N times". Scheduled,
// so the agent's response never waits on the write.
async function logRecalls(ctx: ActionCtx, caller: AgentCaller, query: string, items: AgentMemory[]) {
  if (items.length === 0) return;
  await ctx.scheduler.runAfter(0, internal.recallEvents.log, {
    orgId: caller.orgId,
    agentKeyId: caller.keyId,
    agentLabel: caller.label,
    query,
    memoryIds: items.map((m) => m.id),
  });
}

// Marks the key connected (onboarding step 3) on its first successful read.
// Scheduled, like logRecalls, so the response doesn't wait.
async function logFirstCall(
  ctx: ActionCtx,
  caller: AgentCaller,
  tool: "recall" | "list_decisions",
  resultCount: number,
) {
  if (!caller.firstCallPending) return;
  await ctx.scheduler.runAfter(0, internal.agentKeys.recordFirstCall, {
    keyId: caller.keyId,
    tool,
    resultCount,
  });
}

// Reciprocal rank fusion: items ranked high by either search rise to the top.
// Scores are divided by the best possible total (first in all `searches`).
function fuse(rankings: AgentMemory[][], searches: number) {
  const scores = new Map<string, { memory: AgentMemory; score: number }>();
  for (const ranking of rankings) {
    ranking.forEach((memory, rank) => {
      const entry = scores.get(memory.id) ?? { memory, score: 0 };
      entry.score += 1 / (RRF_K + rank + 1);
      scores.set(memory.id, entry);
    });
  }
  const best = searches / (RRF_K + 1);
  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .map((e) => ({ memory: e.memory, score: Math.min(1, e.score / best) }));
}

export const listDecisions = action({
  args: {
    apiKey: v.string(),
    repo: v.optional(v.string()),
    cursor: v.optional(v.union(v.string(), v.null())),
    limit: v.optional(v.number()),
  },
  returns: v.object({ items: v.array(agentMemory), nextCursor: v.union(v.string(), v.null()) }),
  handler: async (ctx, args) => {
    const numItems = clamp(args.limit, LIMITS.pageDefault, LIMITS.pageMax);
    const caller: AgentCaller = await ctx.runMutation(internal.agentKeys.authenticate, {
      keyHash: await hashKey(args.apiKey),
    });
    const result: { page: AgentMemory[]; isDone: boolean; continueCursor: string } =
      await ctx.runQuery(internal.memories.listDecisionsForOrg, {
      orgId: caller.orgId,
      repo: args.repo?.trim() || undefined,
      paginationOpts: { numItems, cursor: args.cursor ?? null },
    });
    await logRecalls(ctx, caller, "list_decisions", result.page);
    await logFirstCall(ctx, caller, "list_decisions", result.page.length);
    return { items: result.page, nextCursor: result.isDone ? null : result.continueCursor };
  },
});
