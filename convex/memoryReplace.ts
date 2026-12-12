import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireOrg } from "./lib/auth";
import { memoryCounts } from "./lib/counts";

// `memories.remove` re-parents at most 100 cards that point at the one it
// deletes, so no card may collect more than that.
const MAX_REPLACED = 99;

// People can retire a card by pointing it at the card that replaces it, the
// dashboard twin of the agents' `supersede`. Both cards must be active, so a
// chain can never loop back on itself.
export const markReplaced = mutation({
  args: { id: v.id("memories"), replacedById: v.id("memories") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { orgId } = await requireOrg(ctx);
    const old = await ctx.db.get(args.id);
    const next = await ctx.db.get(args.replacedById);
    if (old === null || old.orgId !== orgId || next === null || next.orgId !== orgId) {
      throw new ConvexError("Memory not found");
    }
    if (old._id === next._id) {
      throw new ConvexError("A card can't replace itself. Pick a different card.");
    }
    if (old.supersededBy !== undefined) {
      throw new ConvexError("This card was already replaced.");
    }
    if (next.supersededBy !== undefined) {
      throw new ConvexError("That card was replaced too. Pick a card that is still active.");
    }
    const already = await ctx.db
      .query("memories")
      .withIndex("by_supersededBy", (q) => q.eq("supersededBy", next._id))
      .take(MAX_REPLACED + 1);
    if (already.length >= MAX_REPLACED) {
      throw new ConvexError("That card already replaces too many cards. Pick another one.");
    }
    await ctx.db.patch(old._id, { supersededBy: next._id });
    const updated = await ctx.db.get(old._id);
    // Keeps the filter-pill counts right; replaceOrInsert also covers rows the
    // one-off backfill hasn't reached yet.
    if (updated !== null) await memoryCounts.replaceOrInsert(ctx, old, updated);
    return null;
  },
});
