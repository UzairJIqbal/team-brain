# Team Brain design system (v2 "card catalog", Dec 2026)

The PNGs in `screens/` are the visual source of truth, the same way Vertex's `design/` folder works. Reproduce them exactly on desktop and adapt them sensibly on mobile. `html/` holds the HTML/CSS the images were rendered from, so exact values can be read from `html/tb.css`.

v2 replaces v1 (light graphite + teal + sidebar), which looked too much like VerifAI and Dispatch.

## Direction

A night library. The room is dark navy, an amber lamp is the only action colour, and **every memory is a paper index card**: cream paper, ruled lines, a red rule under the title, a coloured tab on top for the memory type, and provenance chips at the bottom. Headings are a serif; UI text is a clean sans; ids, keys, commits and tool names are mono.

Why it is different from VerifAI / Dispatch:
- dark navy + warm amber instead of light gray + one cool accent
- serif display headings (Instrument Serif) instead of sans everywhere
- top navigation with an amber underline instead of a left sidebar
- memories as a 2-column grid of physical index cards instead of table rows

It also avoids the common "AI template" looks (cream + terracotta, acid green on black, blue/purple primary, default shadcn Neutral).

## Tokens

| Token | Value | Use |
|---|---|---|
| bg (room) | `#0D1524` | app background |
| surface | `#131D30` | panels, detail panel, modals |
| raised | `#182439` | buttons, inputs, table headers |
| sunken | `#0A111D` | code blocks, bar tracks |
| ink / ink2 / ink3 | `#EDF1F7` / `#B4BECD` / `#8693A7` | text; ink3 is the lightest allowed text |
| line / line2 | `#22304A` / `#33455F` | borders |
| accent (lamp) | `#F4B740`, ink `#F7C764`, tint `rgba(244,183,64,.14)` | primary button, active tab, live dot, focus ring, new cards |
| paper / paper-ink | `#F4F1EA` / `#1B2233` | index card body and text |
| rule / redline | `#C9D6EA` / `#E0675A` | card ruled lines / red rule under title |
| decision | `#8EC1FF` | memory type |
| failed approach | `#FF8B7B` | memory type, danger |
| convention | `#74D9AE` | memory type |
| gotcha | `#C3A8FF` | memory type |

Primary button: amber background, dark text `#1A1406`. Secondary accent button: amber outline. Only one amber primary action per screen.

**Type:** Instrument Serif (display 60–76, H1 42/46, H2 28/32, italic 20 for day labels like "Today"), Instrument Sans (UI, body 14/20, small 13/18, H3 15/22 600), Martian Mono (ids, keys, commits, badges, 10–12px). Load with `next/font/google` in `app/layout.tsx` only, never in proxy.ts.

**Shape:** radius 6 controls, 10 panels, 14 modals. Index card radius `3px 10px 10px 10px` (square corner under the tab). Panels have a 1px line; cards and modals get shadows.

**Motion:** new cards drop in with a short amber "New" pill, and a "↑ N new cards" button appears instead of jumping the grid. No other motion. Respect reduced motion.

**Clerk pages:** theme Clerk's components with the `appearance` prop (variables: colorBackground surface, colorPrimary accent, colorText ink, fontFamily Instrument Sans) so sign-in and onboarding match the screens. Do not ship the default Clerk look.

**Focus:** 2px amber outline with 2px offset on every interactive element.

## Index card component (signature)

`<MemoryCard type title body agent repo commit when selected? isNew? superseded?>`
- Tab: type name in Martian 9.5px caps on the type colour, sitting on top-left.
- Title: Instrument Serif 21px, one line, ellipsis. Time top-right in mono.
- Red rule under the title row, ruled lines (24px) behind the body.
- Meta chips: agent + machine, repo, commit or session.
- Selected = amber outline with 4px offset. Superseded = greyed, rotated slightly, shown under "Replaced this card" in the detail panel.

## Mapping to shadcn/ui

In `globals.css` (dark theme as default): `--background` bg, `--card` surface, `--popover` surface, `--secondary` raised, `--foreground` ink, `--muted-foreground` ink3, `--border` line, `--input` line2, `--primary` accent, `--primary-foreground` #1A1406, `--ring` accent, `--destructive` failed, `--radius: 0.625rem`. Add custom variables for paper, rule, redline and the four types; use them in `MemoryCard` and `MemoryTypeBadge`. Do not use the default Neutral theme.

## Screens

| File | Screen | Key parts |
|---|---|---|
| 00-design-system.png | Design system sheet | colours, type scale, index card in 4 types, controls, rules |
| 01-landing.png | Public landing page | serif headline, two-agent story (Codex writes a card, Claude Code recalls it), install command, eval proof, 3 steps |
| 02-memories-empty.png | Memories, first run | setup checklist, "listening" state, sample cards option |
| 03-memories.png | Memories catalog + detail panel | type filter pills with counts, day labels, index-card grid, New pills; panel with provenance, replaced card (supersede), recalled-by list |
| 04-recall-playground.png | Recall playground | query, ranked results with score and vector/text tags, exact JSON the agent gets, token cost |
| 05-agents-and-keys.png | Agents and keys | one key per agent, prefix only, last used, revoked state |
| 06-new-key-dialog.png | New key dialog | show once, copy, warning, "where did you save it", connect next |
| 07-connect-agent.png | Connect an agent | 3 steps, client tabs, AGENTS.md snippet, waiting and connected states |
| 08-eval-results.png | Eval results | 18 → 6 headline, bars, fixed vs hurt, McNemar details, per-task table |
| 09-sign-in.png | Sign in / sign up | Clerk `<SignIn>` themed with `appearance` (dark navy, amber button, Instrument fonts); right side shows recent cards |
| 10-onboarding.png | Onboarding step 1 | 3-step header (team, key, connect), team name + URL, optional invites, live preview; uses Clerk `<CreateOrganization>` or a custom form calling Clerk |

Numbers on the eval and landing screens are **sample data** and are labelled as such. Replace them with the real eval run before publishing anything.

## Copy rules

- Name things by what users understand: "Agents and keys", "cards", not "Credentials" or "vectors".
- Buttons say what happens: "I saved the key", "Revoke key", "Load 12 samples".
- Empty and error states give the next step, never an apology.
- Cursor was renamed Grok Build on 30 Nov 2026; connect tabs show "Grok Build (was Cursor)". Check again before launch.

## Research behind this

Notes with sources: `ai-native-os/research_notes/Team Brain design market research/` (visual-trends.md, competitor-screens.md, flow-patterns.md).

Skills found with /find-skills: `anthropics/skills@frontend-design`, `leonxlnx/taste-skill`, `nextlevelbuilder/ui-ux-pro-max-skill`, `shadcn-ui/ui@shadcn`. Add `frontend-design` and `shadcn` to the project's skills when building the UI.
