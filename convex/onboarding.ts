import { v } from "convex/values";
import { query } from "./_generated/server";
import { isAdmin, requireOrg } from "./lib/auth";

// Same cap as agentKeys.list: a team won't onboard with more keys than this.
const KEYS_SCAN_MAX = 100;

// Which onboarding step the active team is on:
// "key" (no usable key yet), "connect" (a key, but no agent has called with
// it), or "done" (some key has made its first call).
export const status = query({
  args: {},
  returns: v.object({
    step: v.union(v.literal("key"), v.literal("connect"), v.literal("done")),
    isAdmin: v.boolean(),
    // The newest unrevoked, non-retiring key, for step 3 to wait on.
    key: v.union(
      v.object({ _id: v.id("agentKeys"), label: v.string(), keyPrefix: v.string() }),
      v.null(),
    ),
  }),
  handler: async (ctx) => {
    const caller = await requireOrg(ctx);
    const keys = await ctx.db
      .query("agentKeys")
      .withIndex("by_orgId", (q) => q.eq("orgId", caller.orgId))
      .order("desc")
      .take(KEYS_SCAN_MAX);
    // A key being rotated out is on its way to failing, so step 3 never waits on it.
    const live = keys.find((k) => k.revokedAt === undefined && k.retireAt === undefined);
    const key = live ? { _id: live._id, label: live.label, keyPrefix: live.keyPrefix } : null;
    const step: "key" | "connect" | "done" = keys.some((k) => k.firstCall !== undefined) ? "done" : key ? "connect" : "key";
    return { step, isAdmin: isAdmin(caller), key };
  },
});
