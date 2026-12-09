# Implementation prompt: connect the app to Convex with Clerk auth

## Goal

Connect the Next.js app to the Convex dev deployment `strong-bison-676` and make Convex trust Clerk sign-ins, so that every Convex function can call `ctx.auth.getUserIdentity()` and get the signed-in person and their active organization. After this, the dashboard, keys and memories prompts can be built on top.

Out of scope: the schema tables, the org auth helper, any query or mutation, Vitest, the MCP route, the dashboard UI. Those come in their own prompts. Nothing user-visible changes in this prompt.

## Skills read

- `AGENTS.md` §5 (Convex is the trust boundary, dashboard gets the Clerk token through `ConvexProviderWithClerk`), §7 (teams are Clerk organizations, `orgId` from the identity), §12 (Clerk ↔ Convex token setup, org id in claims).
- `convex/_generated/ai/guidelines.md`, "Authentication guidelines": `convex/auth.config.ts` is required, `domain` is the JWT issuer, `applicationID` must match the token audience, otherwise `getUserIdentity()` is always `null`.
- `node_modules/convex/dist/esm/react-clerk/ConvexProviderWithClerk.js`: if the Clerk session token already has `aud: "convex"` (Clerk's native Convex integration) it sends the session token; otherwise it asks for a JWT template named `convex`. It refreshes the token whenever `orgId`, `orgRole` or `sessionId` changes, so switching organization re-authenticates Convex automatically.
- `node_modules/convex/.../server/authentication.d.ts`: `UserIdentity` exposes custom JWT claims (`[key: string]: JSONValue`), so the organization claim is readable in Convex.
- `prompts/clerk-setup.md` for what Clerk setup already did.

## Convex concepts used

- **Deployment**: one running Convex backend (database + functions). Ours is the dev deployment `strong-bison-676`; `npx convex dev` pushes the code in `convex/` to it on every save.
- **`convex/auth.config.ts`**: tells the deployment which identity provider's tokens to accept. Convex checks each token's issuer and audience against it.
- **Convex environment variable**: a value stored on the deployment (not in the repo, not in Vercel), read in Convex code with `process.env`. Set with `npx convex env set`.
- **`ConvexReactClient` / provider**: the browser-side client that talks to the deployment over a websocket and keeps queries live; the provider passes it the Clerk token.

## Code inspected

- `.env.local` already has `CONVEX_DEPLOYMENT=dev:strong-bison-676`, `NEXT_PUBLIC_CONVEX_URL=https://strong-bison-676.convex.cloud`, `NEXT_PUBLIC_CONVEX_SITE_URL`, and the Clerk dev publishable key (instance `distinct-leopard-6062`).
- `npx convex env list`: no Convex env vars set yet.
- `convex/schema.ts`: empty `defineSchema({})`. No `auth.config.ts`.
- `app/layout.tsx`: `<ClerkProvider appearance={{ theme: shadcn }}>` inside `<body>`; no Convex provider.
- `.env.example`: Clerk vars only.
- `proxy.ts`: `clerkMiddleware()`, protects nothing. Unchanged by this prompt.
- `next.config.ts`: `cacheComponents: true`. The Convex provider is a client component that reads no request data, so no new `<Suspense>` is needed.
- `convex@1.51.1` installed; `pnpm convex` runs `convex dev`.

## Decisions and assumptions

1. **Use Clerk's native Convex integration, not a hand-made JWT template.** Clerk's current recommended path: activating it in the Clerk Dashboard adds `aud: "convex"` to the normal session token. `ConvexProviderWithClerk` detects this automatically. **You do this step** (the Clerk MCP needs re-auth, and it's a dashboard setting change).
2. **Organization id comes from the session token's `o` claim.** Clerk session tokens (v2) carry the active organization as `o: { id, rol, slg }`. Convex exposes it as `identity.o`. The org helper that reads it is built in the next prompt, with a test that a second organization sees nothing. This needs Organizations enabled on the Clerk app; I'll check that you have, and not change it myself.
3. **Issuer from a Convex env var.** `convex/auth.config.ts` reads `process.env.CLERK_JWT_ISSUER_DOMAIN` with `applicationID: "convex"`. I set it on the dev deployment with `npx convex env set CLERK_JWT_ISSUER_DOMAIN https://distinct-leopard-6062.clerk.accounts.dev`. The production deployment gets its own value later.
4. **Client provider in its own file.** `components/convex-client-provider.tsx` (`"use client"`) creates one `ConvexReactClient` from `NEXT_PUBLIC_CONVEX_URL` at module level and renders `<ConvexProviderWithClerk client={convex} useAuth={useAuth}>` (`useAuth` from `@clerk/nextjs`). Fails loudly if the URL env var is missing.
5. **Layout.** Wrap `{children}` inside `ClerkProvider` with `ConvexClientProvider` (Convex must sit inside Clerk so it can read the token).
6. **`.env.example`.** Add `CONVEX_DEPLOYMENT=`, `NEXT_PUBLIC_CONVEX_URL=`, `NEXT_PUBLIC_CONVEX_SITE_URL=`, and a comment that `CLERK_JWT_ISSUER_DOMAIN` lives in Convex env, not here.
7. **Commit the setup leftovers** from the previous step (convex package, `pnpm-workspace.yaml` esbuild allow, `convex/`, AI files, skills) together with this work, on a new branch `convex-setup` off the current branch, only when you ask me to commit.

## Files expected to touch

- `convex/auth.config.ts` (new)
- `components/convex-client-provider.tsx` (new)
- `app/layout.tsx`
- `.env.example`
- Convex deployment env: `CLERK_JWT_ISSUER_DOMAIN` (not a file)
- `convex/_generated/*` (regenerated by `convex dev`)

## Security considerations

- Only `NEXT_PUBLIC_CONVEX_URL` reaches the browser; it is not a secret (functions still check auth).
- The issuer lives in Convex env, so Convex only accepts tokens signed by our Clerk instance with audience `convex`.
- No Clerk secret key and no embedding key go anywhere near the browser or Convex client code.
- No `orgId` is ever passed as an argument; it will be read from `identity.o` server-side (next prompt).
- I don't read or print `CLERK_SECRET_KEY`.

## Acceptance criteria

- `npx convex dev --once` pushes with no schema, type or auth-config errors.
- `npx convex env list` shows `CLERK_JWT_ISSUER_DOMAIN` on `strong-bison-676`.
- The app renders with `ConvexClientProvider` inside `ClerkProvider`; the landing page looks the same.
- After you activate the Clerk Convex integration and sign in, the browser's Convex websocket authenticates (no "No auth provider found matching the given token" error in the console or in `npx convex logs`).
- Type check, lint and production build pass.

## Checks to run

- `npx convex dev --once`
- `npx convex env list` (names only)
- `pnpm exec tsc --noEmit`
- `pnpm lint`
- `pnpm build`
- Vitest / convex-test: not installed yet (no functions to test); reported as skipped. convex-reviewer on the diff.

## Manual test steps

1. Re-authenticate the Clerk MCP with `/mcp` if you want me to check Clerk settings myself (optional).
2. Clerk Dashboard → your app (development) → **Integrations → Convex** (or https://dashboard.clerk.com/apps/setup/convex) → **Activate Convex integration**. It shows the Frontend API URL; confirm it is `https://distinct-leopard-6062.clerk.accounts.dev`.
3. Clerk Dashboard → **Organizations** → make sure Organizations are enabled.
4. `pnpm convex` in one terminal, `pnpm dev` in another.
5. Open http://localhost:3000, sign in. Open DevTools console: no Convex auth errors. In the `pnpm convex` terminal / `npx convex logs`: no auth errors.
