import { ConvexError, v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { requireAdmin, requireOrg } from "./lib/auth";
import { generateRawKey, hashKey } from "./lib/keys";
import { LIMITS, mcpTool } from "./lib/validators";

type McpTool = Infer<typeof mcpTool>;

const KEYS_LIST_MAX = 100;
const LAST_USED_RESOLUTION_MS = 60_000;
// How long a rotated-out key keeps working, so the agent can be reconfigured.
const ROTATION_GRACE_MS = 24 * 60 * 60 * 1000;

const publicKey = v.object({
  _id: v.id("agentKeys"),
  _creationTime: v.number(),
  label: v.string(),
  keyPrefix: v.string(),
  createdBy: v.string(),
  lastUsedAt: v.optional(v.number()),
  revokedAt: v.optional(v.number()),
  retireAt: v.optional(v.number()),
  savedWhere: v.optional(v.string()),
});

const firstCall = v.object({ tool: mcpTool, resultCount: v.number(), at: v.number() });

// Trimmed note, or undefined to clear it.
function cleanSavedWhere(value: string | undefined): string | undefined {
  const note = value?.trim();
  if (!note) return undefined;
  if (note.length > LIMITS.savedWhereMax) {
    throw new ConvexError(`"Where did you save it?" must be at most ${LIMITS.savedWhereMax} characters.`);
  }
  return note;
}

// Dashboard: the organization's keys, newest first. Never returns keyHash.
export const list = query({
  args: {},
  returns: v.array(publicKey),
  handler: async (ctx) => {
    const { orgId } = await requireOrg(ctx);
    const keys = await ctx.db
      .query("agentKeys")
      .withIndex("by_orgId", (q) => q.eq("orgId", orgId))
      .order("desc")
      .take(KEYS_LIST_MAX);
    return keys.map((k) => ({
      _id: k._id,
      _creationTime: k._creationTime,
      label: k.label,
      keyPrefix: k.keyPrefix,
      createdBy: k.createdBy,
      lastUsedAt: k.lastUsedAt,
      revokedAt: k.revokedAt,
      retireAt: k.retireAt,
      savedWhere: k.savedWhere,
    }));
  },
});

// Dashboard: create a key and return the raw value exactly once. An action,
// not a mutation, because only actions get real (unseeded) randomness.
// Admins only.
export const create = action({
  args: { label: v.string(), savedWhere: v.optional(v.string()) },
  returns: v.object({ keyId: v.id("agentKeys"), rawKey: v.string(), keyPrefix: v.string() }),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { rawKey, keyPrefix } = generateRawKey();
    const keyHash = await hashKey(rawKey);
    const keyId: Id<"agentKeys"> = await ctx.runMutation(internal.agentKeys.insert, {
      label: args.label,
      savedWhere: args.savedWhere,
      keyPrefix,
      keyHash,
    });
    return { keyId, rawKey, keyPrefix };
  },
});

// Called by `create`. Re-derives the org from the caller's identity, which
// actions pass through to the mutations they run.
export const insert = internalMutation({
  args: {
    label: v.string(),
    savedWhere: v.optional(v.string()),
    keyPrefix: v.string(),
    keyHash: v.string(),
  },
  returns: v.id("agentKeys"),
  handler: async (ctx, args) => {
    const { orgId, userId } = await requireAdmin(ctx);
    const label = args.label.trim();
    if (!label || label.length > LIMITS.labelMax) {
      throw new ConvexError(`Label must be 1 to ${LIMITS.labelMax} characters.`);
    }
    return await ctx.db.insert("agentKeys", {
      orgId,
      label,
      savedWhere: cleanSavedWhere(args.savedWhere),
      keyPrefix: args.keyPrefix,
      keyHash: args.keyHash,
      createdBy: userId,
    });
  },
});

// Dashboard: replace a key. The new key keeps the old one's label; the old one
// keeps working for a day, then fails like a revoked key. Admins only.
export const rotate = action({
  args: { keyId: v.id("agentKeys") },
  returns: v.object({ keyId: v.id("agentKeys"), rawKey: v.string(), keyPrefix: v.string() }),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { rawKey, keyPrefix } = generateRawKey();
    const keyHash = await hashKey(rawKey);
    const keyId: Id<"agentKeys"> = await ctx.runMutation(internal.agentKeys.insertRotated, {
      oldKeyId: args.keyId,
      keyPrefix,
      keyHash,
    });
    return { keyId, rawKey, keyPrefix };
  },
});

// Called by `rotate`. Issues the new key and schedules the old one's
// retirement in one transaction.
export const insertRotated = internalMutation({
  args: { oldKeyId: v.id("agentKeys"), keyPrefix: v.string(), keyHash: v.string() },
  returns: v.id("agentKeys"),
  handler: async (ctx, args) => {
    const { orgId, userId } = await requireAdmin(ctx);
    const old = await ctx.db.get(args.oldKeyId);
    if (old === null || old.orgId !== orgId) {
      throw new ConvexError("Key not found");
    }
    if (old.revokedAt !== undefined || (old.retireAt !== undefined && old.retireAt <= Date.now())) {
      throw new ConvexError("This key is already revoked.");
    }
    if (old.retireAt !== undefined) {
      throw new ConvexError("This key is already being rotated.");
    }
    await ctx.db.patch(old._id, { retireAt: Date.now() + ROTATION_GRACE_MS });
    return await ctx.db.insert("agentKeys", {
      orgId,
      label: old.label,
      keyPrefix: args.keyPrefix,
      keyHash: args.keyHash,
      createdBy: userId,
      rotatedFromId: old._id,
    });
  },
});

// Dashboard: revoke a key. It fails on its next use. Admins only.
export const revoke = mutation({
  args: { keyId: v.id("agentKeys") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { orgId } = await requireAdmin(ctx);
    const key = await ctx.db.get(args.keyId);
    if (key === null || key.orgId !== orgId) {
      throw new ConvexError("Key not found");
    }
    if (key.revokedAt === undefined) {
      await ctx.db.patch(key._id, { revokedAt: Date.now() });
    }
    return null;
  },
});

// Dashboard: set or clear the "Where did you save it?" note. Admins only.
export const setSavedWhere = mutation({
  args: { keyId: v.id("agentKeys"), savedWhere: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { orgId } = await requireAdmin(ctx);
    const key = await ctx.db.get(args.keyId);
    if (key === null || key.orgId !== orgId) {
      throw new ConvexError("Key not found");
    }
    await ctx.db.patch(key._id, { savedWhere: cleanSavedWhere(args.savedWhere) });
    return null;
  },
});

// Onboarding step 3: has this key made its first call yet? Reactive, so the
// page flips from "Waiting" to "Connected" on its own.
export const connection = query({
  args: { keyId: v.id("agentKeys") },
  returns: v.object({
    label: v.string(),
    revoked: v.boolean(),
    firstCall: v.union(firstCall, v.null()),
  }),
  handler: async (ctx, args) => {
    const { orgId } = await requireOrg(ctx);
    const key = await ctx.db.get(args.keyId);
    if (key === null || key.orgId !== orgId) {
      throw new ConvexError("Key not found");
    }
    return {
      label: key.label,
      revoked: key.revokedAt !== undefined,
      firstCall: key.firstCall ?? null,
    };
  },
});

// For write tools: record the first call in the same transaction as the write.
export async function recordFirstCallIfNeeded(
  ctx: MutationCtx,
  caller: AgentCaller,
  tool: McpTool,
  resultCount: number,
) {
  if (!caller.firstCallPending) return;
  await ctx.db.patch(caller.keyId, { firstCall: { tool, resultCount, at: Date.now() } });
}

// For read tools, scheduled after the response. Writes only if still empty,
// so racing first calls keep whichever landed first.
export const recordFirstCall = internalMutation({
  args: { keyId: v.id("agentKeys"), tool: mcpTool, resultCount: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const key = await ctx.db.get(args.keyId);
    if (key === null || key.firstCall !== undefined) return null;
    await ctx.db.patch(key._id, {
      firstCall: { tool: args.tool, resultCount: args.resultCount, at: Date.now() },
    });
    return null;
  },
});

export type AgentCaller = {
  keyId: Id<"agentKeys">;
  orgId: string;
  label: string;
  // True until the key's first successful call has been recorded.
  firstCallPending: boolean;
};

// The one place an agent's team is decided: from its verified key, never from
// anything the caller says. Throws before any data is touched.
export async function requireAgentKey(ctx: MutationCtx, keyHash: string): Promise<AgentCaller> {
  const key = await ctx.db
    .query("agentKeys")
    .withIndex("by_keyHash", (q) => q.eq("keyHash", keyHash))
    .unique();
  const now = Date.now();
  if (
    key === null ||
    key.revokedAt !== undefined ||
    (key.retireAt !== undefined && key.retireAt <= now)
  ) {
    throw new ConvexError("Invalid or revoked agent key");
  }
  // Throttled so a busy agent doesn't contend on its key document.
  if (key.lastUsedAt === undefined || now - key.lastUsedAt > LAST_USED_RESOLUTION_MS) {
    await ctx.db.patch(key._id, { lastUsedAt: now });
  }
  return {
    keyId: key._id,
    orgId: key.orgId,
    label: key.label,
    firstCallPending: key.firstCall === undefined,
  };
}

// For MCP actions that only read (recall, listDecisions): verify the key and
// mark it used, then hand back the org to scope the reads.
export const authenticate = internalMutation({
  args: { keyHash: v.string() },
  returns: v.object({
    keyId: v.id("agentKeys"),
    orgId: v.string(),
    label: v.string(),
    firstCallPending: v.boolean(),
  }),
  handler: async (ctx, args) => {
    return await requireAgentKey(ctx, args.keyHash);
  },
});

