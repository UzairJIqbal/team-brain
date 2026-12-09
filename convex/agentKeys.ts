import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { requireOrg } from "./lib/auth";
import { generateRawKey, hashKey } from "./lib/keys";
import { LIMITS } from "./lib/validators";

const KEYS_LIST_MAX = 100;
const LAST_USED_RESOLUTION_MS = 60_000;

const publicKey = v.object({
  _id: v.id("agentKeys"),
  _creationTime: v.number(),
  label: v.string(),
  keyPrefix: v.string(),
  createdBy: v.string(),
  lastUsedAt: v.optional(v.number()),
  revokedAt: v.optional(v.number()),
});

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
    }));
  },
});

// Dashboard: create a key and return the raw value exactly once. An action,
// not a mutation, because only actions get real (unseeded) randomness.
export const create = action({
  args: { label: v.string() },
  returns: v.object({ keyId: v.id("agentKeys"), rawKey: v.string(), keyPrefix: v.string() }),
  handler: async (ctx, args) => {
    await requireOrg(ctx);
    const { rawKey, keyPrefix } = generateRawKey();
    const keyHash = await hashKey(rawKey);
    const keyId: Id<"agentKeys"> = await ctx.runMutation(internal.agentKeys.insert, {
      label: args.label,
      keyPrefix,
      keyHash,
    });
    return { keyId, rawKey, keyPrefix };
  },
});

// Called by `create`. Re-derives the org from the caller's identity, which
// actions pass through to the mutations they run.
export const insert = internalMutation({
  args: { label: v.string(), keyPrefix: v.string(), keyHash: v.string() },
  returns: v.id("agentKeys"),
  handler: async (ctx, args) => {
    const { orgId, userId } = await requireOrg(ctx);
    const label = args.label.trim();
    if (!label || label.length > LIMITS.labelMax) {
      throw new ConvexError(`Label must be 1 to ${LIMITS.labelMax} characters.`);
    }
    return await ctx.db.insert("agentKeys", {
      orgId,
      label,
      keyPrefix: args.keyPrefix,
      keyHash: args.keyHash,
      createdBy: userId,
    });
  },
});

// Dashboard: revoke a key. It fails on its next use.
export const revoke = mutation({
  args: { keyId: v.id("agentKeys") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { orgId } = await requireOrg(ctx);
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

export type AgentCaller = { keyId: Id<"agentKeys">; orgId: string; label: string };

// The one place an agent's team is decided: from its verified key, never from
// anything the caller says. Throws before any data is touched.
export async function requireAgentKey(ctx: MutationCtx, keyHash: string): Promise<AgentCaller> {
  const key = await ctx.db
    .query("agentKeys")
    .withIndex("by_keyHash", (q) => q.eq("keyHash", keyHash))
    .unique();
  if (key === null || key.revokedAt !== undefined) {
    throw new ConvexError("Invalid or revoked agent key");
  }
  // Throttled so a busy agent doesn't contend on its key document.
  const now = Date.now();
  if (key.lastUsedAt === undefined || now - key.lastUsedAt > LAST_USED_RESOLUTION_MS) {
    await ctx.db.patch(key._id, { lastUsedAt: now });
  }
  return { keyId: key._id, orgId: key.orgId, label: key.label };
}

// For MCP actions that only read (recall, listDecisions): verify the key and
// mark it used, then hand back the org to scope the reads.
export const authenticate = internalMutation({
  args: { keyHash: v.string() },
  returns: v.object({ keyId: v.id("agentKeys"), orgId: v.string(), label: v.string() }),
  handler: async (ctx, args) => {
    return await requireAgentKey(ctx, args.keyHash);
  },
});

