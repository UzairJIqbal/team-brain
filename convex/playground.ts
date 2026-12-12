// The dashboard's recall playground: the same search the MCP `recall` tool
// runs, for a signed-in person instead of an agent key. It logs nothing, so
// trying a query never adds to a card's "Recalled N times" or marks a key
// connected.
import { ConvexError, v } from "convex/values";
import { action, query } from "./_generated/server";
import { requireOrg } from "./lib/auth";
import { rateLimiter } from "./lib/limits";
import { agentMemory, memoryType } from "./lib/validators";
import { parseRecallArgs, searchMemories, type RecallSearchResult } from "./mcp";

export const recall = action({
  args: {
    query: v.string(),
    repo: v.optional(v.string()),
    types: v.optional(v.array(memoryType)),
    limit: v.optional(v.number()),
  },
  returns: v.object({
    hits: v.array(
      v.object({
        memory: agentMemory,
        score: v.number(),
        matched: v.object({ vector: v.boolean(), text: v.boolean() }),
      }),
    ),
    hidden: v.number(),
    vector: v.union(v.literal("used"), v.literal("off"), v.literal("capped"), v.literal("failed")),
    tookMs: v.number(),
  }),
  handler: async (ctx, args) => {
    const { orgId, userId } = await requireOrg(ctx);
    const search = parseRecallArgs(args);
    const turn = await rateLimiter.limit(ctx, "playground", { key: userId });
    if (!turn.ok) {
      const seconds = Math.ceil(turn.retryAfter / 1000);
      throw new ConvexError(`Too many searches. Try again in ${seconds} second${seconds === 1 ? "" : "s"}.`);
    }
    const started = Date.now();
    const result: RecallSearchResult = await searchMemories(
      ctx,
      orgId,
      search,
      async () => (await rateLimiter.limit(ctx, "playgroundEmbed", { key: orgId })).ok,
    );
    return { ...result, tookMs: Date.now() - started };
  },
});

// Most repos the filter lists; a team with more can still type one in the MCP tool.
const REPOS_MAX = 50;

// The repos this team's cards belong to, for the playground's Repo filter. Hops
// along the by_orgId_and_repo index one distinct repo at a time, so the cost
// follows the number of repos, not the number of cards.
export const repos = query({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => {
    const { orgId } = await requireOrg(ctx);
    const found: string[] = [];
    let last = "";
    while (found.length < REPOS_MAX) {
      const next = await ctx.db
        .query("memories")
        .withIndex("by_orgId_and_repo", (q) => q.eq("orgId", orgId).gt("repo", last))
        .first();
      if (next?.repo === undefined) break;
      found.push(next.repo);
      last = next.repo;
    }
    return found;
  },
});
