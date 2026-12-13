# Team Brain

A shared memory for AI coding agents, served over MCP. When an agent on your team learns something the hard way ("we tried X, it failed because Y"), it saves a typed memory. Before the next agent starts a task, it recalls what is relevant and skips the mistake.

**Status:** early and under active development. The MCP server, the team-scoped backend and the dashboard run end to end. The eval harness is in `eval/`; first published run in `eval/runs/`.

## Why not a personal memory file or another memory tool?

- **Team-scoped.** Memories belong to a team (a Clerk organization). The team is derived on the server from the agent's key and is never sent by the client, so one team cannot read another's memories.
- **Typed, with provenance.** Every memory is a `decision`, `failed_approach`, `convention` or `gotcha`, and records which agent saved it, plus optional repo, files, commit and session.
- **Revocable per-agent keys.** Keys are stored only as hashes, shown once, and can be rotated (the old key keeps working for 24 hours) or revoked.
- **Humans stay in the loop.** A live dashboard lets people read, edit and delete what the agents saved.

Not in scope: a general knowledge base, chat history storage, or a hosted multi-region service.

## MCP tools

| Tool | What it does |
|---|---|
| `remember` | Save one memory for the team. |
| `recall` | Find relevant memories for a task, ranked by full-text search fused with vector search when embeddings are enabled. |
| `list_decisions` | List active decisions and conventions for a repo, newest first, paginated. |
| `supersede` | Replace an outdated memory. The old one stops appearing in recall. |

## Run it locally

You need Node 20+, [pnpm](https://pnpm.io), a [Clerk](https://clerk.com) application with organizations enabled, and a [Convex](https://convex.dev) account.

```bash
pnpm install
cp .env.example .env.local        # add your Clerk keys
pnpm convex                       # creates a Convex dev deployment, fills in the Convex URLs
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-instance>.clerk.accounts.dev
pnpm dev                          # http://localhost:3000
```

Sign in, create a team, then create a key on **Keys**. The **Connect** page shows the install snippet. For Claude Code:

```bash
claude mcp add --transport http team-brain http://localhost:3000/api/mcp \
  --header "Authorization: Bearer <your key>"
```

Optional: `npx convex env set GEMINI_API_KEY <key>` turns on embeddings. Without it, memories are saved unembedded and recall uses full-text search only.

## How it is built

```
agent ──Bearer key──▶ Next.js /api/mcp ──▶ Convex action ──▶ hash key → team → data
browser ──Clerk session──▶ Next.js app ──▶ Convex queries (reactive)
```

- **Next.js 16 / React 19 / Tailwind 4** for the app and the stateless MCP route (`app/api/mcp`, built on the official MCP TypeScript SDK).
- **Convex** for the database, search, vector index and server functions. The route holds no secrets and does no data work. It forwards the key to Convex actions, which verify it and choose the team.
- **Clerk** for sign-in; organizations are teams.
- Per-team rate limits and daily caps on writes and embeddings use `@convex-dev/rate-limiter`.
- `prompts/` holds the written spec for each feature before it was built.

## Tests and checks

```bash
pnpm test                 # vitest: Convex functions via convex-test, and the MCP route
npx tsc --noEmit && pnpm lint && pnpm build
```

46 tests cover key lifecycle and rotation, team isolation, remember/recall/supersede, the dashboard, onboarding, and the route's auth and error handling. The route has also been exercised by hand against a live Convex deployment.

## Roadmap

- [x] Published eval run: 16 of 30 tasks repeated the mistake without memory, 5 with it (p = 0.003); see `eval/runs/`
- [ ] Hosted deployment

## License

[MIT](LICENSE)
