import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { ConvexError } from "convex/values"
import { z } from "zod"

import { api } from "@/convex/_generated/api"
import { LIMITS } from "@/convex/lib/validators"
import { toToolFailure } from "./errors"

/** The slice of ConvexHttpClient the tools use, so tests can stub it. */
export type ConvexCaller = {
  action: (ref: never, args: never) => Promise<unknown>
}

const memoryType = z.enum(["decision", "failed_approach", "convention", "gotcha"])

const memoryFields = {
  type: memoryType.describe(
    "decision: a choice and why. failed_approach: something tried that did not work. convention: how this codebase does things. gotcha: a surprising trap."
  ),
  title: z.string().min(1).max(LIMITS.titleMax).describe("One line a teammate can scan."),
  body: z.string().min(1).max(LIMITS.bodyMax).describe("What happened and why it matters."),
  repo: z.string().max(LIMITS.repoMax).optional().describe("Repo name, e.g. acme/web."),
  files: z.array(z.string().max(LIMITS.fileMax)).max(LIMITS.filesMax).optional(),
  commit: z.string().max(100).optional().describe("Commit sha this relates to."),
  session_id: z.string().max(LIMITS.idMax).optional().describe("Your agent session id."),
  tags: z.array(z.string().max(LIMITS.tagMax)).max(LIMITS.tagsMax).optional(),
}

/** MCP field names (snake_case) to the Convex action's (camelCase). */
function toMemory(args: Record<string, unknown>) {
  const { commit, session_id, ...rest } = args
  return { ...rest, commitSha: commit, sessionId: session_id }
}

export type AuthState = { failed: boolean }

/**
 * One server per request. The agent's key rides along to every Convex action,
 * which verifies it and picks the team; nothing here decides who the caller is.
 */
export function createMcpServer(apiKey: string, convex: ConvexCaller, auth: AuthState) {
  const server = new McpServer({ name: "team-brain", version: "1.0.0" })

  function register(
    name: string,
    description: string,
    shape: z.ZodRawShape,
    run: (args: Record<string, unknown>) => Promise<unknown>,
    readOnly: boolean
  ) {
    // The SDK has already validated `args` against `shape` by the time this runs.
    const handler = async (args: Record<string, unknown>) => {
      try {
        const result = await run(args)
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] }
      } catch (err) {
        const failure = toToolFailure(err)
        if (failure.auth) auth.failed = true
        else if (!(err instanceof ConvexError)) console.error("mcp tool failed:", name)
        return { isError: true, content: [{ type: "text" as const, text: failure.message }] }
      }
    }
    server.registerTool(
      name,
      { description, inputSchema: shape, annotations: { readOnlyHint: readOnly, destructiveHint: false } },
      handler as never
    )
  }

  const call = (ref: unknown, args: Record<string, unknown>) =>
    convex.action(ref as never, { apiKey, ...args } as never)

  register(
    "remember",
    "Save one memory for your team. Call it after a failed attempt, a decision, or a surprising gotcha, so no one repeats it.",
    memoryFields,
    (args) => call(api.mcp.remember, toMemory(args)),
    false
  )

  register(
    "recall",
    "Find saved team memories relevant to a task. Call it before you start a task, with the task in one line.",
    {
      query: z.string().min(1).max(1000).describe("The task, in one line."),
      repo: z.string().max(LIMITS.repoMax).optional(),
      types: z.array(memoryType).optional(),
      limit: z.number().int().min(1).max(LIMITS.recallMax).optional().describe(`Default ${LIMITS.recallDefault}.`),
    },
    (args) => call(api.mcp.recall, args),
    true
  )

  register(
    "list_decisions",
    "List the active decisions and conventions for a repo, newest first. Pass the returned nextCursor to get more.",
    {
      repo: z.string().max(LIMITS.repoMax).optional(),
      cursor: z.string().nullable().optional(),
      limit: z.number().int().min(1).max(LIMITS.pageMax).optional().describe(`Default ${LIMITS.pageDefault}.`),
    },
    (args) => call(api.mcp.listDecisions, args),
    true
  )

  register(
    "supersede",
    "Replace an old memory that is no longer true with a new one. The old one stops showing up in recall.",
    { old_id: z.string().min(1).max(LIMITS.idMax).describe("Id of the memory being replaced."), ...memoryFields },
    ({ old_id, ...memory }) => call(api.mcp.supersede, { oldId: old_id, ...toMemory(memory) }),
    false
  )

  return server
}
