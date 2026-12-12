# Agent flow (7a remember, 7b recall, 7c list_decisions, 7d supersede)

## Goal

Make sure the whole background flow an agent uses (save, recall, list rules, replace) works exactly as the spec in section 7 says, and close any gap. No new pages.

## Finding: most of it is already built

Commit `d2f5136` ("Add the MCP route and the Connect page") and the earlier backend commits already contain all four tools. `tsc`, `eslint` and `vitest` (46 tests) all pass right now. So this prompt is an **audit against the spec, then fill the gaps**, not a rebuild.

## Skills read

`AGENTS.md`, `convex/_generated/ai/guidelines.md`. Still to consult while building: convex, convex-authz, convex-test, mcp-builder, convex-reviewer.

## Convex concepts used (one line each)

- **Query**: a read-only function; the dashboard subscribes to it and updates live.
- **Mutation**: a function that writes to the database inside one transaction.
- **Action**: a function that may call outside services (Gemini) and vector search, but cannot touch the database directly; it calls queries and mutations instead.
- **Internal function**: only other Convex code can call it, never a browser or agent.
- **Index**: a sorted lookup on fields, so reads by `orgId` or `keyHash` stay fast.
- **Scheduler**: `ctx.scheduler.runAfter(0, ...)` runs another function right after the current one finishes.

## Code inspected

| Spec step | Where it lives | Status |
|---|---|---|
| Route takes Bearer key, Zod-checks input, forwards to Convex, saves nothing | `app/api/mcp/route.ts`, `lib/mcp/server.ts` | Done |
| Key hash lookup, revoked/unknown = auth error, nothing saved | `convex/agentKeys.ts` (`requireAgentKey`, `authenticate`) | Done, tested |
| Daily cap on `remember` and on embeddings | `convex/lib/limits.ts` (rate limiter component), `insertMemory` | Done, tested |
| Memory saved with type, title, body, repo, commit, agentKeyId, orgId | `convex/memories.ts` `insertMemory` | Done |
| Embedding scheduled after save; Gemini failure keeps the memory | `scheduleEmbedding`, `convex/embeddings.ts` | Done (failure path not directly tested) |
| Returns new id | `convex/mcp.ts` `remember` | Done |
| Dashboard shows new card with "New" pill live | `components/memories/memory-grid.tsx` (`newIds`) | Done |
| recall: vector + text, org and repo scoped, fused, superseded excluded, top 5 | `convex/mcp.ts` `recall` (reciprocal rank fusion) | Done (vector half not tested) |
| list_decisions: active decision + convention, newest first, paginated | `listDecisionsForOrg` | Works, but see gap 2 |
| supersede: new memory, old gets `supersededBy`, not deleted | `supersedeWithKey` | Done, tested |

## Gaps to fix (the work in this prompt)

1. **Untested paths.** Add convex-test cases for: (a) Gemini failing or returning garbage leaves the memory saved with no embedding and text recall still finds it; (b) the vector half of `recall` is fused with the text half and still drops superseded memories and other orgs' memories (stub `fetch`); (c) the embedding cap over limit still saves the memory.
2. **`listDecisionsForOrg` filters after the index** (`supersededBy`, `type` via `.filter`), so a page can come back short on repos with many gotchas. Switch to the existing `by_orgId_and_repo_and_supersededBy_and_type` / `by_orgId_and_supersededBy_and_type` indexes (one bounded query per type, merged newest first) so pages are full. Keep the cursor contract the tool already exposes. If this turns out to need a non-trivial cursor merge, stop and keep the current behaviour (documented), because AGENTS.md says do not overbuild.
3. **Live proof (AGENTS.md section 13).** Run the real route with a real key and show the response for each of the four tools plus one call with a revoked key.

**Outcome:** gap 1 done (9 new tests). Gap 2: a paging test over 3 decisions buried under 30 newer gotchas passes with the current query, so `listDecisionsForOrg` was left unchanged (no overbuilding). Gap 3: no-key, unknown-key, bad-input, tools/list and GET proven live; real-key calls need a key made while signed in, so they are left as the manual steps below.

Anything else found while auditing and not listed here is reported, not changed.

## Files expected to touch

- `convex/teambrain.test.ts` (new tests)
- `convex/memories.ts` (only if gap 2 is done)
- No schema change, no new env variables, no UI change.

## Requirements

- Behaviour visible to agents does not change: same tool names, inputs, outputs, error messages.
- Every public function still goes through the key or org helper; `orgId` is never an argument.

## Security considerations

- Tests must prove a second organization cannot read the first one's memories through `recall` (text and vector) and `list_decisions`.
- Never log raw keys. Live proof uses a throwaway key that I revoke afterward.
- Embeddings and key hashes never appear in a response.

## Acceptance criteria

- New tests pass and fail if the org filter or the superseded filter is removed.
- `list_decisions` returns full pages for a repo with mixed memory types.
- Live curl output shown for remember, recall, list_decisions, supersede, and a revoked key (401).

## Checks to run

`npx tsc --noEmit`, `pnpm lint`, `pnpm test`, `npx convex dev --once` (no schema/type errors), `pnpm build` (only if routes change), then convex-reviewer on the diff.

## Manual test steps

1. `pnpm convex` and `pnpm dev`, sign in, open `/memories` in one window.
2. On `/keys`, create a key "Codex · CI runner" and copy it.
3. `curl -s localhost:3000/api/mcp -H "Authorization: Bearer <key>" -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"remember","arguments":{"type":"failed_approach","title":"next/font fails in proxy","body":"Tried next/font in proxy.ts, it errors.","repo":"acme/web"}}}'` and watch the card appear with the New pill.
4. Same call with `recall` (`query: "fonts in proxy"`, `repo: "acme/web"`): the card comes back.
5. `supersede` it with `old_id`; the old card turns grey, `recall` no longer returns it.
6. `list_decisions` with `repo: "acme/web"`.
7. Revoke the key on `/keys`, repeat step 4: HTTP 401.
