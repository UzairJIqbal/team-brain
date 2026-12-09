import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";

const QUERY_MAX = 120;
const DELETE_BATCH = 200;

// Scheduled by the MCP read tools once their response is ready. The org and
// key come from the verified caller, never from the agent.
export const log = internalMutation({
  args: {
    orgId: v.string(),
    agentKeyId: v.id("agentKeys"),
    agentLabel: v.string(),
    query: v.string(),
    memoryIds: v.array(v.id("memories")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const query =
      args.query.length > QUERY_MAX ? `${args.query.slice(0, QUERY_MAX - 1)}…` : args.query;
    for (const memoryId of new Set(args.memoryIds)) {
      // The memory may have been deleted between the response and this write.
      const m = await ctx.db.get(memoryId);
      if (m === null || m.orgId !== args.orgId) continue;
      await ctx.db.insert("recallEvents", {
        orgId: args.orgId,
        memoryId,
        agentKeyId: args.agentKeyId,
        agentLabel: args.agentLabel,
        query,
      });
    }
    return null;
  },
});

// Deletes a memory's recall rows in batches, continuing in the background
// when there are more than one batch holds.
export async function deleteRecallEvents(ctx: MutationCtx, memoryId: Id<"memories">) {
  const rows = await ctx.db
    .query("recallEvents")
    .withIndex("by_memoryId", (q) => q.eq("memoryId", memoryId))
    .take(DELETE_BATCH);
  for (const row of rows) {
    await ctx.db.delete(row._id);
  }
  if (rows.length === DELETE_BATCH) {
    await ctx.scheduler.runAfter(0, internal.recallEvents.deleteForMemory, { memoryId });
  }
}

export const deleteForMemory = internalMutation({
  args: { memoryId: v.id("memories") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await deleteRecallEvents(ctx, args.memoryId);
    return null;
  },
});
