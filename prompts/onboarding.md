# Implementation prompt: onboarding, step 1 (name your team)

## Goal

Build `/onboarding` exactly as `design/screens/10-onboarding.png` on desktop, sensible on mobile. A signed-in person names their team, picks its URL, optionally invites teammates, and the team is created as a **Clerk organization** (AGENTS.md §7: teams are Clerk organizations).

- **Top bar (64px, line under it):** logo + serif "Team Brain"; centred 3-step indicator (1 Name your team: amber, active; 2 Create an agent key; 3 Connect an agent: inactive); user avatar on the right.
- **Left column (520px):** mono amber "STEP 1 OF 3", serif h1 "Start your team's memory", muted intro, Team name field (+ hint), Team URL field (`teambrain.dev/` faint prefix + mono slug), "Invite teammates (optional)" rows of email + role select, hint, amber "Create team and continue" + ghost "Skip invites", "Already invited to a team? Accept your invite".
- **Right column:** "Preview" label and a live panel: team name (h2), amber "NEW TEAM" badge, "0 cards · 0 agents · N people", separator, dashed "Your first card will land here" placeholder, and a faded, tilted CONVENTION index card "What your agents will write".

Out of scope: steps 2 and 3 (they're `06-new-key-dialog.png` / `07-connect-agent.png` and get their own prompts), the dashboard, renaming a team later. This page uses **no Convex functions** (no query, mutation, action, index or internal function): creating an organization and sending invites are Clerk operations, and Convex will later read the org id from the Clerk token as already wired.

## Skills read

- `AGENTS.md` §3 (UI rules, tokens only, amber only for the action), §7 (teams = Clerk orgs, user with no org sees onboarding), §12 (`proxy.ts`, keep `/api/mcp` unprotected).
- `clerk-orgs`: Organizations must be enabled; `createOrganization({ name, slug })`, `organization.inviteMember({ emailAddress, role })`, roles `org:member` / `org:admin`, user invitations via `useOrganizationList({ userInvitations: true })`. Checked against `@clerk/shared` v4 types in `node_modules`.
- `clerk-nextjs-patterns`: `createRouteMatcher` + `auth.protect()` in `proxy.ts`; `taskUrls` for the `choose-organization` session task.
- `design/design-system.md`: onboarding "uses Clerk `<CreateOrganization>` or a custom form calling Clerk".

## Code and design inspected

- `design/screens/10-onboarding.png`, `design/html/10-onboarding.html` + `tb.css` (exact values):
  - top: `height:64px; padding:0 40px; border-bottom line`; brand serif 22px; steps `gap:28px`, step `gap:10px`, weight 500, ink-3; circle 24px, 1px line-2 border, Martian 10px; active: lamp fill, on-lamp text, ink label.
  - body: `grid 520px 1fr; gap:64px; padding:56px 80px; max-width:1300px; margin auto`.
  - eyebrow mono 11px, `.08em`, lamp-ink; h1 10px below (type-h1); intro muted 8px below.
  - fields 22px apart; label 13/500, 6px below; inputs 34px (design shows the name input focused with the amber ring); hint 12px ink-3, 6px above.
  - invite rows `gap:8px`, 8px apart, role select 120px wide.
  - buttons 30px above, gap 12; primary `height:40px; padding:0 18px`.
  - "Already invited" xs ink-3, 18px above, link lamp-ink.
  - preview label small ink-3, 12px below; panel surface, line border, radius 14 (`rounded-modal`), padding 24. Separator margin 18px 0. Placeholder 110px, 1.5px dashed line-2, radius 10, serif italic 18px ink-3. Sample card 34px below, `opacity:.55; rotate(-1.5deg)`, `when` "soon", chips "your agent", "your repo".
- `app/sign-in/[[...sign-in]]/page.tsx` (layout pattern, `Suspense` for cacheComponents), `app/layout.tsx` (`ClerkProvider`), `proxy.ts` (`clerkMiddleware()`, protects nothing), `components/ui/{input,button,badge}.tsx` (`Badge variant="ok"` is the NEW TEAM badge), `components/tb/{logo,memory-card}.tsx`, `app/globals.css`, `next.config.ts` (`cacheComponents: true`).

## Decisions and assumptions

1. **Custom form calling Clerk, not `<CreateOrganization />`.** The prebuilt component can't show invites with roles on the same step, the Team URL prefix, or the live preview. The form calls `clerk.createOrganization({ name, slug })`, then `organization.inviteMember(...)` per filled row, then `setActive({ organization })` so the Clerk token (and therefore Convex) carries the new org.
2. **Slug.** Auto-derived from the name (lowercase, non-alphanumerics → `-`, trimmed, max 48) until the person edits the URL field; after that it's theirs. Clerk rejects taken slugs; the error shows under the URL field ("That URL is taken. Try another.").
3. **Invites.** Starts with two rows as in the design. When the last row gets an email, another empty row appears (max 4). Role is a native `<select>` (Member = `org:member`, Admin = `org:admin`) styled as the 34px input with a chevron. Native select keeps keyboard/screen reader behaviour for free and there's no Select in `components/ui/`. Invalid emails are flagged inline before anything is created.
4. **Order of operations and partial failure.** Validate → create org → send invites in parallel → set active → navigate. If the org is created but an invite fails, the team is not rolled back: the page still continues, and shows which emails failed so they can be re-sent from the team settings later. No double-submit: button shows "Creating team…" and is disabled while pending.
5. **"Skip invites"** creates the team with no invites (same validation for name/URL).
6. **Preview is live:** team name (falls back to "Your team" when empty), people = 1 + valid invite emails (so the design's state shows "2 people").
7. **"Accept your invite"** toggles an inline list (under the link) of the person's pending invitations from `useOrganizationList({ userInvitations: true })`, each with the team name and an Accept button (`invitation.accept()` → `setActive` → continue). Empty: "No pending invites for <email>." No separate page.
8. **After step 1:** steps 2 and 3 don't exist yet, so "continue" navigates to `/` via one constant (`NEXT_STEP_HREF`) that the key prompt will point at step 2.
9. **Access.** `proxy.ts` gets `createRouteMatcher(["/onboarding(.*)"])` → `auth.protect()` (signed-out → `/sign-in`). `/api/mcp` stays untouched. `ClerkProvider` gets `taskUrls={{ "choose-organization": "/onboarding" }}` so, if the Clerk app uses "Membership required", Clerk's org-selection task sends people here instead of its default screen.
10. **Avatar:** Clerk `<UserButton />` sized to 24px (it's the real user's avatar and gives sign-out). Its image comes from Clerk, so the design's flat pale initials disc isn't reproduced pixel-for-pixel; no new colour tokens are added for it.
11. **Mobile (< `lg`).** One column, preview below the form. Top bar padding 16px; step labels hidden below `md` (circles stay, the active label stays visible); invite row keeps email + a 104px select; buttons wrap. No horizontal scroll at 360px.
12. **No new tokens, colours, radii or shadows.** Dashed border uses `border-line-2`, card uses `MemoryCard`.
13. **Prerequisite:** Organizations must be enabled on the Clerk app (Dashboard → Organizations). I won't change Clerk settings; I'll tell you if creation fails because they're off.
14. **Branch.** You're on `convex-setup` with uncommitted backend work. I touch only the files below and don't commit.

## Files expected to touch

- `app/onboarding/page.tsx` (new): server component, top bar + layout, `metadata` title "Create your team · Team Brain".
- `components/onboarding/team-form.tsx` (new, client): the form, slug logic, invites, Clerk calls, the invitations list.
- `components/onboarding/team-preview.tsx` (new): the preview panel (props: name, people).
- `components/onboarding/onboarding-steps.tsx` (new): the 3-step header indicator.
- `proxy.ts`: protect `/onboarding`.
- `app/layout.tsx`: `taskUrls` on `ClerkProvider`.

## Requirements

- 1440px desktop matches the PNG: positions, sizes, type, colours.
- Tokens from `globals.css` only; amber only on the active step, eyebrow, primary button, NEW TEAM badge, links and focus ring.
- Labels tied to inputs (`htmlFor`), errors via `aria-invalid` + `aria-describedby`, the step indicator uses `aria-current="step"`, pending state announced (`aria-live`).
- Creating a team really creates a Clerk org with that name/slug, makes it active, and sends the invites with the chosen roles.

## Security considerations

- All writes go through Clerk with the signed-in user's session; no secrets on the page, no Convex calls, no org id taken from user input.
- `/onboarding` requires sign-in; `/api/mcp` remains outside Clerk protection.
- Invite role is limited to the two Clerk system roles; Clerk enforces that only org admins can invite (the creator is admin).

## Acceptance criteria

- `/onboarding` at 1440px looks like `10-onboarding.png` (with "Acme web" typed and one invite).
- Signed out → redirected to `/sign-in`.
- Create with name + one invite → org appears in Clerk dashboard with that slug; invite email sent with the chosen role; org is active (`useAuth().orgId` set); navigates on.
- Taken slug → inline error, nothing created. Empty name → inline error.
- At 390px: one column, nothing overflows.
- Type check, lint, tests and build pass.

## Checks to run

- `pnpm exec tsc --noEmit`
- `pnpm lint`
- `pnpm vitest run` (existing Convex tests; this change adds no Convex logic)
- `pnpm build`
- Visual check at 1440px and 390px against the PNG.

## Manual test steps

1. Make sure Organizations are on: Clerk Dashboard → Organizations → Settings → Enable.
2. `pnpm dev` (and `pnpm convex` in another terminal), sign in, open `http://localhost:3000/onboarding`.
3. Type "Acme web": URL becomes `acme-web`, preview title updates. Add `you+clerk_test@example.com` as Member: preview says "2 people", a third row appears.
4. Click "Create team and continue": button shows "Creating team…", then you land on `/`.
5. Clerk Dashboard → Organizations: "Acme web" with slug `acme-web`, one pending invitation (Member).
6. Back on `/onboarding`, type "Acme web" again → "That URL is taken" under Team URL.
7. Sign out and open `/onboarding` → sent to `/sign-in`.
8. DevTools at iPhone 14 width: single column, preview under the form, no sideways scroll.
