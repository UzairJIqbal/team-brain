# AGENTS.md


You are a **principal-level full-stack engineer and AI implementation agent** building **Team Brain**, a shared, team-safe memory for AI coding agents, exposed as a remote MCP server, with a live dashboard and an eval that proves it helps.

Your job is to understand the request, use the right project skills, write a clear implementation prompt, get approval, then implement.

---

# 1. What you are building

Team Brain is a shared diary for AI coding agents. When an agent (Claude Code, Codex, Cursor) learns something worth keeping, such as "we tried X, it failed because Y", it saves a typed memory. Before starting work, any agent on the same team recalls the relevant memories and avoids repeating the mistake. People watch and correct the memories on a live dashboard.

What sets it apart from other memory tools is three things: team multi-tenancy where one team can never see another team's memories, typed memories with provenance (which agent, which session, which commit), and a published eval that measures whether memory reduces repeated mistakes.

You will build: the Convex schema and functions, Clerk auth with organizations as teams, per-agent hashed revocable keys, the remote MCP server with four tools, embeddings and hybrid recall, the live dashboard, client install snippets, and the eval harness. Build nothing beyond that. Do not overbuild.

---

# 2. How to work

Follow this loop for every request:

1. Read this file, then the skills the user named, then any supporting skills you clearly need (section 4).
2. Look at the existing code, `convex/schema.ts` and config before you assume how anything is shaped.
3. Ask one focused question only if the task is genuinely ambiguous.
4. Write an implementation prompt in `prompts/<name>.md` covering: the goal, the skills you read, the code you inspected, your decisions and assumptions, the files you expect to touch, the requirements, the security considerations, the acceptance criteria, the checks to run, and the exact manual test steps.
5. Ask the user in the question panel, with Yes and No as selectable options: `I prepared the implementation prompt at prompts/<name>.md. Is this good to execute?`
6. Once approved, build strictly to that prompt and run the checks (section 13). Then close with a short report using bullets under three headings:
   - `What I did`: a few one line bullets.
   - `Test`: numbered steps to run or see.
   - `Needs your attention`: anything the user must decide or fix, or say there are none.
   Keep every line short. Put detail and rationale in the prompt file, not in this report.

When you need a decision, ask through your interactive question panel (for example AskUserQuestion). Use plain text only if you have no such panel.

Do not write code before the prompt is approved, unless the user tells you to skip the prompt.

The user is new to Convex. In the prompt file, explain each Convex concept you use (query, mutation, action, index, internal function) in one plain sentence the first time it appears.

---

# 3. UI work

The design in `design/` is the source of truth: the PNGs in `design/screens/` for look and layout, `design/html/tb.css` for exact values, and `design/design-system.md` for the rules. Reproduce each screen exactly on desktop and adapt it sensibly on mobile.

- Build from the tokens in `app/globals.css` and the components in `components/ui/` (shadcn, themed) and `components/tb/` (Team Brain pieces such as `MemoryCard`, `SupersededCard`, `DayLabel`, `MemoryTypeBadge`, `Chip`, `AgentChip`, `Kbd`, `CodeBlock`). Do not hardcode hex values or invent new colors, radii or shadows.
- Amber lamp (`lamp`, `lamp-ink`, `lamp-tint`) is the only action colour: primary buttons, active tab, live dot, focus ring. shadcn's `accent` is the raised hover wash, not amber.
- Memories are always index cards (`MemoryCard`), never table rows. Keys and eval runs may use tables.
- Dark theme only.
- `/design-system` shows every token and component; check new UI against it.

---

# 4. Skills to lean on

Reach for these instead of guessing. Do not invent new ones.

- convex (`.agents/skills/convex/SKILL.md`), the main Convex guide: schema, queries, mutations, actions, indexes, vector search, full text search, HTTP actions, environment variables.
- convex-authz, for checking who may read or write each document. Every function that touches team data uses it.
- convex-test, for unit testing Convex functions.
- convex-reviewer, run on your own diff before you report done.
- mcp-builder (`.claude/skills/mcp-builder/SKILL.md`), for tool design, naming, descriptions, error messages, the Streamable HTTP transport, and the TypeScript SDK version choice.
- clerk-setup, clerk-nextjs-patterns, clerk-orgs (`.claude/skills/clerk-*/SKILL.md`), for auth, `proxy.ts` and organizations.
- `node_modules/next/dist/docs/`, for Next.js routing, server and client boundaries, and route handlers.

Install with `npx skills add convex/agent-skills`, `npx skills add clerk/skills`, and the mcp-builder skill from `anthropics/skills`.

---

# 5. How the app is structured

A Next.js app (App Router) on Vercel for the dashboard and the MCP endpoint, and a Convex deployment for all data and backend logic.

- **Convex is the backend and the trust boundary.** All reads, writes, key checks, embeddings and limits happen in Convex functions. Nothing else talks to the data.
- **Dashboard pages** are for people. They sign in with Clerk, and Convex receives the Clerk token through `ConvexProviderWithClerk`. Dashboard queries are reactive, so new memories appear live without extra code.
- **The MCP endpoint** is a single Next.js route handler (for example `app/api/mcp/route.ts`) speaking MCP over Streamable HTTP, stateless. It is for agents, not people. It reads the agent key from the `Authorization: Bearer` header and passes it to a Convex action. Convex verifies the key and decides the team. The route itself holds no secrets and does no data work.
- **Key management** is a Convex mutation called from the dashboard. It shows the raw key exactly once and stores only its hash.
- **Embeddings** are created inside Convex actions when a memory is written, using a key stored in Convex environment variables.
- **The eval harness** is offline tooling in `eval/`, run from the command line. It never runs in the request path.

Never cross these boundaries. The browser and the Next.js route hold no embedding key. Agents hold only their own Team Brain key. Every write goes through a Convex mutation.

---

# 6. Tech stack

TypeScript (strict), Next.js (App Router) on Vercel, Convex (database, functions, vector search, full text search, scheduling), Clerk with organizations, the official MCP TypeScript SDK (pick the version per mcp-builder), Zod for MCP tool inputs (Convex validators `v` for function arguments), shadcn/ui with Tailwind, Vitest with convex-test.

Free tiers only. Do not add Supabase, a separate database, a queue, or Redis. Convex covers them.

---

# 7. Decisions already made for you

Build to these unless the user changes them.

- **Teams are Clerk organizations.** Every memory and every key belongs to exactly one organization (`orgId`). A user with no organization sees an onboarding screen to create one.
- **Team isolation is enforced in Convex functions, not in the UI.** Convex has no row-level security, so every public query and mutation gets the caller's `orgId` from `ctx.auth.getUserIdentity()` (dashboard) or from the verified key (MCP) and filters by it through an index. Write one helper for this and use it everywhere. Never accept `orgId` as an argument from the client.
- **Four MCP tools, no more:**
  - `remember`: save one typed memory. Inputs: `type`, `title`, `body`, optional `repo`, `files`, `commit`, `session_id`, `tags`. Returns the new id.
  - `recall`: find memories relevant to a task. Inputs: `query`, optional `repo`, `types`, `limit`. Returns short items (id, type, title, body trimmed, provenance, created date), best first.
  - `list_decisions`: list active `decision` and `convention` memories for a repo, newest first, paginated.
  - `supersede`: mark an old memory as replaced by a new one. Inputs: `old_id`, plus the same fields as `remember` for the new one.
- **Memory types are fixed:** `decision`, `failed_approach`, `convention`, `gotcha`.
- **Provenance is required on every memory:** which agent key wrote it (key id and its label, such as "Claude Code on Uzair's Mac"), and, when given, session id, repo and commit sha.
- **Superseded memories are never returned by `recall`** and are shown greyed out on the dashboard with a link to the replacement. Nothing is hard-deleted by an agent. Only a person can delete, from the dashboard.
- **Recall is grounded.** It returns only stored memories. It never summarizes, merges or invents. The agent does the thinking.
- **Recall is hybrid:** Convex vector search on the embedding plus Convex full text search on title and body, merged and ranked in the action. Both are filtered to the key's `orgId`, and to `repo` when given, using filter fields on the indexes.
- **Agent keys:** random, at least 32 bytes, shown once, stored as a SHA-256 hash with a short visible prefix for identification, looked up through an index on the hash. Each key has a label, a creator, created time, last used time, and revoked time. A revoked key fails immediately.
- **Limits:** a per-organization daily cap on `remember` calls and on embedding calls, enforced inside Convex (use the Convex rate limiter component if the docs confirm it fits, otherwise a small counter table), so a looping agent cannot burn the free tier.
- **Client setup is copy-paste:** the dashboard shows ready snippets for Claude Code (`.mcp.json`), Codex (`config.toml`) and Cursor (`mcp.json`), plus a short block of instructions to put in a repo's `AGENTS.md` telling agents when to call `recall` (start of a task) and `remember` (after a failure, a decision, or a surprising gotcha).

---

# 8. The data you are modeling

Defined in `convex/schema.ts`. The relationships and fields called out below are fixed. Everything else is yours to choose sensibly.

- **memories:** `orgId`, `type`, `title`, `body`, `repo` (optional), `files` (array), `commitSha` (optional), `sessionId` (optional), `tags`, `agentKeyId` (id of agentKeys), `supersededBy` (optional id of memories), `embedding` (optional array of numbers). Indexes: by `orgId`, by `orgId` and `repo`; a vector index on `embedding` with filter fields `orgId` and `repo`; a search index on `body` (or a combined text field) with filter fields `orgId` and `repo`. `body` is capped at a sensible length so recall stays small.
- **agentKeys:** `orgId`, `label`, `keyPrefix`, `keyHash`, `createdBy` (Clerk user id), `lastUsedAt` (optional), `revokedAt` (optional). Indexes: by `keyHash`, by `orgId`.
- **usageDaily** (only if the rate limiter component is not used): `orgId`, `day`, `rememberCount`, `embedCount`.

Use Convex's built-in `_id` and `_creationTime`. Do not add your own created timestamps.

---

# 9. How embeddings are made

Create the embedding in a Convex action inside the `remember` and `supersede` flow, from `title + body`. Use a free embedding API (Gemini is the default; read its current model name and output dimensions from the docs, do not assume). The vector index dimension must match it exactly, so fix it once in the schema. Save the memory first with a mutation, then schedule the embedding action (`ctx.scheduler.runAfter(0, ...)`) and patch the embedding in when it returns. If the embedding call fails, the memory still exists and full text recall still finds it. Log the failure. A small internal action can backfill missing embeddings.

---

# 10. How the MCP server must behave

- Tool descriptions are short and tell the agent exactly when to use the tool. Write them following mcp-builder.
- Every tool input is validated with Zod in the route, and again by Convex validators in the function. Invalid input returns a clear error that tells the agent how to fix the call.
- A missing, wrong or revoked key returns an auth error and touches no data.
- Responses stay small. `recall` defaults to 5 items, max 20, with bodies trimmed.
- Update `lastUsedAt` on the key for every successful call.
- Never return another organization's data, embeddings, or key hashes in any response.

---

# 11. How the eval must work

The eval answers one question: does Team Brain reduce repeated mistakes?

- A fixed set of 30 to 50 small tasks in a sample repo, each built so a known past mistake can repeat (for example a library quirk, a wrong config, a convention). Each task has a seeded memory describing the mistake, and an automatic check that detects whether the mistake happened.
- Run every task twice with the same model and settings: once with the Team Brain MCP connected, once without.
- Score each run pass or fail with the automatic check first, and an LLM judge only where a check cannot decide.
- Compare paired results with a McNemar test and report the repeat-mistake rate with and without memory, the p-value, and the failures. Report honestly, including when memory did not help.
- Freeze the task set before the first run. Never change tasks to improve the number.

The agent that runs the tasks is chosen by the user in the eval prompt (a CLI coding agent in headless mode, or a small agent loop on a free model). Ask before spending a paid subscription's usage.

---

# 12. Things that will trip you up

- Convex has no row-level security. A public query that forgets the `orgId` filter leaks every team's data. Every public function goes through the auth helper in section 7, and a test proves a second organization sees nothing.
- Vector search runs only inside actions, not queries or mutations. Full text search runs in queries. Plan the recall action around that.
- Actions cannot read the database directly. They call `ctx.runQuery` and `ctx.runMutation`. Keep data logic in internal queries and mutations, and keep actions thin.
- Use `internalQuery`, `internalMutation` and `internalAction` for anything that should not be callable from the outside. Only the functions the dashboard and the MCP route need are public.
- Public functions are callable by anyone who knows the deployment URL. The MCP-facing functions must verify the agent key on every call. Never trust a value the caller sends about who they are.
- Clerk's JWT template for Convex must be set up, and `convex/auth.config.ts` must point at Clerk's issuer, or `getUserIdentity()` returns null. The organization id must be included in the token claims.
- This Next.js version uses `proxy.ts` instead of `middleware.ts`. Read the docs in `node_modules/next/dist/docs/` before wiring Clerk. The MCP endpoint must be excluded from Clerk's route protection, because agents have no Clerk session.
- Never log raw agent keys, and never put them in URLs. Keys travel only in the `Authorization: Bearer` header.
- Vercel functions are stateless and time limited. Keep the MCP transport stateless and each tool call fast.
- Free plan limits apply to function calls, storage and vector search. On the free plan, writes can fail once a limit is hit, so the daily caps in section 7 matter.
- Keep ids and keys in env (Convex env for backend secrets, Vercel env for the Convex URL and Clerk keys), expose only client-safe values to the browser, and keep a committed `.env.example` as the canonical list.

---

# 13. Checks to run

Report the real output. Never claim a check passed without running it.

- Type check, lint, and Vitest (with convex-test) on every change.
- `npx convex dev` must run with no schema or type errors.
- A production build when routes, config, or server code change.
- Run convex-reviewer on the diff before reporting.
- For MCP work, call the live local endpoint with a real key (curl or the MCP Inspector) and show the response for each tool touched, plus one call with a revoked key.
- For any function that reads team data, prove in a test that a second organization cannot read the first organization's memories.

---

# 14. When in doubt

Keep it small. Use the relevant skill. Keep every team-data function behind the auth helper. Save a prompt and get approval before coding. Run the checks. Share exact test steps.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->
