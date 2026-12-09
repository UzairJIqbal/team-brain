# Implementation prompt: the Team Brain Convex backend

## Goal

Build the whole Team Brain backend inside `convex/`: the schema, the org auth helper, agent keys (create, list, revoke, verify), memories (remember, supersede, list, delete), hybrid recall (vector + full text), the embedding pipeline, daily limits, and tests that prove one organization can never see another's data.

Your request, as I read it: set up all of Convex now (every read, write, key check, embedding and limit from AGENTS.md §5), but **do not wire it to anything real yet**. So:

- **In scope:** everything under `convex/`, its tests, the packages it needs, `.env.example` notes.
- **Out of scope:** the MCP route (`app/api/mcp/route.ts`), any dashboard page or React hook that calls these functions, seed or real data, setting a real `GEMINI_API_KEY`, the eval. Each gets its own prompt later.

## Skills read

- `AGENTS.md` §5 (Convex is the trust boundary), §7 (decisions), §8 (data model), §9 (embeddings), §10 (MCP behaviour the backend must support), §12 (traps).
- `convex/_generated/ai/guidelines.md`: validators, internal vs public functions, pagination, vector search runs only in actions and filters on equality / `q.or` only, full text search, components (rate limiter), typed env through `defineApp({ env })`, convex-test setup.
- `convex` skill (routing), `convex-authz` (the four authz shapes to avoid; identity never from args; every id-keyed read checks ownership), `convex-test` (convex-test + Vitest, `withIdentity`, scheduled functions).
- `prompts/convex-clerk-wiring.md`: the org id arrives in the Clerk session token as `o.id`.
- Gemini embeddings docs (ai.google.dev → aistudio.google.com/docs/embeddings): `gemini-embedding-001` is stable and text-only, supports `taskType` (`RETRIEVAL_DOCUMENT`, `RETRIEVAL_QUERY`) and `output_dimensionality` 128–3072 (768 recommended). Endpoint `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent`, key in the `x-goog-api-key` header.

## Convex concepts used

- **Query**: a read-only function; results are cached and reactive (the dashboard updates live when data changes).
- **Mutation**: a function that reads and writes the database as one transaction (all or nothing).
- **Action**: a function that can call the outside world (`fetch` to Gemini) and run vector search, but has no direct database access; it calls queries and mutations instead.
- **Internal function** (`internalQuery` / `internalMutation` / `internalAction`): callable only from other Convex functions, never from a browser or the MCP route.
- **Index**: a sorted lookup on fields (for example `orgId`) so a query reads only matching rows instead of the whole table.
- **Vector index**: lets an action find the stored embeddings closest to a query embedding, pre-filtered by declared fields.
- **Search index**: full text search over a string field, pre-filtered by declared fields.
- **Scheduler**: `ctx.scheduler.runAfter(0, fn, args)` runs a function right after the current mutation commits; used to create embeddings without slowing the write.
- **Component**: an installable package with its own tables and functions; here `@convex-dev/rate-limiter` for daily caps.
- **`convex.config.ts`**: the app definition file where components are mounted and typed env vars are declared.

## Code inspected

- `convex/schema.ts`: empty. `convex/auth.config.ts`: Clerk issuer from `CLERK_JWT_ISSUER_DOMAIN`, audience `convex`.
- Convex env on `strong-bison-676`: only `CLERK_JWT_ISSUER_DOMAIN`.
- `convex@1.51.1` (supports `defineApp({ env })`). No Vitest, convex-test or rate limiter installed yet.
- `components/convex-client-provider.tsx`: `ConvexProviderWithClerk`; no queries used anywhere yet.

## Decisions and assumptions

1. **Org helper** `convex/lib/auth.ts` → `requireOrg(ctx)` reads `ctx.auth.getUserIdentity()`, takes `orgId` from `identity.o.id` and the user from `identity.subject`. No identity → "Not signed in"; no active org → "No active organization". Every public dashboard function starts with it. `orgId` is never an argument.
2. **Agent key helper** `convex/lib/keys.ts`: `hashKey(raw)` = SHA-256 hex via `crypto.subtle`. Raw key = `tb_` + 32 random bytes base64url. `keyPrefix` = first 11 characters (shown in the dashboard to tell keys apart).
3. **Key creation is a public action, not a mutation** (deviation from AGENTS.md §5 wording). Convex seeds randomness in queries and mutations so they can replay; for a secret I want real randomness, which actions have. `agentKeys.create` (action) → checks identity → makes the key → hashes it → calls an internal mutation that runs `requireOrg` again and inserts → returns `{ keyId, rawKey, keyPrefix }` once. The raw key is never stored or logged.
4. **MCP-facing functions** live in `convex/mcp.ts` as public actions `remember`, `recall`, `listDecisions`, `supersede`. Each takes `apiKey` plus the tool inputs. First step is always `requireAgentKey` (inside an internal mutation, because it writes `lastUsedAt`; lookup on `by_keyHash`): unknown or revoked → throw "Invalid or revoked agent key" before any data access. On success the org comes from the key, never from the caller, and `lastUsedAt` is patched. **Deviation from AGENTS.md §10:** the patch is throttled to once per 60 s per key, so a busy agent doesn't contend on its key document or re-fire the dashboard's key list on every call. Writes (`remember`, `supersede`) verify the key in the same transaction as the insert. Responses never include embeddings, key hashes or other orgs' data. The key travels as an argument only between the future MCP route and Convex over HTTPS; it is never logged.
5. **Schema** (`convex/schema.ts`):
   - `memories`: `orgId`, `type` (`decision` | `failed_approach` | `convention` | `gotcha`), `title`, `body`, `repo?`, `files[]`, `commitSha?`, `sessionId?`, `tags[]`, `agentKeyId`, `agentLabel` (snapshot of the key label for provenance), `supersededBy?`, `embedding?` (768 numbers), plus two helper fields:
     - `searchText` = `title + "\n\n" + body`, so full text search covers both.
     - `orgRepo` = `` `${orgId}|${repo ?? ""}` ``. Vector filters can't AND two fields, so this one field lets vector search filter by org **and** repo at once.
     - Indexes: `by_orgId`, `by_orgId_and_repo`, `by_supersededBy`; vector index `by_embedding` (768 dims, filter fields `orgId`, `orgRepo`); search index `search_text` on `searchText` (filter fields `orgId`, `repo`).
   - `agentKeys`: `orgId`, `label`, `keyPrefix`, `keyHash`, `createdBy`, `lastUsedAt?`, `revokedAt?`. Indexes `by_keyHash`, `by_orgId`.
   - No `usageDaily` table: the rate limiter component holds the counters.
6. **Input caps**, checked in the mutation (validators can't check length): title ≤ 200 chars, body ≤ 4,000, repo ≤ 200, up to 50 files (≤ 300 chars each), up to 20 tags (≤ 50 chars each), commit and session ≤ 100. Empty title or body is rejected. Error messages say how to fix the call.
7. **Limits** with `@convex-dev/rate-limiter` (per org, fixed daily window): `remember` 200/day (covers `supersede` too), `embed` 500/day (covers memory embeddings and recall query embeddings). Over the remember cap → the write fails with a clear message. Over the embed cap → the memory is still saved but not embedded (full text still finds it); recall falls back to text-only.
8. **Embeddings** (`convex/embeddings.ts`): `gemini-embedding-001`, 768 dims, `RETRIEVAL_DOCUMENT` for memories, `RETRIEVAL_QUERY` for recall, normalized to unit length. The insert mutation schedules `embedMemory`; it re-reads the memory, embeds `title + body`, and patches only if the memory still exists. Missing `GEMINI_API_KEY` or any API error → logged, memory left without an embedding. The response is parsed as `unknown` and checked. `backfillEmbeddings` (internal action, run by hand) embeds up to 50 active memories still missing one, re-checking each before spending the cap. Known limit: it finds them with an unindexed scan, which is fine for a manual tool but will hit read limits past a few thousand memories (each holds ~6 KB of embedding). `GEMINI_API_KEY` is declared optional in `convex.config.ts` env.
9. **Recall** (`mcp.recall`): limit default 5, max 20. Runs text search (internal query, filtered to org and repo when given) and, if embedding is allowed, vector search (filtered by `orgId` or `orgRepo`), each fetching 3× the limit. Hits are hydrated through one internal query that re-checks `orgId` and drops superseded memories and wrong types. Merged with reciprocal rank fusion, best first. With `repo` given, memories saved without a repo are not returned (both halves filter on the exact repo). Each item: id, type, title, body trimmed to 500 chars, provenance (agent label, repo, files, commit, session), created date. Nothing is summarized.
10. **`listDecisions`**: paginated on `by_orgId_and_repo` (or `by_orgId` when no repo), newest first, filtered to active `decision` / `convention`. Pages can come back short because the filter runs after the index; the cursor still works. Page size default 20, max 50.
11. **Supersede**: in one mutation, check that the old memory belongs to the key's org and isn't already superseded, insert the new one, set `old.supersededBy`. The new memory inherits `repo` from the old one if none is given.
12. **Dashboard functions** (built now, wired later): `memories.list` (paginated, optional repo/type filter), `memories.get`, `memories.remove` (only people can delete; any memory whose `supersededBy` points at it becomes active again), `agentKeys.list` (never returns `keyHash`), `agentKeys.create` (action), `agentKeys.revoke`.
13. **Tests**: Vitest + convex-test + `@edge-runtime/vm`, the rate limiter's test registration helper, `vitest.config.mts`, a `pnpm test` script. No network in tests (no `GEMINI_API_KEY`, so the embedding step logs and returns).

## Files expected to touch

- `convex/convex.config.ts` (new): mount the rate limiter, declare `GEMINI_API_KEY`
- `convex/schema.ts`
- `convex/lib/auth.ts`, `convex/lib/keys.ts`, `convex/lib/validators.ts`, `convex/lib/limits.ts` (new)
- `convex/agentKeys.ts`, `convex/memories.ts`, `convex/embeddings.ts`, `convex/mcp.ts` (new)
- `convex/*.test.ts` (new), `vitest.config.mts` (new)
- `package.json`, `pnpm-lock.yaml` (`@convex-dev/rate-limiter`, dev: `vitest`, `convex-test`, `@edge-runtime/vm`)
- `.env.example` (note: `GEMINI_API_KEY` goes in Convex env)
- `convex/_generated/*` (regenerated)

## Security considerations

- Every public query and mutation goes through `requireOrg`; every MCP action goes through `verifyKey`. Nothing accepts `orgId`.
- Every id-keyed read or write (`get`, `remove`, `revoke`, `supersede`) checks the document's `orgId` against the caller's org and answers "not found" otherwise, so ids from another org leak nothing.
- Key hashes and embeddings are never returned. Raw keys are returned once and never stored or logged.
- Revoked keys fail on the next call. `lastUsedAt` is updated only after verification.
- The Gemini key lives only in Convex env. Daily caps stop a looping agent from burning the free tier.

## Acceptance criteria

- `npx convex dev --once` pushes with no errors (schema, indexes, component).
- Tests prove: org B sees none of org A's memories or keys (list, get, remove, revoke, recall, listDecisions, supersede); a revoked or wrong key is refused and touches no data; remember validates caps; supersede hides the old memory from recall and listDecisions; the remember cap triggers; key create returns a raw key once and only the hash is stored.
- Type check, lint, tests and production build pass.

## Review follow-ups applied

convex-reviewer found no cross-org leaks. Applied: `lastUsedAt` throttle, backfill re-check and skipping superseded memories, `repo` trimming in dashboard `list` and supersede inheritance. Left as is: the post-index filter in `listDecisions` and dashboard `list` (short pages, acceptable at this size); no role check (open question for you).

## Checks to run

- `npx convex dev --once`
- `pnpm exec tsc --noEmit`
- `pnpm lint`
- `pnpm test`
- convex-reviewer on the diff
- `pnpm build` (package.json and a new Vite type reference changed the type program). No MCP curl test: there's no route yet.

## Manual test steps

1. `pnpm test`: all tests green.
2. `npx convex dev --once`: deploys cleanly. In the Convex dashboard (Data), tables `memories` and `agentKeys` exist and are empty.
3. Optional, when you want real embeddings: get a free key at https://aistudio.google.com/apikey, then `npx convex env set GEMINI_API_KEY <key>`. Nothing uses it until the MCP route exists.
