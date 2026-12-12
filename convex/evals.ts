import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireAdmin, requireOrg } from "./lib/auth";
import { pairedStats } from "./lib/evalStats";
import { memoryType } from "./lib/validators";

const TASKS_MAX = 200;
const FIELD_MAX = 200;

const taskInput = v.object({
  taskKey: v.string(),
  mistake: v.string(),
  memoryType,
  withoutRepeated: v.boolean(),
  withRepeated: v.boolean(),
  scoredBy: v.union(v.literal("auto"), v.literal("judge")),
});

const runInput = {
  name: v.string(),
  taskSetVersion: v.string(),
  frozenOn: v.string(),
  settings: v.string(),
  tasks: v.array(taskInput),
};

const range = v.array(v.number());

async function insertRun(
  ctx: MutationCtx,
  orgId: string,
  importedBy: string | undefined,
  args: {
    name: string;
    taskSetVersion: string;
    frozenOn: string;
    settings: string;
    tasks: {
      taskKey: string;
      mistake: string;
      memoryType: "decision" | "failed_approach" | "convention" | "gotcha";
      withoutRepeated: boolean;
      withRepeated: boolean;
      scoredBy: "auto" | "judge";
    }[];
  },
): Promise<Id<"evalRuns">> {
  const { tasks, ...meta } = args;
  if (tasks.length === 0 || tasks.length > TASKS_MAX) {
    throw new ConvexError(`A run needs between 1 and ${TASKS_MAX} tasks.`);
  }
  for (const text of [meta.name, meta.taskSetVersion, meta.frozenOn, meta.settings]) {
    if (text.trim() === "" || text.length > FIELD_MAX) {
      throw new ConvexError(`Run details must be 1 to ${FIELD_MAX} characters.`);
    }
  }
  const keys = new Set<string>();
  for (const t of tasks) {
    if (t.taskKey.trim() === "" || t.taskKey.length > 20 || t.mistake.trim() === "" || t.mistake.length > FIELD_MAX) {
      throw new ConvexError(`Task "${t.taskKey}" has an invalid key or mistake.`);
    }
    if (keys.has(t.taskKey)) throw new ConvexError(`Duplicate task key ${t.taskKey}.`);
    keys.add(t.taskKey);
  }
  const runId = await ctx.db.insert("evalRuns", { orgId, importedBy, ...meta });
  for (const t of tasks) {
    await ctx.db.insert("evalTasks", { runId, orgId, ...t });
  }
  return runId;
}

// Import a finished paired run for the signed-in team. Admins only.
export const importRun = mutation({
  args: runInput,
  returns: v.id("evalRuns"),
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx);
    return await insertRun(ctx, caller.orgId, caller.userId, args);
  },
});

// For `npx convex run evals:importRunForOrg`, e.g. straight from an eval harness.
export const importRunForOrg = internalMutation({
  args: { orgId: v.string(), ...runInput },
  returns: v.id("evalRuns"),
  handler: async (ctx, { orgId, ...args }) => {
    return await insertRun(ctx, orgId, undefined, args);
  },
});

// The team's most recent run with its tasks and statistics, or null.
export const latest = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      name: v.string(),
      taskSetVersion: v.string(),
      frozenOn: v.string(),
      settings: v.string(),
      ranAt: v.number(),
      judgeCount: v.number(),
      stats: v.object({
        total: v.number(),
        withoutRepeated: v.number(),
        withRepeated: v.number(),
        fixed: v.number(),
        hurt: v.number(),
        same: v.number(),
        pValue: v.number(),
        withoutRange: range,
        withRange: range,
      }),
      tasks: v.array(taskInput),
    }),
  ),
  handler: async (ctx) => {
    const { orgId } = await requireOrg(ctx);
    const run = await ctx.db
      .query("evalRuns")
      .withIndex("by_orgId", (q) => q.eq("orgId", orgId))
      .order("desc")
      .first();
    if (run === null) return null;
    const rows = await ctx.db
      .query("evalTasks")
      .withIndex("by_runId", (q) => q.eq("runId", run._id))
      .take(TASKS_MAX);
    const tasks = rows
      .map(({ taskKey, mistake, memoryType, withoutRepeated, withRepeated, scoredBy }) => ({
        taskKey, mistake, memoryType, withoutRepeated, withRepeated, scoredBy,
      }))
      .sort((a, b) => a.taskKey.localeCompare(b.taskKey, undefined, { numeric: true }));
    return {
      name: run.name,
      taskSetVersion: run.taskSetVersion,
      frozenOn: run.frozenOn,
      settings: run.settings,
      ranAt: run._creationTime,
      judgeCount: tasks.filter((t) => t.scoredBy === "judge").length,
      stats: pairedStats(tasks),
      tasks,
    };
  },
});
