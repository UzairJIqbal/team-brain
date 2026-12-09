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
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: EMBEDDING_DIMENSIONS,
      filterFields: ["orgId", "orgRepo"],
    })
    .searchIndex("search_text", {
      searchField: "searchText",
      filterFields: ["orgId", "repo"],
    }),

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
    // The key's first successful MCP call, written once. Onboarding step 3
    // waits for it.
    firstCall: v.optional(
      v.object({ tool: mcpTool, resultCount: v.number(), at: v.number() }),
    ),
  })
    .index("by_keyHash", ["keyHash"])
    .index("by_orgId", ["orgId"]),
});
