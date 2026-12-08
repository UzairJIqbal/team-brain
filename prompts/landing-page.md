# Implementation prompt: public landing page

## Goal

Replace the placeholder `app/page.tsx` with the public landing page so it matches `design/screens/01-landing.png` exactly on desktop and adapts sensibly on mobile.

Sections, top to bottom:

1. **Top nav:** logo + "Team Brain", links (How it works, Eval, Docs, GitHub), "Sign in", amber "Create a team brain" button.
2. **Hero, left:** mono amber eyebrow, two-line serif headline (second line amber italic), lead paragraph, two buttons ("Create a team brain, free" primary, "See the eval" secondary), the install command block.
3. **Hero, right, the two-agent story:** Codex terminal writes a card → tilted `FAILED APPROACH` index card → Claude Code terminal recalls it, joined by the serif italic notes "writes a card ↘" and "another agent reads it ↘".
4. **Eval proof:** "Does it actually help? We measured." with the dashed "Sample data: replace with your real run" label, then 3 stat cells (18→6, 45%→15%, p = 0.003).
5. **How it works:** three columns "i. Connect", "ii. Agents write cards", "iii. Every agent reads first".

Out of scope: Clerk sign-in/sign-up, the eval page, docs pages, any Convex data. This is a static page, so it uses no Convex concepts (no query, mutation, action, index or internal function).

## Skills read

- `AGENTS.md` §3 (UI rules) and `design/design-system.md`.
- `shadcn`: reuse `Button` from `components/ui/button.tsx` (base-ui; links render through the `render` prop).
- `node_modules/next/dist/docs/` for `Link`, `metadata` and server components (the page stays a server component; no `"use client"` needed).

## Code and design inspected

- `design/screens/01-landing.png` and `design/html/01-landing.html` (exact values):
  - page: `max-width:1240px; padding:0 40px`; background is the room plus a radial amber glow `900px 500px at 75% 0%`, amber at 8%, fading by 60%.
  - nav: height 72px, gap 28px, brand in serif 24px, links ink-2 weight 500.
  - hero: grid `1.05fr 1fr`, gap 56px, centred, padding `64px 0 56px`.
  - eyebrow: Martian 11px, `.08em` tracking, uppercase, lamp-ink.
  - headline: Instrument Serif 76/76, `-0.02em`, margin `18px 0 22px`; second line `<em>` in lamp-ink.
  - lead: 18/28, ink-2, max-width 520px.
  - buttons: 42px tall, 18px padding, 15px text, gap 12px, 30px above.
  - install block: `.code` (sunken, line border, panel radius, Martian 12px), `width: fit-content`, 28px above. No copy button in the design.
  - story: 430px tall, absolutely positioned. Terminals 330px wide, sunken, line border, radius 10, padding `12px 14px`, Martian 11/19; header row in sans 12px ink-3 with the agent mark. Card at `left:150 top:150 width:360 rotate(-2deg)`. Second terminal `right:0 top:300`. Notes at `left:6 top:205` and `right:350 top:330`, serif italic 18px ink-3.
  - proof: 3 columns, top and bottom line borders, cell padding `28px 28px 26px`, right border between cells; numbers serif 56/56; struck old value ink-3 36px, 2px strike; caption ink-2, 10px above.
  - how: 3 columns, gap 28px, padding `48px 0`; heading serif italic 22px lamp-ink; body ink-2, 8px above.
- `app/page.tsx` (placeholder), `app/layout.tsx` (fonts already loaded via `next/font/google`), `app/globals.css` (tokens: `room`, `sunken`, `line`, `line-2`, `ink-*`, `lamp*`, `failed`, `convention`, `code-*`, `type-h2`, `paper-ruled`).
- `components/tb/`: `Logo`, `MemoryCard` (renders the tab, title, red rule, ruled body, chips, time), `AgentMark` (single initial "C" for both Claude Code and Codex), `CodeBlock` (has a Copy button).
- `components/ui/button.tsx`: `default` (amber) and `secondary` (raised, line-2 border) variants match `.btn.primary` / `.btn`.

## Decisions and assumptions

1. **Files.** `app/page.tsx` composes the page from small server components in `components/landing/` (`site-nav.tsx`, `agent-story.tsx`, `eval-proof.tsx`, `how-it-works.tsx`). Copy and sample numbers live next to the component that shows them.
2. **Reuse, no new tokens.**
   - Index card = `MemoryCard` (`type="failed_approach"`, `agent={{label:"Codex · CI"}}`, `repo="acme/web"`, `when="10:41"`), placed with `rotate-[-2deg]` (`motion-reduce` does not apply; it's static, not motion).
   - Terminal colours map to tokens: text `code-foreground` (design's `#C8D1DE` is not a token; `#DCE3EE` is the closest), red `failed`, green `convention`, yellow `code-keyword`.
   - Glow uses `color-mix(in srgb, var(--lamp) 8%, transparent)` so no hex is hardcoded.
   - Headline 76px is inside the design system's "display 60–76" range; it's set with an arbitrary size on the page because `type-display` tops out at 60px.
3. **Agent marks "CX" / "CC".** Only the landing uses two-letter marks. Add an optional `initials` prop to `AgentMark` (default unchanged), so other screens keep "C".
4. **Install block** is a plain styled `<pre>`, not `CodeBlock`, because the design has no Copy button. It scrolls horizontally on narrow screens instead of overflowing the page.
5. **Links.** Kept in one constant at the top of `site-nav.tsx`:
   - How it works → `#how-it-works`, Eval → `#eval` (anchors on this page).
   - Docs → `#how-it-works` for now (no docs page exists yet).
   - GitHub → `https://github.com/UzairJIqbal/team-brain` (from `git remote`).
   - Sign in → `/sign-in`, Create a team brain → `/sign-up`. These 404 until Clerk is wired; that is expected.
   - "See the eval" → `#eval`.
6. **Sample data stays labelled.** The dashed label is kept verbatim, as `design-system.md` requires.
7. **Mobile (< `lg`, 1024px):**
   - nav: hide the four text links below `md`; keep logo, Sign in, primary button. Below `sm` the primary button uses the `sm` size and the brand drops to 20px, so Sign in still fits beside it down to 340px.
   - hero: single column; headline scales to ~48px (`clamp`); story becomes a normal vertical stack (terminal, note, card, note, terminal) with no absolute positioning, card still slightly tilted, full width up to 360px.
   - proof and how: one column; proof cells get bottom borders instead of right borders.
   - 16px side gutter on phones, no horizontal page scroll.
8. **Semantics.** `<header>`/`<nav>`, one `<h1>` (the headline), `<h2>` for the proof heading, `<h3>` for the three steps. Struck values use `<s>` with an `sr-only` "down from" phrasing so screen readers read "6, down from 18". Story notes and arrows are `aria-hidden`; terminals are `<figure>` with a figcaption-like header.
9. **Metadata.** `title: "Team Brain: shared memory for coding agents"`, description from the lead.

## Files expected to touch

- `app/page.tsx` (rewrite)
- `components/landing/site-nav.tsx`, `agent-story.tsx`, `eval-proof.tsx`, `how-it-works.tsx` (new)
- `components/tb/agent.tsx` (optional `initials` prop)

## Requirements

- Desktop at 1240px container matches the PNG: positions, sizes, colours, type.
- Only tokens from `globals.css`; no hex, no new radii or shadows.
- Exactly one amber primary per view region (nav button and hero CTA, as in the design).
- Focus ring (global amber outline) visible on every link and button.
- No client JS on the page.

## Security considerations

Static public page. No secrets, no data access, no user input. External link to GitHub uses `rel="noreferrer"`. `/` must remain public once Clerk's `proxy.ts` is added later.

## Acceptance criteria

- `/` renders the landing as in `01-landing.png` at ~1440px wide.
- At 390px wide, everything stacks, nothing overflows horizontally, story reads top to bottom.
- `/design-system` still renders and its agent marks are unchanged.
- Type check, lint and build pass.

## Checks to run

- `pnpm exec tsc --noEmit`
- `pnpm lint`
- `pnpm build`
- Vitest is not installed yet and this change has no logic to test; noted, not skipped silently.
- Visual check in the browser at 1440px and 390px, compared with the PNG.

## Manual test steps

1. `pnpm dev`, open `http://localhost:3000/`.
2. At a wide window, compare side by side with `design/screens/01-landing.png`.
3. Tab through the page: amber focus ring on every link and button.
4. Click "How it works" and "See the eval": page scrolls to the sections.
5. Narrow the window to phone width (DevTools, iPhone 14): single column, no sideways scroll, install command scrolls inside its box.
6. Open `/design-system` and confirm agent marks still show a single "C".
