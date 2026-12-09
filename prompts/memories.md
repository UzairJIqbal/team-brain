# Implementation prompt: memories catalog and detail panel (screen 03)

## Goal

Build `/memories` to match `design/screens/03-memories.png` on desktop and adapt it sensibly on mobile. It is the first signed-in dashboard screen, so it also brings in the shared top-nav shell that the other dashboard screens will reuse.

- **Top nav (60px, line under it):** logo + serif "Team Brain", team switcher pill, tabs (Memories active with an amber underline; Recall, Agents and keys, Connect, Eval), "Search memories ⌘K" field, amber "Live" dot, user avatar.
- **Catalog (left):** serif h1 "The team's memory", a muted line "N cards your agents wrote. Every agent reads these before it starts a task.", and the amber "↑ N new cards" button on the right. Below that, type filter pills with counts (All, Decisions, Failed approaches, Conventions, Gotchas), then a Repo chip and an "Any agent ⌄" chip on the right. After that, cards grouped by serif-italic day labels (Today, Yesterday, Dec 5…), shown as a two-column grid of `MemoryCard`s with amber "New" pills on new arrivals and an amber outline on the selected card.
- **Detail panel (right, 420px, surface, line on the left):** type badge, Edit and ✕ buttons, the serif h2 title, the full body, and provenance as label/value pairs (Written by with agent mark, Repo, Commit, Session, Files). Under that, "Replaced this card" with a tilted `SupersededCard`, and "Recalled N times" with the latest recalls (agent, query, time).

Out of scope: the first-run empty screen (`02-memories-empty.png`, which gets its own prompt; this one ships only a one-line fallback), the Recall, Keys, Connect and Eval pages, and any change to the four MCP tools' inputs.

## Skills read

- `AGENTS.md` §3 (tokens only, amber only for actions, memories are always cards), §5 (Convex is the trust boundary), §7 (org from the token, never from args; superseded cards greyed out with a link to their replacement; only people delete), §12, §13.
- `convex/_generated/ai/guidelines.md`: bounded reads (`take`/`paginate`, never `collect().length`). For counts over key ranges use `@convex-dev/aggregate`, updated in the same mutation as every write. No `Date.now()` in queries. Pass `paginationOpts` through unchanged.
- `convex`, `convex-authz` and `convex-test` skills: every public function goes through `requireOrg`, and a second org must see nothing.
- `design/design-system.md`: index card spec; selected = amber outline 4px off; New pill plus "↑ N new cards" instead of jumping the grid; no other motion; respect reduced motion.
- `node_modules/next/dist/docs/` (route groups, layouts, `useSearchParams` + Suspense under `cacheComponents`), before writing the routes.
- `node_modules/@convex-dev/aggregate` README (exact `TableAggregate` API, prefix bounds, test registration), before writing the counts.

## Code and design inspected

- `design/screens/03-memories.png`, `design/html/03-memories.html`, `design/html/tb.css`, with the exact values:
  - Top nav: `height:60px; padding:0 32px; gap:22px`, brand serif 22px. Tabs: full height, `padding:0 12px`, ink-3, weight 500, 2px bottom border; the active tab is ink with a lamp border. Team pill: `padding:5px 10px`, 1px line-2, fully rounded, 13px ink-2, 18px round avatar. Search: 260px, raised, 1px line, radius 6, ink-3 placeholder, `Kbd` on the right.
  - Body grid `1fr 420px`, content `padding:24px 32px 32px` (the PNG shows about 28px above the h1).
  - h1 is `type-h1`, with the muted line 6px below. Filters sit 18px below that, `gap:8px`. Pills: 30px tall, `padding:0 12px`, radius full, 1px line-2, ink-2, 13px/500, 8px square swatch radius 2. The active pill is ink background with room text. Repo and agent use `Chip`.
  - Card grid: `1fr 1fr`, `gap:30px 22px`, 22px below the filters. Day labels span both columns with `type-day` and `margin-bottom:-4px`.
  - Panel: `padding:24px`, `gap:20px`, surface, `border-left` line. Detail list `90px 1fr`, `gap:10px 12px`, 13px, ink-3 labels. The superseded card sits in a 130px area, `rotate(-2.2deg)`, `opacity .55`, `grayscale(.6)`. The recall rows are small, with mono faint time.
- `components/tb/*` (`MemoryCard`, `SupersededCard`, `DayLabel`, `MemoryTypeBadge`, `Chip`, `AgentLabel`/`AgentMark`, `Kbd`, `LiveIndicator`, `Logo`) and `app/design-system/memory-detail-sheet.tsx` (the mobile Sheet version of the panel, already designed).
- `convex/schema.ts`, `convex/memories.ts` (`list`, `get`, `remove`, `insertMemory`, `supersedeWithKey`), `convex/mcp.ts` (`recall`, `listDecisions`), `convex/agentKeys.ts` (`list`), `convex/lib/auth.ts` (`requireOrg`), `convex/lib/validators.ts`, `convex/teambrain.test.ts`.
- `proxy.ts` (protects only `/onboarding`), `app/layout.tsx`, `components/convex-client-provider.tsx`, `next.config.ts` (`cacheComponents: true`), `.env.local` (Clerk's fallback redirects and the onboarding `NEXT_STEP_HREF` both go to `/`).
- Installed `convex` exports `useConvexConnectionState` and `useConvexAuth`.

## Convex concepts used (one line each)

- **Query:** a read-only function that the dashboard subscribes to. When data changes it re-runs and pushes the new result, which is what makes the page live.
- **Mutation:** a function that writes to the database in one all-or-nothing transaction.
- **Action:** a function that can call outside services (like Gemini) but can't touch the database directly. It calls queries and mutations instead.
- **Internal function:** a query, mutation or action that only our own Convex code can call. The browser and the outside world can't.
- **Index:** a sorted lookup on chosen fields, so a query reads only the matching rows instead of the whole table.
- **Scheduler:** `ctx.scheduler.runAfter(0, fn)` runs a function right after the current one finishes, so the caller doesn't wait for it.
- **Component:** a packaged mini-backend with its own tables, installed into our Convex app. Here `@convex-dev/aggregate` keeps counts that stay fast as the table grows.

## Decisions and assumptions

### Routing and shell

1. **Route.** `app/(app)/memories/page.tsx` inside a route group whose `layout.tsx` renders the top nav. The group adds nothing to the URL, and later screens drop in beside it. `/` stays the landing page. The onboarding `NEXT_STEP_HREF` stays as is, because step 2 (keys) comes next in the flow.
2. **Access.** `proxy.ts` protects `/memories(.*)`, so signed-out visitors go to `/sign-in`. It also redirects a signed-in user with no active org (`auth().orgId` empty) to `/onboarding`. `/api/mcp` stays untouched.
3. **Auth readiness.** The Convex-backed parts render inside `<Authenticated>` from `convex/react`, so no query runs before the Clerk token reaches Convex. Without this, `requireOrg` would throw "Not signed in" on the first render. A skeleton shows while auth loads.
4. **Tabs for pages that don't exist yet.** Recall, Agents and keys, Connect and Eval are visible but inert: `<span aria-disabled="true">` with the same styling, not links, so nothing 404s. Each one becomes a link when its page lands.
5. **Team switcher.** Clerk `<OrganizationSwitcher hidePersonal>` styled through `appearance` to look like the pill (rounded-full, line-2 border, 13px ink-2, 18px avatar). **Avatar:** Clerk `<UserButton>` at 24px. Both use Clerk's own images and menus, so they won't match the flat initials discs pixel for pixel. That's the same trade-off the onboarding prompt accepted, and it brings real team switching and sign-out.
6. **Live.** `LiveIndicator` shows "Live" while `useConvexConnectionState().isWebSocketConnected` is true, and "Reconnecting" in ink-3 with a grey dot otherwise. No new colours.
7. **Search ⌘K.** The field focuses on ⌘K or Ctrl+K and is debounced at 250ms. While a search is set, the grid shows results from the existing `search_text` full text index in relevance order, without day labels, under the heading "Results for “…”". Esc or clearing the field returns to the catalog. On mobile the field moves into the catalog header.

### Catalog

8. **State in the URL.** Search params hold `type`, `repo`, `agent`, `q` and `m` (the selected memory). That makes links shareable, Back works, and the "Replaced by" links are plain URLs. Filter changes use `router.replace`; selecting a card uses `<Link scroll={false}>`.
9. **Cards are links.** Each `MemoryCard` is wrapped in a `Link` to `?m=<id>`, which gives it the amber focus ring and keyboard access. `aria-current` marks the selected card. Clicking the selected card again keeps it open; ✕ closes it.
10. **Superseded cards stay out of the grid.** That matches the design. They appear greyed out under "Replaced this card" in their replacement's panel. Opening one by URL shows it in the panel with a muted "Superseded" note and a "Replaced by: <title>" link, which satisfies §7's link-to-replacement rule.
11. **Counts.** The pills count active (not superseded) cards per type, plus All, scoped to the repo filter when one is set. The muted line uses the All count. The counts do **not** reflect the agent filter or search, and the pills keep showing org or repo totals. That's stated here, not hidden.
12. **Repo filter.** The design's mock contradicts itself (Repo `acme/web` is set but `acme/api` cards show). Here the filter really filters. With no repo set, the chip reads "Any repo ⌄" and is a native `<select>` styled as a `Chip`. Once set, it reads "Repo **acme/web** ✕" with the existing `onRemove`. Options are the distinct repos on the cards loaded so far, plus the current one. There's no distinct-repos source in the backend, so a repo only seen on older, unloaded pages won't be listed. That's a known limit; a repos list would be its own small change.
13. **Agent filter.** "Any agent ⌄" is a native `<select>` styled as a `Chip`, with options from `agentKeys.list` (revoked keys included and marked "(revoked)", since their cards stay). It filters by `agentKeyId`.
14. **Day groups.** Cards are grouped by local calendar day: "Today", "Yesterday", then "Dec 5" (with the year when it isn't the current one). `when` on the card reads "1m ago", "42m ago" or "2h ago" for today and "Dec 7" before that, plus "just now" under a minute. A one-minute ticker keeps these fresh. Times are computed on the client only, which avoids a hydration mismatch.
15. **"↑ N new cards", without jumping the grid.** The paginated query is live, so new cards would normally push into the top of the grid. The page keeps a boundary at the newest `_creationTime` it has shown. Cards above the boundary aren't rendered; they're counted for the amber button, which is hidden when N is 0. Clicking it moves the boundary, scrolls to the top, and marks those cards `isNew` (the amber "New" pill) for the rest of the visit. The boundary resets when filters change. Cards don't animate in, so reduced motion is satisfied by default. This button is the screen's one amber primary action.
16. **Pagination.** 24 cards per page. A secondary "Load older cards" button sits under the grid while more pages remain.
17. **Agent mark and machine.** These come from `agentLabel` in a small helper. A label containing "Claude Code", "Codex", or "Grok Build"/"Cursor" maps to that kind; anything else maps to `other`. The card chip splits on the first " on " ("Grok Build on Sara's laptop" → "Grok Build · Sara's laptop") and falls back to the whole label.
18. **Empty fallback.** With zero cards (and no filter or search), the page shows one line plus a link to Connect, pointing at the future screen 02. A filter or search with zero results shows "No cards match. Clear filters" with a button.

### Detail panel

19. **Desktop (≥ `lg`).** A 420px sticky aside, full height under the nav and scrolling on its own. It appears only when `m` is set; otherwise the grid takes the full width. The design always shows a selection, but an empty panel would only be noise.
20. **Mobile (< `lg`).** The same content inside the existing `Sheet`, following `app/design-system/memory-detail-sheet.tsx`, which opens when `m` is set.
21. **Rows.** Only rows with a value are shown. Written by uses `AgentLabel` with the full label; Repo, Commit, Session and Files are mono, with files one per line. **The commit message ("feat: validate tool input") isn't stored anywhere, and §7 fixes the MCP inputs, so only the sha is shown.** Listed under Needs your attention.
22. **"Replaced this card".** This lists the memories whose `supersededBy` is this card (the `by_supersededBy` index, up to 5), each as a `SupersededCard` with the tilt from the design and the byline "Dec 5, by Claude Code" (date plus agent kind name), linking to `?m=<old id>`. The section is hidden when there are none.
23. **"Recalled N times".** This shows the latest 5 recalls (agent, quoted query, relative time). The count is bounded at 100 and shows "100+" past that. Zero recalls shows "Not recalled yet."
24. **Edit.** This turns the panel into a form with a type select, title input and body textarea (with the same length limits and messages as the backend), plus **Save** (amber, the panel's only primary while editing), **Cancel**, and a quiet **Delete card** link. Delete asks for an inline confirmation ("Delete this card? Agents will stop seeing it." with Delete and Keep buttons), not a browser dialog, and calls the existing `memories.remove`. Saving re-embeds the card in the background.

### Backend (Convex)

25. **`memories.list` (changed).** Adds optional `agentKeyId` and `search`. It excludes superseded cards. Without `search` it reads the org index (or the org+repo index), newest first, then post-filters type, agent and active. With `search` it uses `withSearchIndex("search_text")` scoped to `orgId` (and `repo`) with the same post-filters, paginated. As the existing code already accepts, post-filters can produce short pages.
26. **Counts with `@convex-dev/aggregate` (new component).** A `TableAggregate` over `memories`, with namespace `orgId` and sort key `[active ? 1 : 0, type, repo ?? ""]`. A count is a prefix lookup: `[1, type]` for org-wide, `[1, type, repo]` for a repo. `memories.counts` (a public query) returns `{ all, decision, failed_approach, convention, gotcha }`. The aggregate is updated in the same mutation as every memory write: `insertMemory` (insert), `supersedeWithKey` (replace the old doc after it's patched), `update` (replace), and `remove` (delete, plus a replace for each card that becomes active again). A one-off `internal.memories.backfillCounts` (an internal mutation, batched with a scheduled continuation) loads existing rows using `insertIfDoesNotExist`. I run it once on the dev deployment.
27. **Recall log (new table `recallEvents`).** Fields: `orgId`, `memoryId`, `agentKeyId`, `agentLabel`, `query` (trimmed to 120 chars). Indexes `by_memoryId` and `by_orgId`. `mcp.recall` and `mcp.listDecisions` schedule `internal.recallEvents.log` with `runAfter(0)` and the returned ids, so the agent's response never waits on the write. `listDecisions` logs the query as `list_decisions`. The schedule is skipped when nothing was returned. `memories.remove` deletes the card's events in a bounded batch, with a scheduled continuation past 200.
28. **`memories.detail` (new public query).** Returns `{ memory, replaced[], replacedBy?, recalls: { count, capped, latest[] } }` for an id in the caller's org, or `null` otherwise. Another org's id returns `null` and leaks nothing.
29. **`memories.update` (new public mutation, people only).** Args: `id`, `type`, `title`, `body`. Checks the org, validates with the same rules as `remember`, rebuilds `searchText`, clears `embedding`, and re-schedules `embedMemory` under the org's `embed` rate limit (if over the cap, it saves without one and full text still finds it). Updates the aggregate. Provenance (agent, repo, commit, session, files) isn't editable, because it records who wrote the card and where.
30. **No `orgId` argument anywhere.** Every new public function starts with `requireOrg`, and every internal one gets `orgId` only from a verified caller.

### Style

31. Tokens and existing components only. The filter pill's active state uses `bg-foreground text-background`. No new colours, radii or shadows. If a needed utility is missing (for example the superseded card's 130px area and grayscale), it's written with Tailwind utilities on existing tokens.
32. **Mobile.** The top nav keeps the logo, switcher and avatar, and the tabs become a horizontally scrolling row under it. Filters wrap. The grid is one column below `md`. Below `lg` the panel becomes the Sheet. No sideways page scroll at 360px.

## Files expected to touch

- `proxy.ts`: protect `/memories(.*)`; send people with no org to `/onboarding`.
- `app/(app)/layout.tsx` (new): the shell with `AppNav`.
- `app/(app)/memories/page.tsx` (new): metadata ("Memories · Team Brain") and Suspense around the client catalog.
- `components/app/app-nav.tsx` (new, client): brand, switcher, tabs, search, live, avatar.
- `components/memories/memories-view.tsx` (new, client): URL state, queries, layout, new-card boundary.
- `components/memories/memory-filters.tsx` (new): type pills, repo chip, agent chip.
- `components/memories/memory-grid.tsx` (new): day grouping and the card links.
- `components/memories/memory-detail.tsx` (new): panel content, edit form, delete confirmation; used by the aside and the Sheet.
- `components/memories/time.ts` (new): `relativeWhen`, `dayLabel`, `useNow`.
- `components/tb/agent-label.ts` (new): `agentKindFromLabel`, `splitAgentLabel`.
- `convex/convex.config.ts`: `app.use(aggregate)`.
- `convex/lib/counts.ts` (new): the `TableAggregate` definition.
- `convex/schema.ts`: `recallEvents` table.
- `convex/memories.ts`: `list` changes, `counts`, `detail`, `update`, aggregate wiring, `backfillCounts`, recall-event cleanup in `remove`.
- `convex/recallEvents.ts` (new): `internal.recallEvents.log`, cleanup helper.
- `convex/mcp.ts`: schedule the recall log.
- `convex/teambrain.test.ts`: new tests (below).
- `package.json` / `pnpm-lock.yaml`: `@convex-dev/aggregate`.

## Requirements

- At 1440px, `/memories` with matching sample data looks like `03-memories.png`: positions, sizes, type, colours, the card grid and the panel.
- Writing a memory through MCP makes "↑ 1 new card" appear without the grid moving. Clicking shows the card with a New pill.
- Filters, search and selection survive a reload (URL state).
- Pills have `aria-pressed`, selects have labels, the panel has a heading, and the Edit form ties its labels and errors (`aria-invalid`, `aria-describedby`). The new-cards button announces its count (`aria-live="polite"`).
- Keyboard: tab through pills, chips, cards, the panel, Edit and ✕. Esc closes the Sheet. ⌘K focuses search.

## Security considerations

- Every new public query and mutation (`counts`, `detail`, `update`, and the changed `list`) derives the org from `requireOrg` and checks `doc.orgId` before returning or writing.
- `recallEvents.log` is internal. It only runs from the MCP actions, after the key is verified, with the key's own org.
- `detail` returns no embeddings, key hashes or other orgs' recall rows. Recall events store the agent label, not the key.
- Edit can't change provenance. Delete stays people-only (Clerk session).
- Aggregate namespaces are the org id, so counts can't mix across teams.

## Acceptance criteria

- Signed out → `/memories` redirects to `/sign-in`. Signed in with no org → `/onboarding`.
- The pills show correct counts that update live, and still match after a supersede, an edit that changes the type, and a delete.
- Type, repo and agent filters and search narrow the grid. Clearing them restores it.
- Selecting a card opens the panel with provenance, replaced cards and recalls. ✕ closes it. A superseded card opened by URL links to its replacement.
- An agent `recall` hit increments "Recalled N times" on that card within seconds.
- Edit saves title, body and type. Delete removes the card and its recall rows.
- Org B sees none of org A's cards, counts, details or recall events (tests).
- At 390px: one column, the panel as a Sheet, no horizontal scroll.

## Tests to add (convex-test)

- `counts` per type and repo, after insert, supersede, update (type change) and remove (including reactivation).
- `list` excludes superseded cards; the agent filter and search work; org B gets nothing.
- `detail` returns replaced cards and recalls; org B gets `null` for org A's id.
- `recall` schedules events; `remove` deletes them.
- `update` validates limits, rebuilds `searchText`, is rejected for another org's card, and clears the embedding.

## Checks to run

- `pnpm add @convex-dev/aggregate`, then `npx convex dev --once` (codegen and schema push to the dev deployment configured in `.env.local`).
- `npx convex run memories:backfillCounts` once, on dev.
- `pnpm exec tsc --noEmit`
- `pnpm lint`
- `pnpm vitest run`
- `pnpm build`
- convex-reviewer on the diff.
- A visual check at 1440px (the PNG is 2× at 2880px) and at 390px.

## Manual test steps

1. `pnpm convex` and `pnpm dev`. Sign in with a team active and open `http://localhost:3000/memories`.
2. With a key from the backend tests or `agentKeys.create`, call MCP `remember` 3–4 times with different types and repos. The cards appear grouped under "Today" and the counts rise.
3. Leave the page open and `remember` one more. "↑ 1 new card" appears and nothing moves. Click it: the card shows at the top with a New pill.
4. Click a pill, pick a repo, pick an agent. The grid narrows and the URL updates. Reload and the filters persist. Clear them.
5. Press ⌘K and type a word from a card body. Only matching cards remain. Press Esc.
6. Click a card. The panel shows Written by, Repo, Commit, Files.
7. Call MCP `recall` with a query matching that card. "Recalled 1 time" appears with your query.
8. Call MCP `supersede` on that card. The old one leaves the grid. Open the new one: "Replaced this card" shows the old one tilted. Click it to see "Replaced by".
9. Edit the new card's title and type. The pill counts shift. Delete it. The old card returns to the grid.
10. Switch to a second team in the switcher. None of the first team's cards show.
11. DevTools at iPhone 14 width: one column, tap a card, the Sheet opens, no sideways scroll.
