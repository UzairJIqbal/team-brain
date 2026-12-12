import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { mcpTool, memoryType } from "./lib/validators";

// Must match the output_dimensionality sent to Gemini (convex/embeddings.ts).
export const EMBEDDING_DIMENSIONS = 768;

export default defineSchema({
  memories: defineTable({
    orgId: v.string(),
    type: memoryType,
    title: v.string(),
    body: v.string(),
    repo: v.optional(v.string()),
    files: v.array(v.string()),
    commitSha: v.optional(v.string()),
    sessionId: v.optional(v.string()),
    tags: v.array(v.string()),
    // Provenance: the key that wrote it, and its label at write time.
    agentKeyId: v.id("agentKeys"),
    agentLabel: v.string(),
    supersededBy: v.optional(v.id("memories")),
    embedding: v.optional(v.array(v.float64())),
    // `title + body`, so full text search covers both.
    searchText: v.string(),
    // `${orgId}|${repo}`: lets vector search filter by org and repo at once.
    orgRepo: v.string(),
  })
    .index("by_orgId", ["orgId"])
    .index("by_orgId_and_repo", ["orgId", "repo"])
    .index("by_supersededBy", ["supersededBy"])
    // Active cards newest first for the dashboard, with and without type/repo.
    .index("by_orgId_and_supersededBy", ["orgId", "supersededBy"])
    .index("by_orgId_and_supersededBy_and_type", ["orgId", "supersededBy", "type"])
    .index("by_orgId_and_repo_and_supersededBy", ["orgId", "repo", "supersededBy"])
    .index("by_orgId_and_repo_and_supersededBy_and_type", ["orgId", "repo", "supersededBy", "type"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: EMBEDDING_DIMENSIONS,
      filterFields: ["orgId", "orgRepo"],
    })
    .searchIndex("search_text", {
      searchField: "searchText",
      filterFields: ["orgId", "repo"],
    }),

  // One row per memory an agent got back from recall or list_decisions, for
  // "Recalled N times" on the dashboard. Written after the response is sent.
  recallEvents: defineTable({
    orgId: v.string(),
    memoryId: v.id("memories"),
    agentKeyId: v.id("agentKeys"),
    agentLabel: v.string(),
    // The recall query (trimmed), or the tool name for list_decisions.
    query: v.string(),
  })
    .index("by_memoryId", ["memoryId"])
    .index("by_orgId", ["orgId"]),

  agentKeys: defineTable({
    orgId: v.string(),
    label: v.string(),
    keyPrefix: v.string(),
    // SHA-256 hex of the raw key. The raw key is never stored.
    keyHash: v.string(),
    // Clerk user id of the person who created it.
    createdBy: v.string(),
    lastUsedAt: v.optional(v.number()),
    revokedAt: v.optional(v.number()),
    // Optional note from the new key dialog ("1Password, Team Brain vault").
    savedWhere: v.optional(v.string()),
    // Set on the key a rotation replaces: it keeps working until this time.
    retireAt: v.optional(v.number()),
    // Set on the key a rotation issued: the key it replaced.
    rotatedFromId: v.optional(v.id("agentKeys")),
    // The key's first successful MCP call, written once. Onboarding step 3
    // waits for it.
    firstCall: v.optional(
      v.object({ tool: mcpTool, resultCount: v.number(), at: v.number() }),
    ),
  })
    .index("by_keyHash", ["keyHash"])
    .index("by_orgId", ["orgId"]),

  // One paired eval run: the same task set run with and without memory.
  // Stats are derived from the tasks when read, never stored.
  evalRuns: defineTable({
    orgId: v.string(),
    name: v.string(),
    // "v1", and when that task set was frozen ("Dec 20").
    taskSetVersion: v.string(),
    frozenOn: v.string(),
    // Model and settings, same for both runs.
    settings: v.string(),
    // Clerk user id of the importer.
    importedBy: v.optional(v.string()),
  }).index("by_orgId", ["orgId"]),

  evalTasks: defineTable({
    runId: v.id("evalRuns"),
    orgId: v.string(),
    taskKey: v.string(),
    mistake: v.string(),
    // The kind of memory that should have been recalled.
    memoryType,
    // true = the agent repeated the mistake.
    withoutRepeated: v.boolean(),
    withRepeated: v.boolean(),
    scoredBy: v.union(v.literal("auto"), v.literal("judge")),
  }).index("by_runId", ["runId"]),
});
