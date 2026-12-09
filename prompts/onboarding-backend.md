# Implementation prompt: onboarding backend (steps 2 and 3)

## Goal

Give onboarding the backend it needs after step 1 ("Name your team", which is pure Clerk and already shipped):

- **Step 2, create an agent key** (`design/screens/06-new-key-dialog.png`): only admins create keys (the step 1 hint promises "Admins can create and revoke agent keys"), and the dialog's optional "Where did you save it?" note is stored.
- **Step 3, connect an agent** (`design/screens/07-connect-agent.png`): the page shows "Waiting for the first call from <agent>… This page updates on its own" and flips to "Connected. <agent> called recall and got 4 memories back." Convex must record each key's first successful MCP call (which tool, how many results) and expose it live.
- **Where am I in onboarding:** one query tells the UI which step the active team is on, so the pages (and later the dashboard) can send people to the right place.
- **Route guards:** `/onboarding/key` and `/onboarding/connect` need a signed-in person with an active team.

Out of scope (agreed): the step 2 and 3 **pages** themselves (their own UI prompt), the MCP route `app/api/mcp` (its own prompt; until it exists no real agent can make the first call, so step 3 is proven by tests and by calling the Convex action directly), and a Clerk organization-deleted webhook.

## Convex concepts used (one line each)

- **Query:** a read-only function the browser subscribes to; Convex re-runs it and pushes the new result whenever the data it read changes. That is what makes step 3 "update on its own" with no polling.
- **Mutation:** a function that writes to the database in one all-or-nothing transaction.
- **Action:** a function that can call the outside world (and gets real randomness, used for keys) but cannot touch the database directly; it calls queries and mutations instead.
- **Internal function:** a query, mutation or action that only our own Convex code can call, never the browser or anyone with the deployment URL.
- **Index:** a sorted lookup on chosen fields so a query reads only matching rows, e.g. `agentKeys.by_orgId`.
- **Scheduler:** `ctx.scheduler.runAfter(0, fn, args)` runs a function right after the current one finishes, so the agent's response never waits on bookkeeping writes.

## Skills read

- `AGENTS.md` §2, §5, §7 (team isolation through one auth helper, never accept `orgId`), §8 (agentKeys fields), §10 (`lastUsedAt` on every call, never leak other teams' data), §12, §13.
- `convex/_generated/ai/guidelines.md` (validators on every function, internal functions for private logic, bounded `.take()`, no wall clock in queries, scheduler, convex-test).
- convex-authz approach: every public function starts from `requireOrg` / the verified key.
- clerk-orgs: the session token carries the active org as `o: { id, rol, slg }`. Checked `@clerk/shared/dist/jwtPayloadParser.js`: `rol` has no `org:` prefix (`"admin"`, `"member"`), Clerk adds it back as `org:${rol}`.

## Code inspected

- `convex/schema.ts`: `agentKeys { orgId, label, keyPrefix, keyHash, createdBy, lastUsedAt?, revokedAt? }`, indexes `by_keyHash`, `by_orgId`.
- `convex/lib/auth.ts`: `requireOrg` returns `{ orgId, userId }` from `identity.o.id`.
- `convex/agentKeys.ts`: `list`, `create` (action → `internal.agentKeys.insert`), `revoke`, `requireAgentKey` (verifies hash, throttled `lastUsedAt`), `authenticate`.
- `convex/mcp.ts`: `remember`, `supersede` (via `internal.memories.rememberWithKey` / `supersedeWithKey`), `recall`, `listDecisions` (via `authenticate`, then `logRecalls` scheduled).
- `convex/teambrain.test.ts`: identities already carry `o: { id, rol: "admin" }`; fake timers.
- `proxy.ts`: protects `/onboarding(.*)` and `/memories(.*)`, redirects team-less people from `/memories` to `/onboarding`.
- `design/html/06-connect.html`, `05-keys.html` for the exact states and fields.

Note: the working tree on `convex-backend` already has uncommitted memories-page work in `convex/mcp.ts`, `convex/memories.ts`, `convex/schema.ts` and the test file. I edit those files only where listed below and leave everything else as is.

## Decisions and assumptions

1. **First call is stored on the key.** `agentKeys` gets `firstCall?: { tool, resultCount, at }`, written once and never changed. `tool` is one of `remember | recall | list_decisions | supersede`; `resultCount` is memories returned (recall, list_decisions) or 1 (remember, supersede). One field on an existing row, no new table.
2. **Where it is written.** `remember` / `supersede` set it inside their existing mutation (same transaction as the insert). `recall` / `list_decisions` learn from `authenticate` whether the key still needs it (`firstCallPending: boolean`), and only then schedule `internal.agentKeys.recordFirstCall`, which sets it only if still empty (safe if two first calls race). Calls that fail (bad input, revoked key) record nothing.
3. **A recall that finds 0 memories still counts as connected.** A brand-new team has no memories, so step 3 shows "called recall and got 0 memories back" rather than waiting forever.
4. **`agentKeys.connection({ keyId })`** (query, for step 3): returns `{ label, revoked, firstCall | null }` for a key in the caller's team, else "Key not found". The UI subscribes to it.
5. **`onboarding.status`** (query, new file `convex/onboarding.ts`): returns `{ step, isAdmin, key }` for the caller's active team:
   - `"done"` if any of the team's keys has `firstCall`;
   - else `"connect"` if there is an unrevoked key (`key` = the newest one: id, label, prefix);
   - else `"key"`.
   Reads at most 100 keys through `by_orgId` (same cap as `agentKeys.list`). Members (non-admins) get the same step plus `isAdmin: false`, so the step 2 page can say "Ask an admin to create a key."
6. **Admins only for keys.** `requireOrg` also returns `role` (`"admin"`, `"member"`, …) from `o.rol`, accepting both the bare and the `org:`-prefixed form. New `requireAdmin` throws "Only team admins can create or revoke agent keys." Used by `create`, `insert`, `revoke` and the new `setSavedWhere`. `list` stays open to every member (they need to see keys and step 3 status).
7. **"Where did you save it?"** `agentKeys` gets `savedWhere?: string` (max 100 chars, trimmed, empty clears it). New admin-only mutation `agentKeys.setSavedWhere({ keyId, savedWhere })`; `list` returns it. `create` also accepts an optional `savedWhere` so the dialog can send both at once.
8. **Route guards.** `proxy.ts`: `/onboarding/key(.*)` and `/onboarding/connect(.*)` join `needsTeam`, so a signed-in person without a team is sent to `/onboarding`. `/onboarding` itself stays reachable with or without a team (people may create a second team). `/api/mcp` stays untouched. Step 1's `NEXT_STEP_HREF` keeps pointing at `/` until the step 2 page exists (the UI prompt switches it).
9. **No new environment variables, components or packages.** Adding two optional fields needs no migration: existing keys simply have neither.

## Files expected to touch

- `convex/schema.ts`: `agentKeys.firstCall?`, `agentKeys.savedWhere?`.
- `convex/lib/auth.ts`: `role` on `OrgCaller`, new `requireAdmin`.
- `convex/lib/validators.ts`: `mcpTool` validator, `savedWhereMax` limit.
- `convex/agentKeys.ts`: admin checks, `savedWhere` on create/list, `setSavedWhere`, `connection`, `recordFirstCall`, `firstCallPending` from `authenticate`, a `recordFirstCallIfNeeded` helper for mutations.
- `convex/memories.ts`: `rememberWithKey` / `supersedeWithKey` call the helper (two lines).
- `convex/mcp.ts`: `recall` / `listDecisions` schedule `recordFirstCall` when pending.
- `convex/onboarding.ts` (new): `status`.
- `convex/teambrain.test.ts`: new tests (below).
- `proxy.ts`: the two guarded routes.

## Requirements

- Every new public function has argument and return validators and starts from `requireOrg` / `requireAdmin`; none accepts `orgId`.
- `connection` and `status` never return `keyHash`, and never return another team's keys.
- `firstCall` is written at most once per key and never delays an agent's response for read tools.
- Existing behaviour (MCP tools, `lastUsedAt` throttling, memories page) is unchanged.

## Security considerations

- Role comes only from the Clerk token (`o.rol`), never from arguments. A member's token cannot create, revoke or annotate keys.
- `connection({ keyId })` checks `key.orgId === caller.orgId` and answers "Key not found" otherwise, so ids from other teams reveal nothing.
- `recordFirstCall` is internal; it can't be called from outside to fake a connection.
- `savedWhere` is free text visible to the team only; it must not hold the key itself. The UI hint already says so; the backend just caps its length.

## Acceptance criteria (proved by tests)

- `status` goes `key` → (admin creates key) `connect` → (agent calls recall) `done`; revoking the only unconnected key goes back to `key`.
- After a first `recall` returning 0 items, `connection` shows `{ tool: "recall", resultCount: 0 }`; a later `remember` does not overwrite it.
- First call via `remember` shows `{ tool: "remember", resultCount: 1 }`.
- A failed call (revoked key) records nothing.
- A member (`rol: "member"`) gets "Only team admins…" from `create`, `revoke`, `setSavedWhere`, but can call `list`, `connection`, `status` (with `isAdmin: false`).
- Org B gets "Key not found" from `connection` on org A's key, and its own `status` is `key`.
- `setSavedWhere` stores trimmed text, clears on empty, rejects over 100 chars; `list` returns it.
- Type check, lint, Vitest, `npx convex dev --once`, and the build pass; convex-reviewer finds nothing blocking.

## Checks to run

- `pnpm exec tsc --noEmit`
- `pnpm lint`
- `pnpm vitest run`
- `npx convex dev --once` (pushes schema and functions to the dev deployment; no schema or type errors)
- `pnpm build` (proxy changed)
- convex-reviewer on the diff

## Manual test steps

The step 2 and 3 pages don't exist yet, so this checks the backend directly in the Convex dashboard (Functions tab, "Run function", acting as yourself with the AcemWeb team active):

1. `pnpm dev` and `npx convex dev`, sign in, make sure AcemWeb is your active team.
2. Run `onboarding:status`: `step: "key"`, `isAdmin: true`.
3. Run `agentKeys:create` with `{ label: "Claude Code on my Mac", savedWhere: "1Password" }`. Copy `rawKey` and `keyId`.
4. Run `onboarding:status` again: `step: "connect"`, `key.label` is your label.
5. Run `agentKeys:connection` with `{ keyId }`: `firstCall: null` (step 3's "Waiting…").
6. Run `mcp:recall` with `{ apiKey: "<rawKey>", query: "auth" }`.
7. Run `agentKeys:connection` again: `firstCall.tool` is `"recall"`, `resultCount` is how many memories came back. `onboarding:status` is now `"done"`.
8. Sign in as a non-admin member of the team (or change your role to Member in Clerk) and run `agentKeys:create`: "Only team admins can create or revoke agent keys."
9. Signed in without an active team, open `http://localhost:3000/onboarding/connect`: you're redirected to `/onboarding`.
