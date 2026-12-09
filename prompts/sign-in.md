# Implementation prompt: sign-in page

## Goal

Replace the bare `app/sign-in/[[...sign-in]]/page.tsx` (a centred, default-styled `<SignIn />`) with the split-screen sign-in page in `design/screens/09-sign-in.png`, exact on desktop and sensible on mobile.

- **Left (room background):** logo + "Team Brain" top-left; a centred 400px column with serif "Welcome back", the muted line "Sign in to see what your agents learned.", then the Clerk card: Continue with Google, Continue with GitHub, "or" divider, Email address field, full-width amber Continue, "No account? Create a team brain", and under the card "Secured by Clerk · Development mode".
- **Right (surface background, left border):** serif italic "While you were away…", two tilted index cards (FAILED APPROACH and DECISION), and "3 new cards from 2 agents since your last visit."

Out of scope: the sign-up page (stays as it is; it gets the same treatment in its own prompt), onboarding, real "while you were away" data. This page uses no Convex functions (no query, mutation, action, index or internal function); the right panel is static sample content.

## Skills read

- `AGENTS.md` §3 (UI), §7 (Clerk orgs are teams), §12 (`proxy.ts`, MCP excluded from protection).
- `clerk-custom-ui`: current SDK (v7) appearance API: `appearance.variables`, `appearance.elements` (class names per element), `appearance.options`, and the `shadcn` theme (already applied in `app/layout.tsx`, with `@clerk/ui/themes/shadcn.css` imported in `globals.css`). Custom hook flows are in `core-3/custom-sign-in.md`.
- `clerk-nextjs-patterns` / `clerk-setup`: `<SignIn />` on an optional catch-all route, `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in`.
- `node_modules/next/dist/docs/` for `metadata` and server/client boundaries.

## Code and design inspected

- `design/screens/09-sign-in.png` and `design/html/09-sign-in.html` (exact values):
  - grid `1fr 1fr`, full viewport height.
  - left: padding `32px 56px`; brand serif 22px; form column `width:400px; margin:auto`.
  - heading `h1` (type-h1), subtitle muted, 8px above.
  - card: surface, line border, radius 14 (`rounded-modal`), padding 28, 24px above, `shadow-pop`.
  - OAuth buttons: 40px, line-2 border, radius 8, raised, weight 500, gap 10, 10px apart.
  - "or": 12px ink-3, lines either side, margin 18px 0.
  - input full width with the amber focus ring; Continue 40px, full width, 16px above.
  - footer link line: small, ink-3, amber "Create a team brain", 16px above. "Secured by Clerk · Development mode" xs ink-3, 14px under the card.
  - right: surface, `border-left` line, `padding:0 72px`, vertically centred, overflow hidden. Label serif italic 22px ink-3, 28px below. Cards 380px wide; first `rotate(-2deg)`; second `rotate(1.5deg)`, `margin: 34px 0 0 90px`. Caption muted, 44px above, max 420px.
- `app/sign-in/[[...sign-in]]/page.tsx`, `app/sign-up/...` (bare Clerk components in `Suspense`), `app/layout.tsx` (`ClerkProvider appearance={{ theme: shadcn }}`), `proxy.ts` (`clerkMiddleware()`, protects nothing by default, so `/sign-in` is already public and `/api/mcp` untouched).
- `components/tb/memory-card.tsx` (`MemoryCard` with type, title, body, agent, repo, when), `components/tb/logo.tsx`, `components/landing/site-nav.tsx` (`landingLinks.signUp = "/sign-up"`), `app/globals.css` tokens.

## Decisions and assumptions

1. **Clerk's prebuilt `<SignIn />`, restyled, not a custom hook flow.** The prebuilt component already handles OAuth redirects, email codes, passwords, MFA, bot protection and errors. Restyling it with `appearance` matches the design's card while keeping all of that. A custom `useSignIn` flow would be a lot of auth code to own for the same look. The card in the design *is* Clerk's card (it even shows Clerk's "Secured by Clerk · Development mode" footer).
2. **Appearance lives in one file**, `components/auth/clerk-appearance.ts`, exported as `authAppearance` (so sign-up can reuse it later). It uses `elements` with Tailwind token classes only, no hex:
   - hide Clerk's own header (title/subtitle) because the page renders "Welcome back" above the card;
   - card: `bg-surface border rounded-modal p-7 shadow-pop`, width 100% of the 400px column;
   - social buttons: block style (`options.socialButtonsVariant: "blockButton"`), `h-10 rounded-control border-line-2 bg-raised font-medium`;
   - divider "or": ink-3 12px, line colour `bg-line`;
   - label, input (`h-10`, amber focus via the global ring), primary button (`h-10 w-full` amber);
   - footer action: ink-3, link `text-lamp-ink`; "Secured by Clerk" row moved visually under the card as in the design (Clerk renders it in the card footer; styled xs ink-3, transparent background).
   Exact element keys are checked against the `@clerk/ui` types at build time.
3. **Copy via `localization`.** Footer becomes "No account?" + "Create a team brain" (Clerk keys `signIn.start.actionText` / `actionLink`). The link still goes to `/sign-up`.
4. **Google and GitHub buttons appear only if those providers are enabled in the Clerk dashboard.** Code can't turn them on. Same for "Development mode", which Clerk shows only on a dev instance and drops in production, as it should.
5. **Files.**
   - `app/sign-in/[[...sign-in]]/page.tsx`: server component, the split layout, `metadata` title "Sign in · Team Brain". `<SignIn appearance={authAppearance} />` stays wrapped in `Suspense` (cacheComponents needs it).
   - `components/auth/away-panel.tsx`: the right panel, server component, two `MemoryCard`s (`failed_approach` "next/font breaks the Edge bundle" / "Load fonts only in app/layout.tsx." / "Codex · CI" / "acme/web" / "2h"; `decision` "Teams are Clerk organizations" / "Never a custom team table." / "Claude Code" / "acme/web" / "5h"). Static sample copy. It stays readable to screen readers as a `<aside aria-label="Recent cards">`; the page keeps one `h1`.
   - `components/auth/clerk-appearance.ts`: shared appearance + localization.
6. **Mobile (< `lg`).** Single column: the right panel is hidden (it's flavour, and the form must come first on a phone). Left padding drops to 16px gutters; form column becomes `w-full max-w-100`. The Clerk card keeps 28px padding down to 360px (drops to 20px below `sm`).
7. **No new tokens, colours, radii or shadows.** Google's multicolour mark is Clerk's own provider icon, not ours.
8. **Branch.** You're on `convex-setup` with uncommitted backend work. I'll touch only the files below and won't commit; you decide where it lands.

## Files expected to touch

- `app/sign-in/[[...sign-in]]/page.tsx` (rewrite)
- `components/auth/away-panel.tsx` (new)
- `components/auth/clerk-appearance.ts` (new)

## Requirements

- Desktop (~1440px) matches the PNG: split, positions, sizes, type, colours.
- Only tokens from `globals.css`; amber only on Continue, the sign-up link and the focus ring.
- Sign-in works end to end with Clerk: email code/password and any enabled OAuth; after sign-in, Clerk redirects as configured (default `/`).
- No horizontal scroll at 390px and 360px.

## Security considerations

- All auth stays in Clerk; the page holds no secrets and handles no credentials itself.
- `/sign-in` must stay public and `/api/mcp` must stay outside Clerk protection; `proxy.ts` is not changed.
- No user data on the page; the right panel is static sample copy, not another team's memories.

## Acceptance criteria

- `/sign-in` at 1440px looks like `09-sign-in.png` (with Google/GitHub enabled in the Clerk dashboard).
- At 390px: one column, form first, nothing overflows.
- Signing in with a Clerk test email (`+clerk_test`, code `424242`) works and lands back on the app.
- Clerk's later steps (code entry, errors) still read well in the dark theme.
- Type check, lint and build pass.

## Checks to run

- `pnpm exec tsc --noEmit`
- `pnpm lint`
- `pnpm build`
- `pnpm vitest run` (existing Convex tests; this change adds no logic to test)
- Visual check at 1440px and 390px against the PNG (headless Chrome screenshots).

## Manual test steps

1. `pnpm dev`, open `http://localhost:3000/sign-in`.
2. Compare side by side with `design/screens/09-sign-in.png`.
3. Click into Email address: amber focus ring. Tab through: ring on every control.
4. Enter `you+clerk_test@example.com`, Continue, enter code `424242`: you're signed in and redirected.
5. Sign out, return to `/sign-in`, click "Create a team brain": goes to `/sign-up`.
6. DevTools phone width (iPhone 14): single column, form first, no sideways scroll.
7. If Google/GitHub buttons are missing: enable them in Clerk dashboard → User & authentication → Social connections.
