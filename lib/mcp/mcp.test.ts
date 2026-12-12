import { ConvexError } from "convex/values"
import { getFunctionName } from "convex/server"
import { beforeEach, describe, expect, test, vi } from "vitest"

const actions: { name: string; args: Record<string, unknown> }[] = []
let respond: (name: string) => unknown = () => ({})

vi.mock("convex/browser", () => ({
  ConvexHttpClient: class {
    async action(ref: never, args: Record<string, unknown>) {
      const name = getFunctionName(ref)
      actions.push({ name, args })
      return respond(name)
    }
  },
}))

const { POST, GET } = await import("@/app/api/mcp/route")

process.env.NEXT_PUBLIC_CONVEX_URL = "https://example.convex.cloud"

function rpc(method: string, params: unknown, key: string | null = "tb_live_testkey") {
  return new Request("http://localhost/api/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(key ? { authorization: `Bearer ${key}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  })
}

const callTool = (name: string, args: Record<string, unknown>, key?: string | null) =>
  POST(rpc("tools/call", { name, arguments: args }, key))

beforeEach(() => {
  actions.length = 0
  respond = () => ({})
})

describe("/api/mcp", () => {
  test("no key: 401 and Convex is never called", async () => {
    const res = await callTool("recall", { query: "auth" }, null)
    expect(res.status).toBe(401)
    expect(actions).toHaveLength(0)
  })

  test("lists exactly the four tools", async () => {
    const res = await POST(rpc("tools/list", {}))
    const body = await res.json()
    expect(body.result.tools.map((t: { name: string }) => t.name).sort()).toEqual([
      "list_decisions",
      "recall",
      "remember",
      "supersede",
    ])
  })

  test("remember maps field names and forwards only the key", async () => {
    respond = () => ({ id: "m1" })
    const res = await callTool("remember", {
      type: "gotcha",
      title: "t",
      body: "b",
      commit: "abc123",
      session_id: "s1",
    })
    expect(res.status).toBe(200)
    expect(actions).toEqual([
      {
        name: "mcp:remember",
        args: { apiKey: "tb_live_testkey", type: "gotcha", title: "t", body: "b", commitSha: "abc123", sessionId: "s1" },
      },
    ])
    expect(Object.keys(actions[0].args)).not.toContain("orgId")
  })

  test("supersede maps old_id", async () => {
    respond = () => ({ id: "m2", replaced: "m1" })
    await callTool("supersede", { old_id: "m1", type: "decision", title: "t", body: "b" })
    expect(actions[0].name).toBe("mcp:supersede")
    expect(actions[0].args).toMatchObject({ oldId: "m1" })
  })

  test("recall and list_decisions return Convex results", async () => {
    respond = (name) => (name === "mcp:recall" ? [{ id: "m1" }] : { items: [], nextCursor: null })
    const recall = await (await callTool("recall", { query: "auth", limit: 3 })).json()
    expect(JSON.parse(recall.result.content[0].text)).toEqual([{ id: "m1" }])
    const list = await (await callTool("list_decisions", { repo: "acme/web" })).json()
    expect(JSON.parse(list.result.content[0].text)).toEqual({ items: [], nextCursor: null })
  })

  test("invalid input is rejected before Convex", async () => {
    const res = await callTool("recall", { query: "auth", limit: 500 })
    const body = await res.json()
    expect(body.result.isError).toBe(true)
    expect(actions).toHaveLength(0)
  })

  test("revoked key: HTTP 401", async () => {
    respond = () => {
      throw new ConvexError("Invalid or revoked agent key")
    }
    const res = await callTool("recall", { query: "auth" })
    expect(res.status).toBe(401)
  })

  test("fixable Convex errors reach the agent; unexpected ones are hidden", async () => {
    respond = () => {
      throw new ConvexError("Daily memory limit reached")
    }
    let body = await (await callTool("remember", { type: "gotcha", title: "t", body: "b" })).json()
    expect(body.result.content[0].text).toBe("Daily memory limit reached")

    vi.spyOn(console, "error").mockImplementation(() => {})
    respond = () => {
      throw new Error("secret internals tb_live_testkey")
    }
    const res = await callTool("remember", { type: "gotcha", title: "t", body: "b" })
    body = await res.json()
    expect(res.status).toBe(200)
    expect(body.result.content[0].text).not.toContain("secret")
  })

  test("GET is not allowed", async () => {
    expect(GET().status).toBe(405)
  })
})
