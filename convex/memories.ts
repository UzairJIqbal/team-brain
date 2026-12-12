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
import { memoryCounts } from "./lib/counts";
import { rateLimiter } from "./lib/limits";
import {
  agentMemory,
  LIMITS,
  memoryInput,
  memoryType,
  orgRepoKey,
  publicMemory,
} from "./lib/validators";
import { deleteRecallEvents } from "./recallEvents";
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

function validateText(input: { title: string; body: string }) {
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
  return { title, body };
}

function validateMemoryInput(input: MemoryInput) {
  return {
    type: input.type,
    ...validateText(input),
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
  const doc = await ctx.db.get(id);
  if (doc !== null) await memoryCounts.insert(ctx, doc);
  await scheduleEmbedding(ctx, caller.orgId, id);
  return id;
}

// Over the embedding cap the memory is still saved; full text still finds it.
async function scheduleEmbedding(ctx: MutationCtx, orgId: string, memoryId: Id<"memories">) {
  const embed = await rateLimiter.limit(ctx, "embed", { key: orgId });
  if (embed.ok) {
    await ctx.scheduler.runAfter(0, internal.embeddings.embedMemory, { memoryId });
  } else {
    console.warn(`Embedding cap reached for org; memory ${memoryId} saved without embedding`);
  }
}

// Patches a memory and moves it in the counts aggregate in the same
// transaction. `replaceOrInsert` keeps writes working on rows the one-off
// backfill hasn't reached yet.
async function patchCounted(
  ctx: MutationCtx,
  old: Doc<"memories">,
  fields: Partial<Doc<"memories">>,
) {
  await ctx.db.patch(old._id, fields);
  const updated = await ctx.db.get(old._id);
  if (updated !== null) await memoryCounts.replaceOrInsert(ctx, old, updated);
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
    await patchCounted(ctx, old, { supersededBy: newId });
    await recordFirstCallIfNeeded(ctx, caller, "supersede", 1);
    return newId;
  },
});

// ---------- reading (recall internals) ----------

// What a recall half returns: the active matches in rank order, plus the ids of
// matches left out only because a newer memory replaced them.
const recallHalf = v.object({ hits: v.array(agentMemory), hiddenIds: v.array(v.id("memories")) });

function recallHalfOf(docs: Doc<"memories">[], orgId: string, types: MemoryType[] | undefined) {
  const hits: Doc<"memories">[] = [];
  const hiddenIds: Id<"memories">[] = [];
  for (const m of docs) {
    if (isRecallable(m, orgId, types)) hits.push(m);
    else if (m.orgId === orgId && m.supersededBy !== undefined && matchesTypes(m, types)) {
      hiddenIds.push(m._id);
    }
  }
  return { hits: hits.map(toAgentMemory), hiddenIds };
}

// Full text half of recall. Best match first.
export const textSearch = internalQuery({
  args: {
    orgId: v.string(),
    query: v.string(),
    repo: v.optional(v.string()),
    types: v.optional(v.array(memoryType)),
    limit: v.number(),
  },
  returns: recallHalf,
  handler: async (ctx, args) => {
    const docs = await ctx.db
      .query("memories")
      .withSearchIndex("search_text", (q) => {
        const scoped = q.search("searchText", args.query).eq("orgId", args.orgId);
        return args.repo === undefined ? scoped : scoped.eq("repo", args.repo);
      })
      .take(args.limit);
    return recallHalfOf(docs, args.orgId, args.types);
  },
});

// Loads vector search hits, keeping their order and re-checking the org.
export const hydrate = internalQuery({
  args: {
    orgId: v.string(),
    ids: v.array(v.id("memories")),
    types: v.optional(v.array(memoryType)),
  },
  returns: recallHalf,
  handler: async (ctx, args) => {
    const docs = await Promise.all(args.ids.map((id) => ctx.db.get(id)));
    return recallHalfOf(
      docs.filter((m): m is Doc<"memories"> => m !== null),
      args.orgId,
      args.types,
    );
  },
});

function matchesTypes(m: Doc<"memories">, types: MemoryType[] | undefined) {
  return types === undefined || types.length === 0 || types.includes(m.type);
}

function isRecallable(m: Doc<"memories">, orgId: string, types: MemoryType[] | undefined) {
  return m.orgId === orgId && m.supersededBy === undefined && matchesTypes(m, types);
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

// What gets embedded. setEmbedding compares against it to drop stale vectors.
function embeddingText(m: { title: string; body: string }) {
  return `${m.title}\n\n${m.body}`;
}

export const getForEmbedding = internalQuery({
  args: { memoryId: v.id("memories") },
  returns: v.union(v.null(), v.object({ text: v.string(), hasEmbedding: v.boolean() })),
  handler: async (ctx, args) => {
    const m = await ctx.db.get(args.memoryId);
    if (m === null) return null;
    return { text: embeddingText(m), hasEmbedding: m.embedding !== undefined };
  },
});

export const setEmbedding = internalMutation({
  args: {
    memoryId: v.id("memories"),
    embedding: v.array(v.float64()),
    // The text the vector was made from. A person may have edited the card since.
    text: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.embedding.length !== EMBEDDING_DIMENSIONS) {
      throw new Error(`Expected ${EMBEDDING_DIMENSIONS} dimensions, got ${args.embedding.length}`);
    }
    // The memory may have been deleted while the embedding was being made.
    const m = await ctx.db.get(args.memoryId);
    if (m !== null && embeddingText(m) === args.text) {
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

// Active cards, newest first, or best match first with `search`. Type, agent
// and status are filtered after the index, so pages may be short; the cursor
// still advances.
export const list = query({
  args: {
    paginationOpts: paginationOptsValidator,
    repo: v.optional(v.string()),
    type: v.optional(memoryType),
    agentKeyId: v.optional(v.id("agentKeys")),
    search: v.optional(v.string()),
  },
  returns: paginationResultValidator(publicMemory),
  handler: async (ctx, args) => {
    const { orgId } = await requireOrg(ctx);
    const repo = args.repo?.trim() || undefined;
    const search = args.search?.trim().slice(0, 200) || undefined;
    const { type, agentKeyId } = args;
    let result;
    if (search !== undefined) {
      result = await ctx.db
        .query("memories")
        .withSearchIndex("search_text", (q) => {
          const scoped = q.search("searchText", search).eq("orgId", orgId);
          return repo === undefined ? scoped : scoped.eq("repo", repo);
        })
        .filter((q) =>
          q.and(
            q.eq(q.field("supersededBy"), undefined),
            type === undefined ? true : q.eq(q.field("type"), type),
            agentKeyId === undefined ? true : q.eq(q.field("agentKeyId"), agentKeyId),
          ),
        )
        .paginate(args.paginationOpts);
    } else {
      // Every predicate but the agent sits in the index range; each index
      // keeps newest-first order because all its fields are matched exactly.
      const active = ctx.db.query("memories");
      const indexed =
        repo === undefined
          ? type === undefined
            ? active.withIndex("by_orgId_and_supersededBy", (q) =>
                q.eq("orgId", orgId).eq("supersededBy", undefined),
              )
            : active.withIndex("by_orgId_and_supersededBy_and_type", (q) =>
                q.eq("orgId", orgId).eq("supersededBy", undefined).eq("type", type),
              )
          : type === undefined
            ? active.withIndex("by_orgId_and_repo_and_supersededBy", (q) =>
                q.eq("orgId", orgId).eq("repo", repo).eq("supersededBy", undefined),
              )
            : active.withIndex("by_orgId_and_repo_and_supersededBy_and_type", (q) =>
                q.eq("orgId", orgId).eq("repo", repo).eq("supersededBy", undefined).eq("type", type),
              );
      const ordered = indexed.order("desc");
      result = await (
        agentKeyId === undefined
          ? ordered
          : ordered.filter((q) => q.eq(q.field("agentKeyId"), agentKeyId))
      ).paginate(args.paginationOpts);
    }
    return { ...result, page: result.page.map(toPublicMemory) };
  },
});

const TYPES: MemoryType[] = ["decision", "failed_approach", "convention", "gotcha"];

// Active cards per type for the filter pills, optionally within one repo.
export const counts = query({
  args: { repo: v.optional(v.string()) },
  returns: v.object({
    all: v.number(),
    decision: v.number(),
    failed_approach: v.number(),
    convention: v.number(),
    gotcha: v.number(),
  }),
  handler: async (ctx, args) => {
    const { orgId } = await requireOrg(ctx);
    const repo = args.repo?.trim() || undefined;
    const [decision, failed_approach, convention, gotcha] = await memoryCounts.countBatch(
      ctx,
      TYPES.map((type) => ({
        namespace: orgId,
        bounds: {
          prefix: repo === undefined ? ([1, type] as [number, string]) : ([1, type, repo] as const),
        },
      })),
    );
    return {
      all: decision + failed_approach + convention + gotcha,
      decision,
      failed_approach,
      convention,
      gotcha,
    };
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

const REPLACED_MAX = 5;
const RECALLS_LATEST = 5;
const RECALLS_COUNT_MAX = 100;

const recallRow = v.object({
  _id: v.id("recallEvents"),
  _creationTime: v.number(),
  agentLabel: v.string(),
  query: v.string(),
});

// Everything the detail panel shows for one card in the caller's team.
// Takes the id as a string because it comes from the page URL; a malformed or
// foreign id returns null instead of throwing.
export const detail = query({
  args: { id: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      memory: publicMemory,
      replaced: v.array(publicMemory),
      replacedBy: v.optional(v.object({ _id: v.id("memories"), title: v.string() })),
      recalls: v.object({
        count: v.number(),
        capped: v.boolean(),
        latest: v.array(recallRow),
      }),
    }),
  ),
  handler: async (ctx, args) => {
    const { orgId } = await requireOrg(ctx);
    const id = ctx.db.normalizeId("memories", args.id);
    const m = id === null ? null : await ctx.db.get(id);
    if (m === null || m.orgId !== orgId) return null;

    const replaced = await ctx.db
      .query("memories")
      .withIndex("by_supersededBy", (q) => q.eq("supersededBy", m._id))
      .order("desc")
      .take(REPLACED_MAX);

    const next = m.supersededBy === undefined ? null : await ctx.db.get(m.supersededBy);
    const replacedBy =
      next !== null && next.orgId === orgId ? { _id: next._id, title: next.title } : undefined;

    const recalls = await ctx.db
      .query("recallEvents")
      .withIndex("by_memoryId", (q) => q.eq("memoryId", m._id))
      .order("desc")
      .take(RECALLS_COUNT_MAX + 1);

    return {
      memory: toPublicMemory(m),
      replaced: replaced.filter((r) => r.orgId === orgId).map(toPublicMemory),
      replacedBy,
      recalls: {
        count: Math.min(recalls.length, RECALLS_COUNT_MAX),
        capped: recalls.length > RECALLS_COUNT_MAX,
        latest: recalls.slice(0, RECALLS_LATEST).map((r) => ({
          _id: r._id,
          _creationTime: r._creationTime,
          agentLabel: r.agentLabel,
          query: r.query,
        })),
      },
    };
  },
});

// People fix a card's type and wording from the dashboard. Provenance (agent,
// repo, commit, session, files) records who wrote it, so it isn't editable.
export const update = mutation({
  args: { id: v.id("memories"), type: memoryType, title: v.string(), body: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { orgId } = await requireOrg(ctx);
    const m = await ctx.db.get(args.id);
    if (m === null || m.orgId !== orgId) {
      throw new ConvexError("Memory not found");
    }
    const { title, body } = validateText(args);
    const textChanged = title !== m.title || body !== m.body;
    await patchCounted(ctx, m, {
      type: args.type,
      title,
      body,
      searchText: `${title}\n\n${body}`,
      ...(textChanged ? { embedding: undefined } : {}),
    });
    if (textChanged) await scheduleEmbedding(ctx, orgId, m._id);
    return null;
  },
});

// Only people delete, from the dashboard. A memory this one replaced moves up
// to this one's replacement, or becomes active again if there is none.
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
      await patchCounted(ctx, old, { supersededBy: m.supersededBy });
    }
    await deleteRecallEvents(ctx, m._id);
    await memoryCounts.deleteIfExists(ctx, m);
    await ctx.db.delete(m._id);
    return null;
  },
});

const BACKFILL_BATCH = 200;

// One-off: loads memories written before the counts aggregate existed.
// `npx convex run memories:backfillCounts` once per deployment; safe to re-run.
export const backfillCounts = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("memories")
      .paginate({ numItems: BACKFILL_BATCH, cursor: args.cursor ?? null });
    for (const doc of page.page) {
      await memoryCounts.insertIfDoesNotExist(ctx, doc);
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.memories.backfillCounts, {
        cursor: page.continueCursor,
      });
    }
    return null;
  },
});
