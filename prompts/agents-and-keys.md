# Implementation prompt: Agents and keys (screen 05)

## Goal

Build `/keys` to match `design/screens/05-agents-and-keys.png` on desktop and adapt it sensibly on mobile.

- **Top nav:** the shared `AppNav`, with **Agents and keys** active (amber underline) and Memories inactive.
- **Header:** serif h1 "Agents and keys", the muted line "Each agent gets its own key. Revoke one and only that agent loses access." under it, and the amber **+ New agent key** button on the right.
- **Keys table (panel):** columns Agent, Key, Last used, Created by, and a 40px actions column.
  - Active row: coloured `AgentMark` plus the label in ink, the mono key prefix with "…", the last-used time ("1 min ago"), the creator ("Uzair J.") in muted text, and a faint ⋯ button.
  - Revoked row: grey mark, the label struck through, ink-3 text, "Never again" for Last used, a neutral "Revoked Dec 6" badge in the Created by column, and no ⋯ button.
- **Footnote:** "Keys are stored as a SHA-256 hash. Team Brain cannot show a key again after you close the dialog."
- **+ New agent key** opens a small naming step, creates the key, and then shows the screen 06 "Copy your new key" dialog with the real key.
- **⋯** opens a menu with **Revoke key**, which asks for confirmation in a dialog.

Out of scope: the Connect page (screen 07), onboarding step 2, any change to the key format or the MCP tools.

## Skills read

- `AGENTS.md` §3 (tokens only, amber only for actions, keys may use tables, dark only), §5 (key management is a Convex function; the raw key is shown once), §7 (agent keys: prefix visible, revoked fails immediately), §12, §13.
- `design/design-system.md`: copy rules ("Agents and keys", "Revoke key", "I saved the key"; empty states give the next step), radii (6 controls, 10 panels, 14 modals).
- `node_modules/next/dist/docs/`: route groups and `usePathname` in a client component, before touching routing.
- `shadcn` skill: adding `dropdown-menu` for the `base-nova` (Base UI) style.
- Convex: **no backend changes are planned.** If one turns out to be needed, read `convex/_generated/ai/guidelines.md` first, run convex-reviewer, and add a second-org test.

## Code and design inspected

- `design/screens/05-agents-and-keys.png`, `design/html/05b-keys-list.html`, `design/html/05-keys.html` (with the dialog), `design/html/tb.css`. The exact values (later rules in tb.css win):
  - Content: `padding:24px 32px 32px`, `gap:20px`. h1 serif 42/46. The muted line sits 4px below it. The header is a flex row with space-between.
  - Panel: surface, 1px line, 10px radius. Header row: `padding:8px 16px`, 12px, ink-3, weight 500, raised background, line under it. Rows: `padding:12px 16px` with a line between them. Columns are `1.4fr 1fr 1fr 1fr 40px` with a 12px gap.
  - Footnote: small, faint.
- `components/tb/agent.tsx` (`AgentLabel`, `AgentMark` with `revoked`), `components/tb/agent-label.ts` (`agentKindFromLabel`), `components/ui/table.tsx`, `components/ui/badge.tsx` (`neutral`), `components/ui/dialog.tsx`, `components/ui/button.tsx`, `components/ui/input.tsx`, `components/ui/alert.tsx` (`warning`).
- `app/design-system/page.tsx` "Keys table" specimen (~L258) and `app/design-system/new-key-dialog.tsx` (the screen 06 specimen).
- `components/app/app-nav.tsx` (Memories is hard-coded active; the other tabs are inert spans), `app/(app)/layout.tsx`, `app/(app)/memories/page.tsx`, `components/memories/memories-view.tsx` (the `AuthLoading` / `Authenticated` / `Unauthenticated` and "can't reach" pattern), `components/memories/time.ts` (`useNow`, `shortDate`).
- `convex/agentKeys.ts`: `list` (newest first, no hash), `create` (an **action**, a function that can use real randomness or call outside services but reaches the database only through other functions; this one returns the raw key once), `revoke` and `setSavedWhere` (**mutations**, functions that write to the database in one transaction). Creating, revoking and editing the note all require an admin. `convex/lib/keys.ts`: keys look like `tb_live_<43 base64url chars>`, and the stored prefix is the first 12 characters.
- `proxy.ts`: protects `/onboarding` and `/memories`, and sends people without a team to `/onboarding`.

## Decisions and assumptions

1. **Route.** `app/(app)/keys/page.tsx`, inside the existing `(app)` group so it gets `AppNav`. Add `/keys(.*)` to both `isProtectedRoute` and `needsTeam` in `proxy.ts`.
2. **Nav.** `AppNav` reads `usePathname()`. Memories and Agents and keys become links, and the active one gets `aria-current="page"` plus the lamp border. Recall, Connect and Eval stay inert "Coming soon" spans.
3. **Key column.** Shows `${keyPrefix}…` in mono, e.g. `tb_live_9fK2…`, matching the design. New keys are generated as `tb_live_…`; keys made earlier keep working because lookup is by hash.
4. **Created by.** The backend stores the Clerk user id. The client maps it to "First L." with Clerk `useOrganization({ memberships: { pageSize: 100 } })`. For someone who left the team it shows "Former member", and while loading it shows an ink-3 "…". No backend change.
5. **Last used.** A small formatter matches the screen: "just now", "N min ago", "N h ago", "Yesterday", then `shortDate` ("Dec 6"). A key that has never been used shows "Never used" (not in the design, but it will happen). Revoked keys show "Never again". The time comes from `useNow()`, so it is computed only in the browser and refreshes every minute. `lastUsedAt` is throttled to one write per minute on the backend, so minute resolution is honest.
6. **Ordering.** Active keys first (newest first), then revoked keys (newest revocation first), sorted on the client.
7. **Shared table.** The row markup moves into `components/keys/keys-table.tsx`, which both `/keys` and the `/design-system` specimen use. The specimen passes sample rows, so the two can't drift.
8. **Agent mark.** `agentKindFromLabel(label)` picks the colour, as on the memories page.
9. **Admins only.** `useAuth().orgRole === "org:admin"` decides. Members see "+ New agent key" disabled, with the title "Only team admins can create keys", and no ⋯ buttons. The backend already enforces this, so the UI only avoids dead-end clicks.
10. **⋯ menu.** Add shadcn `dropdown-menu` (Base UI Menu), themed with the existing tokens (raised background, line border, 6px radius). It has one item, **Revoke key**, in destructive text. When the key has a "Where did you save it?" note, it shows as a muted label at the top of the menu ("Saved in 1Password") so the team can find it.
11. **Revoke confirmation.** A `Dialog`, not `confirm()`. Title: "Revoke Claude Code on Uzair's Mac?". Body: "This agent loses access on its next call. Other agents keep working. Cards it wrote stay." Buttons: **Keep key** (outline) and **Revoke key** (destructive). It calls `agentKeys.revoke`, and errors show inline in the dialog. The row turns revoked live, because the list query is reactive.
12. **New key flow (two steps in one dialog).**
    - **Step 1, "New agent key":** an "Agent" select (Claude Code, Codex, Grok Build (was Cursor), Other) and a "Runs on" input (placeholder "Uzair's Mac"). These build the label "Claude Code on Uzair's Mac", so the mark comes out right. "Other" shows a free-text label input instead. A live preview of the label sits under the fields. **Create key** (amber) calls `agentKeys.create`. Cancel closes the dialog. The label limit and error text match the backend.
    - **Step 2, "Copy your new key":** the screen 06 layout from `new-key-dialog.tsx`, with the real raw key, **Copy** (the copy state shows "Copied"), the warning, and the optional "Where did you save it?" field. **I saved the key** saves the note with `setSavedWhere` (only when it isn't empty) and closes the dialog. **Connect this agent** is disabled with the title "Coming soon", because the Connect page doesn't exist yet. **Flagged.**
    - While step 2 is showing, the dialog does not close on an outside click or Esc, so the key can't be lost by accident. Only **I saved the key** closes it. The raw key lives only in component state, is cleared on close, and is never logged or put in a URL.
13. **States.**
    - Same shell as memories: a skeleton while auth or data loads (`AuthLoading`, plus `list === undefined`), the "Can't reach Team Brain right now…" alert after 3 failed connects, and "Your session ended. Sign in" when the session has ended.
    - **Empty:** a panel saying "No agent keys yet. Create one for each agent that should read and write your team's memory." with the **+ New agent key** action (members see "Ask a team admin to create one.").
14. **Mobile (< `md`).** The table becomes a stacked list inside the same panel. Each row shows the mark and label with ⋯ on the right, then a mono prefix · last used line, then the creator or revoked badge. The header wraps, and the button moves under the muted line, full width. 16px side gutter, no horizontal scroll.
15. **Page title.** `"Agents and keys · Team Brain"`.

## Files to touch

- `app/(app)/keys/page.tsx` (new): metadata and the client view.
- `components/keys/keys-view.tsx` (new): the auth shell, data, sorting, header, empty state, and footnote.
- `components/keys/keys-table.tsx` (new): the shared presentational table and mobile list.
- `components/keys/new-key-dialog.tsx` (new): the two-step create flow.
- `components/keys/revoke-key-dialog.tsx` (new).
- `components/keys/format.ts` (new): the last-used formatter and "First L." name helper.
- `components/ui/dropdown-menu.tsx` (new, via shadcn, then themed).
- `components/app/app-nav.tsx`: active tab from the pathname; Agents and keys becomes a link.
- `proxy.ts`: protect `/keys`.
- `app/design-system/page.tsx`: the specimen uses `KeysTable`. `new-key-dialog.tsx` there stays a static specimen.

## Requirements

- Only tokens from `app/globals.css`. No hex values, no new colours, radii or shadows. Amber only on **+ New agent key**, **Create key**, **I saved the key**, the active tab, and focus rings.
- The ⋯ buttons and menu items work from the keyboard and have labels ("Actions for Claude Code on Uzair's Mac").
- No `Date.now()` during render on the server. Relative times come from `useNow()` only.

## Security considerations

- The raw key exists only in the response from `create` and in dialog state. It is cleared on close, never logged, and never stored in the URL or `localStorage`.
- The UI never asks for or sends an `orgId`. The backend derives it from the token, and `list` never returns `keyHash`.
- Admin checks in the UI are cosmetic. `requireAdmin` in Convex is the real gate.
- `/keys` is protected by Clerk in `proxy.ts`. `/api/mcp` stays untouched.

## Acceptance criteria

- At 1440px wide, `/keys` matches the PNG: spacing, type, colours, column widths, the revoked row, and the footnote.
- The nav shows Agents and keys as active on `/keys` and Memories as active on `/memories`.
- An admin can create a key, copy it, save a note, and see the new row appear at the top live. Revoking moves the row to the bottom in the revoked style.
- A member sees the table but can't create or revoke.
- Empty, loading, unreachable and signed-out states render as described.
- At 375px wide there is no horizontal scroll, and every action is reachable.

## Checks to run

- `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`, `pnpm build` (routes and proxy change).
- `npx convex dev --once` to confirm the backend still typechecks (no Convex files change).
- The Convex reviewer is not run unless a Convex file changes, and the report says so.
- Open `/keys` and `/design-system` in the browser and compare with the PNG.

## Manual test steps

1. `pnpm convex` and `pnpm dev`, then sign in as a team admin.
2. Click **Agents and keys** in the nav, and check that the URL is `/keys` and the tab is underlined in amber.
3. With no keys: see the empty state and click **+ New agent key**.
4. Choose Claude Code and type "Uzair's Mac". Check that the preview reads "Claude Code on Uzair's Mac", then click **Create key**.
5. Click **Copy** and paste somewhere to confirm it starts with `tb_live_`. Press Esc and click outside, and check that the dialog stays open.
6. Type "1Password" and click **I saved the key**. The row appears with an orange C mark, the `tb_live_…` prefix, "Never used", and your name.
7. Use the key with an agent (or curl `/api/mcp`), and check that Last used becomes "just now" without a reload.
8. Open ⋯, check for "Saved in 1Password", then click **Revoke key** → **Revoke key**. The row moves to the bottom, struck through, with "Never again" and "Revoked Dec 10".
9. Switch to a member account: the button is disabled and there are no ⋯ buttons.
10. Narrow the window to 375px: the rows stack, with no sideways scroll.
