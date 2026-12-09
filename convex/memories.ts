import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { ConvexError, v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { recordFirstCallIfNeeded, requireAgentKey, type AgentCaller } from "./agentKeys";
import { requireOrg } from "./lib/auth";
import { rateLimiter } from "./lib/limits";
import {
  agentMemory,
  LIMITS,
  memoryInput,
  memoryType,
  orgRepoKey,
  publicMemory,
} from "./lib/validators";
import { EMBEDDING_DIMENSIONS } from "./schema";

type MemoryInput = Infer<typeof memoryInput>;
type MemoryType = Infer<typeof memoryType>;

// ---------- shaping ----------

function toPublicMemory(m: Doc<"memories">): Infer<typeof publicMemory> {
  return {
    _id: m._id,
    _creationTime: m._creationTime,
    type: m.type,
    title: m.title,
    body: m.body,
    repo: m.repo,
    files: m.files,
    commitSha: m.commitSha,
    sessionId: m.sessionId,
    tags: m.tags,
    agentKeyId: m.agentKeyId,
    agentLabel: m.agentLabel,
    supersededBy: m.supersededBy,
    hasEmbedding: m.embedding !== undefined,
  };
}

export function toAgentMemory(m: Doc<"memories">): Infer<typeof agentMemory> {
  const body =
    m.body.length > LIMITS.recallBodyMax ? `${m.body.slice(0, LIMITS.recallBodyMax)}…` : m.body;
  return {
    id: m._id,
    type: m.type,
    title: m.title,
    body,
    provenance: {
      agent: m.agentLabel,
      repo: m.repo,
      files: m.files,
      commitSha: m.commitSha,
      sessionId: m.sessionId,
    },
    tags: m.tags,
    createdAt: new Date(m._creationTime).toISOString(),
  };
}

// ---------- writing (agents) ----------

function optionalText(value: string | undefined, name: string, max: number): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw new ConvexError(`${name} is too long: max ${max} characters, got ${trimmed.length}.`);
  }
  return trimmed || undefined;
}

function textList(values: string[] | undefined, name: string, maxItems: number, maxEach: number) {
  const list = (values ?? []).map((s) => s.trim()).filter(Boolean);
  if (list.length > maxItems) {
    throw new ConvexError(`Too many ${name}: max ${maxItems}, got ${list.length}.`);
  }
  for (const item of list) {
    if (item.length > maxEach) {
      throw new ConvexError(`Each of ${name} must be at most ${maxEach} characters.`);
    }
  }
  return [...new Set(list)];
}

function validateMemoryInput(input: MemoryInput) {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title) throw new ConvexError("title is required: one line naming what was learned.");
  if (!body) throw new ConvexError("body is required: what happened and why it matters.");
  if (title.length > LIMITS.titleMax) {
    throw new ConvexError(`title is too long: max ${LIMITS.titleMax} characters, got ${title.length}.`);
  }
  if (body.length > LIMITS.bodyMax) {
    throw new ConvexError(
      `body is too long: max ${LIMITS.bodyMax} characters, got ${body.length}. Keep only the essential facts.`,
    );
  }
  return {
    type: input.type,
    title,
    body,
    repo: optionalText(input.repo, "repo", LIMITS.repoMax),
    files: textList(input.files, "files", LIMITS.filesMax, LIMITS.fileMax),
    commitSha: optionalText(input.commitSha, "commitSha", LIMITS.idMax),
    sessionId: optionalText(input.sessionId, "sessionId", LIMITS.idMax),
    tags: textList(input.tags, "tags", LIMITS.tagsMax, LIMITS.tagMax),
  };
}

// Validates, enforces the daily caps, inserts, and schedules the embedding.
async function insertMemory(
  ctx: MutationCtx,
  caller: AgentCaller,
  input: MemoryInput,
): Promise<Id<"memories">> {
  const fields = validateMemoryInput(input);
  const status = await rateLimiter.limit(ctx, "remember", { key: caller.orgId });
  if (!status.ok) {
    throw new ConvexError(
      "Daily memory limit reached for this team. Try again tomorrow, or ask a teammate to raise the cap.",
    );
  }
  const id = await ctx.db.insert("memories", {
    ...fields,
    orgId: caller.orgId,
    agentKeyId: caller.keyId,
    agentLabel: caller.label,
    searchText: `${fields.title}\n\n${fields.body}`,
    orgRepo: orgRepoKey(caller.orgId, fields.repo),
  });
  // Over the embedding cap the memory is still saved; full text still finds it.
  const embed = await rateLimiter.limit(ctx, "embed", { key: caller.orgId });
  if (embed.ok) {
    await ctx.scheduler.runAfter(0, internal.embeddings.embedMemory, { memoryId: id });
  } else {
    console.warn(`Embedding cap reached for org; memory ${id} saved without embedding`);
  }
  return id;
}

export const rememberWithKey = internalMutation({
  args: { keyHash: v.string(), memory: memoryInput },
  returns: v.id("memories"),
  handler: async (ctx, args) => {
    const caller = await requireAgentKey(ctx, args.keyHash);
    const id = await insertMemory(ctx, caller, args.memory);
    await recordFirstCallIfNeeded(ctx, caller, "remember", 1);
    return id;
  },
});

export const supersedeWithKey = internalMutation({
  args: { keyHash: v.string(), oldId: v.string(), memory: memoryInput },
  returns: v.id("memories"),
  handler: async (ctx, args) => {
    const caller = await requireAgentKey(ctx, args.keyHash);
    const oldId = ctx.db.normalizeId("memories", args.oldId);
    const old = oldId === null ? null : await ctx.db.get(oldId);
    if (old === null || old.orgId !== caller.orgId) {
      throw new ConvexError(`No memory with id "${args.oldId}". Use an id returned by recall.`);
    }
    if (old.supersededBy !== undefined) {
      throw new ConvexError(
        `Memory "${args.oldId}" was already replaced by "${old.supersededBy}". Supersede that one instead.`,
      );
    }
    const newId = await insertMemory(ctx, caller, {
      ...args.memory,
      repo: args.memory.repo?.trim() || old.repo,
    });
    await ctx.db.patch(old._id, { supersededBy: newId });
    await recordFirstCallIfNeeded(ctx, caller, "supersede", 1);
    return newId;
  },
});

// ---------- reading (recall internals) ----------

// Full text half of recall. Returns active memories, best match first.
export const textSearch = internalQuery({
  args: {
    orgId: v.string(),
    query: v.string(),
    repo: v.optional(v.string()),
    types: v.optional(v.array(memoryType)),
    limit: v.number(),
  },
  returns: v.array(agentMemory),
  handler: async (ctx, args) => {
    const hits = await ctx.db
      .query("memories")
      .withSearchIndex("search_text", (q) => {
        const scoped = q.search("searchText", args.query).eq("orgId", args.orgId);
        return args.repo === undefined ? scoped : scoped.eq("repo", args.repo);
      })
      .take(args.limit);
    return hits.filter((m) => isRecallable(m, args.orgId, args.types)).map(toAgentMemory);
  },
});

// Loads vector search hits, keeping their order and re-checking the org.
export const hydrate = internalQuery({
  args: {
    orgId: v.string(),
    ids: v.array(v.id("memories")),
    types: v.optional(v.array(memoryType)),
  },
  returns: v.array(agentMemory),
  handler: async (ctx, args) => {
    const docs = await Promise.all(args.ids.map((id) => ctx.db.get(id)));
    return docs
      .filter((m): m is Doc<"memories"> => m !== null && isRecallable(m, args.orgId, args.types))
      .map(toAgentMemory);
  },
});

function isRecallable(m: Doc<"memories">, orgId: string, types: MemoryType[] | undefined) {
  return (
    m.orgId === orgId &&
    m.supersededBy === undefined &&
    (types === undefined || types.length === 0 || types.includes(m.type))
  );
}

// Active decisions and conventions, newest first. Pages may be short because
// type and status are filtered after the index; the cursor still advances.
export const listDecisionsForOrg = internalQuery({
  args: {
    orgId: v.string(),
    repo: v.optional(v.string()),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(agentMemory),
  handler: async (ctx, args) => {
    const indexed =
      args.repo === undefined
        ? ctx.db.query("memories").withIndex("by_orgId", (q) => q.eq("orgId", args.orgId))
        : ctx.db
            .query("memories")
            .withIndex("by_orgId_and_repo", (q) => q.eq("orgId", args.orgId).eq("repo", args.repo));
    const result = await indexed
      .order("desc")
      .filter((q) =>
        q.and(
          q.eq(q.field("supersededBy"), undefined),
          q.or(q.eq(q.field("type"), "decision"), q.eq(q.field("type"), "convention")),
        ),
      )
      .paginate(args.paginationOpts);
    return { ...result, page: result.page.map(toAgentMemory) };
  },
});

// ---------- embeddings internals ----------

export const getForEmbedding = internalQuery({
  args: { memoryId: v.id("memories") },
  returns: v.union(v.null(), v.object({ text: v.string(), hasEmbedding: v.boolean() })),
  handler: async (ctx, args) => {
    const m = await ctx.db.get(args.memoryId);
    if (m === null) return null;
    return { text: `${m.title}\n\n${m.body}`, hasEmbedding: m.embedding !== undefined };
  },
});

export const setEmbedding = internalMutation({
  args: { memoryId: v.id("memories"), embedding: v.array(v.float64()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.embedding.length !== EMBEDDING_DIMENSIONS) {
      throw new Error(`Expected ${EMBEDDING_DIMENSIONS} dimensions, got ${args.embedding.length}`);
    }
    // The memory may have been deleted while the embedding was being made.
    const m = await ctx.db.get(args.memoryId);
    if (m !== null) {
      await ctx.db.patch(m._id, { embedding: args.embedding });
    }
    return null;
  },
});

// Memories still missing an embedding (failed or capped). Scans newest first;
// meant for the occasional manual backfill, not the request path.
export const missingEmbeddings = internalQuery({
  args: { limit: v.number() },
  returns: v.array(v.object({ memoryId: v.id("memories"), orgId: v.string() })),
  handler: async (ctx, args) => {
    const docs = await ctx.db
      .query("memories")
      .order("desc")
      .filter((q) =>
        q.and(q.eq(q.field("embedding"), undefined), q.eq(q.field("supersededBy"), undefined)),
      )
      .take(args.limit);
    return docs.map((m) => ({ memoryId: m._id, orgId: m.orgId }));
  },
});

// Consumes one embedding from the org's daily cap. Used by backfill.
export const consumeEmbed = internalMutation({
  args: { orgId: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const status = await rateLimiter.limit(ctx, "embed", { key: args.orgId });
    return status.ok;
  },
});

// ---------- dashboard ----------

export const list = query({
  args: {
    paginationOpts: paginationOptsValidator,
    repo: v.optional(v.string()),
    type: v.optional(memoryType),
  },
  returns: paginationResultValidator(publicMemory),
  handler: async (ctx, args) => {
    const { orgId } = await requireOrg(ctx);
    const repo = args.repo?.trim() || undefined;
    const indexed =
      repo === undefined
        ? ctx.db.query("memories").withIndex("by_orgId", (q) => q.eq("orgId", orgId))
        : ctx.db
            .query("memories")
            .withIndex("by_orgId_and_repo", (q) => q.eq("orgId", orgId).eq("repo", repo));
    const ordered = indexed.order("desc");
    const type = args.type;
    const result = await (type === undefined
      ? ordered
      : ordered.filter((q) => q.eq(q.field("type"), type))
    ).paginate(args.paginationOpts);
    return { ...result, page: result.page.map(toPublicMemory) };
  },
});

export const get = query({
  args: { id: v.id("memories") },
  returns: v.union(v.null(), publicMemory),
  handler: async (ctx, args) => {
    const { orgId } = await requireOrg(ctx);
    const m = await ctx.db.get(args.id);
    return m === null || m.orgId !== orgId ? null : toPublicMemory(m);
  },
});

// Only people delete, from the dashboard. A memory this one replaced becomes
// active again, since its replacement is gone.
export const remove = mutation({
  args: { id: v.id("memories") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { orgId } = await requireOrg(ctx);
    const m = await ctx.db.get(args.id);
    if (m === null || m.orgId !== orgId) {
      throw new ConvexError("Memory not found");
    }
    const replaced = await ctx.db
      .query("memories")
      .withIndex("by_supersededBy", (q) => q.eq("supersededBy", m._id))
      .take(100);
    for (const old of replaced) {
      await ctx.db.patch(old._id, { supersededBy: undefined });
    }
    await ctx.db.delete(m._id);
    return null;
  },
});
