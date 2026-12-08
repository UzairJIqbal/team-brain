# Implementation prompt: Clerk setup

## Goal

Add Clerk authentication to the Next.js app, linked to the Clerk application the user already picked in the Clerk Dashboard (`app_3NCpdNc8wFe7XzJVqTtBGSLEPG2`). When done, a person can sign up, sign in and sign out from the landing page, and the app runs with Clerk installed.

Out of scope for this prompt: Convex (not installed yet, so no `ConvexProviderWithClerk`, no `convex/auth.config.ts`, no Convex JWT template), the dashboard pages, the onboarding screen, the MCP route. Those come in their own prompts. This prompt uses no Convex concepts.

## Skills read

- `AGENTS.md` (§2 loop, §3 UI rules, §5 boundaries, §7 teams are Clerk organizations, §12 `proxy.ts` and MCP exclusion).
- The Clerk setup instructions the user pasted (clerk-setup flow) and the `clerk-setup`, `clerk-nextjs-patterns`, `clerk-orgs` skills.
- `node_modules/next/dist/docs/app/getting-started/proxy.md` (this Next.js uses `proxy.ts`, not `middleware.ts`).

## Code inspected

- `package.json`: Next.js 16.5.1, React 19.3, pnpm (`pnpm-lock.yaml`, `packageManager: pnpm@12.9.1`). No auth library of any kind. No `.clerk/` folder.
- `next.config.ts`: `cacheComponents: true`, so anything reading auth in a server component must sit inside `<Suspense>` or `next build` fails.
- `app/layout.tsx`: root layout with three Google fonts, `<body>` wraps children. No providers.
- `components/landing/site-nav.tsx`: already links "Sign in" to `/sign-in` and "Create a team brain" to `/sign-up` (they 404 today).
- `components.json` exists (shadcn, base-nova), so Clerk's shadcn theme applies.
- Node v24.17.0 (Clerk needs ≥ 20.9.0).

## Decisions and assumptions

1. **Use the Clerk CLI `init`, linked to the chosen app.** Run `pnpm dlx clerk@latest init --app app_3NCpdNc8wFe7XzJVqTtBGSLEPG2`. No `--framework`/`--pm` (it detects Next.js and pnpm). No `--no-skills`, so it adds Clerk's agent skills if missing. Do not create an accountless app.
2. **The user must sign the CLI in first.** Dashboard sign-in does not sign in the CLI. Before `init`, the user runs `npx -y clerk@latest auth login` in their own terminal. I will not run it for them.
3. **Clerk plugin.** Install via `npx -y plugins add clerk/skills --yes` only if the Clerk plugin is not already present in Claude Code (skills `clerk-*` are already available on this machine, so check first; likely skip).
4. **Keys.** `init` writes development keys to `.env.local`. I never read or print env files. Add `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=` and `CLERK_SECRET_KEY=` (empty) to a committed `.env.example`, and make sure `.env*.local` is gitignored.
5. **Files `init` is expected to create or change** (I will review its output and fix what doesn't fit):
   - `proxy.ts` at the root with `clerkMiddleware()`. It protects nothing by default. Keep it that way for now; the future `/api/mcp` route must stay unprotected (agents have no Clerk session), and I'll add a comment saying so.
   - `app/layout.tsx`: `<ClerkProvider>` inside `<body>`, with the shadcn theme.
   - `app/sign-in/[[...sign-in]]/page.tsx` and `app/sign-up/[[...sign-up]]/page.tsx`, each wrapping `<SignIn />` / `<SignUp />` in `<Suspense>` (required by `cacheComponents`), centred on the room background.
6. **Theme.** `pnpm add @clerk/ui`, `appearance={{ theme: shadcn }}` on `ClerkProvider`, and `@import '@clerk/ui/themes/shadcn.css';` in `app/globals.css`. Clerk then picks up our shadcn tokens (amber `primary`, dark surfaces). No new hex values. Dark theme only.
7. **Nav controls.** In `site-nav.tsx`, wrap the auth area in `<Suspense>`:
   - signed out: keep the existing "Sign in" link and amber "Create a team brain" button (they now route to Clerk pages).
   - signed in: show `<UserButton />` in place of both.
   No duplicate buttons.
8. **Organizations.** Teams are Clerk organizations (§7), but enabling them is a setting change on the Clerk app. After base setup works I'll ask before running `enable orgs` (dry run first). The `OrganizationSwitcher` and onboarding screen belong in the dashboard prompt.

## Files expected to touch

- `package.json`, `pnpm-lock.yaml` (`@clerk/nextjs`, `@clerk/ui`)
- `proxy.ts` (new)
- `app/layout.tsx`, `app/globals.css`
- `app/sign-in/[[...sign-in]]/page.tsx`, `app/sign-up/[[...sign-up]]/page.tsx` (new)
- `components/landing/site-nav.tsx`
- `.env.example` (new), `.gitignore` if needed
- `.clerk/` and agent skill files created by `init` (reviewed, `.clerk/` claim files kept private)

## Security considerations

- `CLERK_SECRET_KEY` stays server-only; only `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` reaches the browser.
- Never read, print or commit `.env.local` or `.clerk/*keyless*` files.
- `proxy.ts` must not protect `/api/mcp` later; MCP auth is the agent key checked in Convex.
- No change to app settings (orgs, sign-in methods) without asking.

## Acceptance criteria

- `@clerk/nextjs` installed; `proxy.ts` exists with `clerkMiddleware`; `ClerkProvider` inside `<body>`.
- `/sign-in` and `/sign-up` render Clerk's components themed dark with amber primary.
- Landing nav shows Sign in / Create a team brain when signed out and the user avatar when signed in.
- `clerk doctor` reports no blocking issues.
- Type check, lint and production build pass.

## Checks to run

- `pnpm dlx clerk@latest doctor`
- `pnpm exec tsc --noEmit`
- `pnpm lint`
- `pnpm build`
- `pnpm dev`, then load `/`, `/sign-in`, `/sign-up` in the browser.
- (Vitest and `npx convex dev` don't exist in the project yet; skipped and reported as such.)

## Manual test steps

1. In your terminal: `npx -y clerk@latest auth login` (before I run `init`).
2. `pnpm dev`, open http://localhost:3000.
3. Click "Create a team brain", sign up with your email (dev code `424242` works for `+clerk_test` emails).
4. You land back on `/`; the nav shows your avatar instead of the two buttons.
5. Click the avatar → Sign out; the two buttons return.
6. Open `/sign-in` directly; it is dark-themed with an amber primary button.
