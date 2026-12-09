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
    const query = args.query.trim();
    if (!query) throw new ConvexError("query is required: describe the task you are starting.");
    if (query.length > QUERY_MAX) {
      throw new ConvexError(`query is too long: max ${QUERY_MAX} characters.`);
    }
    const limit = clamp(args.limit, LIMITS.recallDefault, LIMITS.recallMax);
    const repo = args.repo?.trim() || undefined;

    const caller: AgentCaller = await ctx.runMutation(internal.agentKeys.authenticate, {
      keyHash: await hashKey(args.apiKey),
    });
    const { orgId } = caller;
    const candidates = limit * OVERFETCH;

    const textHits: AgentMemory[] = await ctx.runQuery(internal.memories.textSearch, {
      orgId,
      query,
      repo,
      types: args.types,
      limit: candidates,
    });

    // Vector half: skipped (text-only recall) without a Gemini key, over the
    // daily embedding cap, or if the embedding call fails.
    let vectorHits: AgentMemory[] = [];
    if (embeddingsEnabled()) {
      const status = await rateLimiter.limit(ctx, "embed", { key: orgId });
      const vector = status.ok ? await embedText(query, "RETRIEVAL_QUERY") : null;
      if (vector !== null) {
        const results = await ctx.vectorSearch("memories", "by_embedding", {
          vector,
          limit: candidates,
          filter: (q) =>
            repo === undefined ? q.eq("orgId", orgId) : q.eq("orgRepo", orgRepoKey(orgId, repo)),
        });
        vectorHits = await ctx.runQuery(internal.memories.hydrate, {
          orgId,
          ids: results.map((r) => r._id),
          types: args.types,
        });
      }
    }

    const results = fuse([textHits, vectorHits]).slice(0, limit);
    await logRecalls(ctx, caller, query, results);
    await logFirstCall(ctx, caller, "recall", results.length);
    return results;
  },
});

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
function fuse(rankings: AgentMemory[][]): AgentMemory[] {
  const scores = new Map<string, { item: AgentMemory; score: number }>();
  for (const ranking of rankings) {
    ranking.forEach((item, rank) => {
      const entry = scores.get(item.id) ?? { item, score: 0 };
      entry.score += 1 / (RRF_K + rank + 1);
      scores.set(item.id, entry);
    });
  }
  return [...scores.values()].sort((a, b) => b.score - a.score).map((e) => e.item);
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
