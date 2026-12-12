# MCP route

Plan: the approved plan "MCP endpoint for the Connect page" (see PR notes).

**Goal:** add `/api/mcp` so real agents can connect, which flips the Connect page's step 3.

**Convex concepts used (all already existed):** an *action* (`api.mcp.*`) is a Convex function that can call outside services and is what the route calls; it verifies the agent key and derives the team. A *query* reads data reactively (`agentKeys.connection` drives the Connected banner). An *index* (`by_keyHash`) finds a key by its hash. *Internal* functions are not callable from outside.

**Files:** `app/api/mcp/route.ts`, `lib/mcp/server.ts`, `lib/mcp/errors.ts`, `lib/mcp/mcp.test.ts`, `vitest.config.mts` (alias + lib tests), `package.json` (`@modelcontextprotocol/sdk`, `zod`).

**Security:** route holds no secrets; key only in the Bearer header; never logged; `orgId` is never sent (Convex derives it); wrong/revoked key is HTTP 401; unexpected errors are hidden from the agent.

**Checks:** tsc, eslint, vitest, `pnpm build`, curl against a running server.
