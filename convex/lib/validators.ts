import { v } from "convex/values";

export const memoryType = v.union(
  v.literal("decision"),
  v.literal("failed_approach"),
  v.literal("convention"),
  v.literal("gotcha"),
);

// Fields an agent sends when it saves a memory (MCP `remember`, and the new
// memory in `supersede`). Provenance (org, key) is added server-side.
export const memoryInput = v.object({
  type: memoryType,
  title: v.string(),
  body: v.string(),
  repo: v.optional(v.string()),
  files: v.optional(v.array(v.string())),
  commitSha: v.optional(v.string()),
  sessionId: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
});

// The four MCP tools, as recorded in an agent key's first call.
export const mcpTool = v.union(
  v.literal("remember"),
  v.literal("recall"),
  v.literal("list_decisions"),
  v.literal("supersede"),
);

// Validators can't check string length, so caps are enforced in code.
export const LIMITS = {
  titleMax: 200,
  bodyMax: 4000,
  repoMax: 200,
  filesMax: 50,
  fileMax: 300,
  tagsMax: 20,
  tagMax: 50,
  idMax: 100,
  labelMax: 100,
  savedWhereMax: 100,
  recallDefault: 5,
  recallMax: 20,
  recallBodyMax: 500,
  pageDefault: 20,
  pageMax: 50,
} as const;

// One vector filter field for "org and repo", since vector filters can't AND.
export function orgRepoKey(orgId: string, repo: string | undefined): string {
  return `${orgId}|${repo ?? ""}`;
}

// A memory as returned to the dashboard: no embedding or internal helper fields.
export const publicMemory = v.object({
  _id: v.id("memories"),
  _creationTime: v.number(),
  type: memoryType,
  title: v.string(),
  body: v.string(),
  repo: v.optional(v.string()),
  files: v.array(v.string()),
  commitSha: v.optional(v.string()),
  sessionId: v.optional(v.string()),
  tags: v.array(v.string()),
  agentKeyId: v.id("agentKeys"),
  agentLabel: v.string(),
  supersededBy: v.optional(v.id("memories")),
  hasEmbedding: v.boolean(),
});

// A short memory as returned to an agent by `recall` and `listDecisions`.
export const agentMemory = v.object({
  id: v.id("memories"),
  type: memoryType,
  title: v.string(),
  body: v.string(),
  provenance: v.object({
    agent: v.string(),
    repo: v.optional(v.string()),
    files: v.array(v.string()),
    commitSha: v.optional(v.string()),
    sessionId: v.optional(v.string()),
  }),
  tags: v.array(v.string()),
  createdAt: v.string(),
});
