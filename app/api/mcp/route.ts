import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
import { ConvexHttpClient } from "convex/browser"

import { createMcpServer, type AuthState } from "@/lib/mcp/server"

// Agents have no Clerk session (proxy.ts leaves this route open). The route
// holds no secrets and does no data work: it forwards the Bearer key to Convex
// actions, which verify it and decide the team.

const json = (status: number, message: string, headers?: HeadersInit) =>
  Response.json({ jsonrpc: "2.0", error: { code: -32001, message }, id: null }, { status, headers })

function bearerKey(req: Request) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")
  return match?.[1] ?? null
}

export async function POST(req: Request) {
  const apiKey = bearerKey(req)
  if (!apiKey) {
    return json(401, "Missing key. Send Authorization: Bearer <your Team Brain key>.", {
      "WWW-Authenticate": "Bearer",
    })
  }
  const url = process.env.NEXT_PUBLIC_CONVEX_URL
  if (!url) return json(500, "Team Brain is not configured.")

  const auth: AuthState = { failed: false }
  const server = createMcpServer(apiKey, new ConvexHttpClient(url), auth)
  // Stateless: no session id, one JSON response per request.
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  await server.connect(transport)
  try {
    const res = await transport.handleRequest(req)
    // A wrong or revoked key is an HTTP 401, so agents report it as one.
    if (auth.failed) {
      return new Response(res.body, { status: 401, headers: { ...Object.fromEntries(res.headers), "WWW-Authenticate": "Bearer" } })
    }
    return res
  } finally {
    await transport.close()
    await server.close()
  }
}

const notAllowed = () => json(405, "Method not allowed. POST JSON-RPC to this endpoint.", { Allow: "POST" })
export const GET = notAllowed
export const DELETE = notAllowed
