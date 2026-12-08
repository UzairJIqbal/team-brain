# Implementation prompt: design system v2 ("card catalog")

## Goal

`design/` was replaced with v2: a dark navy room, one amber "lamp" accent, serif headings, and every memory shown as a paper index card. Rebuild the design system to match it:

- re-theme the tokens;
- swap the fonts;
- re-theme the shadcn and Team Brain components;
- replace the memory row with the `MemoryCard`;
- rebuild `/design-system` so the top of the page matches `design/screens/00-design-system.png` exactly.

The "Product components" specimens below it get restyled to v2, following screens 03, 05, 06 and 07.

Out of scope:
- the product screens themselves (top nav shell, memories grid, keys page and so on);
- anything that needs Convex or Clerk.

## Skills read

- `shadcn` (styling, composition, base vs radix). Custom triggers use `render`, overlays need a Title, callouts use `Alert`.
- No Convex concepts are used. This is UI only.

## Code and design inspected

- `design/design-system.md` (v2):
  - tokens and type;
  - shape: radius 6/10/14, card radius `3px 10px 10px 10px`;
  - motion: only the "New" pill;
  - focus: 2px amber outline, 2px offset;
  - the `MemoryCard` spec;
  - the shadcn mapping, with dark as the default theme.
- `design/html/tb.css`. The file holds v1 rules plus v2 overrides near the end; the v2 overrides win.
- `design/html/00-design-system.html` and `00-design-system.png`: header eyebrow plus a serif 60px title, then Colour (6 + 4 swatches and a note), Type, Index card (4 types), Controls, Rules.
- `design/screens/03-memories.png`:
  - day labels in serif italic;
  - cards with the amber "New" pill and the amber selected outline;
  - a detail panel with a tilted, greyed "Replaced this card" card.
- Current code:
  - `app/globals.css`: v1 light tokens, teal;
  - `app/layout.tsx`: IBM Plex via `next/font/google`;
  - `components/tb/*`: `MemoryRow`, `MemoryRail`, `ListGroupHeader`, `Chip`, `AgentChip`, `CodeBlock`, `LiveIndicator`, `Logo`, `MemoryTypeBadge`;
  - `components/ui/*`: button, badge, input, toggle-group, tabs, table, dialog, sheet, alert, skeleton;
  - `app/design-system/*`.

## Decisions and assumptions

1. **Dark is the only theme.** v2 tokens go straight into `:root`. There is no light variant, so `dark:` classes aren't needed.
   - `AGENTS.md` §3 changes:
     - "Light theme only" becomes "Dark theme only".
     - Teal becomes lamp/amber.
     - Memories become index cards.
2. **Token names.** The design calls the accent "Lamp (accent)". shadcn's `accent` stays the hover wash, so the amber gets its own tokens:
   - `lamp` `#F4B740`, `lamp-ink` `#F7C764`, `lamp-tint` (amber at 14%);
   - `primary` and `ring` both point at `lamp`, and `primary-foreground` is `#1A1406`.

   The teal tokens are removed and every use moves to `lamp`.

   New tokens:
   - `room` (= `background`), `sunken`, `line-2`;
   - `paper`, `paper-ink`, `paper-ink-2`, `paper-muted`, `rule`, `redline`;
   - four type colours, each with a `-tint`;
   - `on-type` `#10161F`, the text on card tabs;
   - `danger-ink` `#2A0D08`;
   - agent colours: `#D9774B`, `#E9EDF3` (with dark text), `#5B6F94`.

   Every value comes from `tb.css`.
3. **Fonts.** Instrument Serif (400 and italic), Instrument Sans (400 to 700) and Martian Mono (400 and 500) come from `next/font/google` in `app/layout.tsx` only, as the spec says. They replace IBM Plex.
   - Utilities: `font-serif`, `font-sans`, `font-mono`.
   - Type utilities are redefined for v2:
     - `type-display` (Instrument Serif 60/62);
     - `type-h1` (42/46 serif);
     - `type-h2` (28/32 serif);
     - `type-day` (italic serif 20, ink 3);
     - `type-h3` (15/22, 600);
     - `type-small`, `type-xs`.
4. **`MemoryCard` replaces `MemoryRow`** (rule: "Memories are always shown as index cards, never as table rows").
   - Props: `type`, `title`, `body`, `agent` (`{ kind, label, machine? }`), `repo?`, `commit?`, `session?`, `when`, `isNew?`, `selected?`, `supersededBy?`.
   - The card is built as in `tb.css`:
     - a tab in Martian 9.5px caps;
     - a serif 21px title that ends in an ellipsis;
     - the time top-right;
     - a red rule at 45px;
     - 24px ruled lines behind the body;
     - mono meta chips;
     - the card shadow.
   - `isNew` shows the amber "New" pill top-right. It's static: the design's only "motion" is the pill appearing. The v1 teal wash and its keyframes are deleted.
   - `selected` gives an amber outline with a 4px offset.
   - A `SupersededCard` variant is greyed, tilted about 1.5° and labelled `DECISION · SUPERSEDED`, as in the 03 detail panel. Under reduced motion it isn't tilted. That isn't strictly motion, but it's harmless either way.
   - `MemoryRow`, `MemoryRail` and the row specimen are deleted. `ListGroupHeader` becomes `DayLabel` (serif italic).
5. **Contrast.** Every v2 text pair passes 4.5:1 except one: the card time `#6B7487` on paper reaches **4.16:1**. I'll ask you below whether to keep it or darken it to `#626B7E` (4.6:1).
6. **Component re-theme, values from `tb.css` v2:**

   | Component | Change |
   |---|---|
   | Button | default amber primary with dark text; `outline` (secondary) on raised with `line-2`; `accent` amber outline with `lamp-ink` text (renames v1 `teal`); `ghost` in ink 2; `destructive` failed colour with `danger-ink` text. Height 32, sm 28 |
   | Badge | type badges in Martian 10.5px caps with a square dot on the type tint, radius 4; `neutral` on sunken; `ok` amber |
   | Input | 34px high, on surface with a `line-2` border; focus gives an amber outline and border |
   | Chip | 24px, surface background, `line` border, radius 5 |
   | Kbd | new: Martian 11px, raised background, `line-2` border with a 2px bottom border |
   | LiveIndicator | amber dot with an amber-tint halo, `lamp-ink` text |
   | CodeBlock | sunken background with a `line` border; keyword `#F7C764` and string `#9FD8FF` become tokens `code-keyword` and `code-string`; Copy on raised |
   | Logo | amber square with dark bars |
   | Tabs | underline in amber on the active tab, ink 3 when inactive |
   | Dialog and sheet | surface background, overlay `rgba(5,9,16,.62)`, radius 14, v2 shadow-pop |
   | Table | header on raised, `line` borders |
   | Alert (warning) | amber tint with `lamp-ink` text (v1 used the gotcha colours) |
   | Skeleton | static `bg-secondary` |

7. **`/design-system` layout** follows the HTML:
   - padding 48/56;
   - sections in a 220px label column with a 26px serif heading;
   - 1px top line.

   "Product components" stays below Rules, restyled:
   1. card states: a "Today" day label, then a 2-column grid with a new card, a selected card, a plain card and the superseded card;
   2. the keys table;
   3. the connect tabs with code;
   4. the new-key dialog;
   5. a detail sheet (the 03 panel content, including "Replaced this card");
   6. skeleton cards.

## Files expected to touch

- `app/globals.css`: all tokens, type utilities, focus colour; delete the teal tokens and the `memory-new` keyframes.
- `app/layout.tsx`: the fonts.
- `components/ui/`: `button`, `badge`, `input`, `toggle-group`, `tabs`, `table`, `dialog`, `sheet`, `alert`, `skeleton`.
- `components/tb/`:
  - new: `memory-card.tsx`, `day-label.tsx`, `kbd.tsx`;
  - updated: `chip`, `agent` (new colours, `machine`), `code-block`, `live-indicator`, `logo`, `memory-type`, `memory-type-badge`;
  - deleted: `memory-row`, `memory-rail`, `list-group-header`.
- `app/design-system/`: `page.tsx` and the demos. `memory-row-states.tsx` becomes `memory-card-states.tsx`.
- `app/page.tsx`: placeholder restyled.
- `AGENTS.md` §3: dark only, lamp instead of teal, index cards.

## Security considerations

None. This is static UI with fake sample data, and there are no keys or network calls.

## Acceptance criteria

1. The top of `/design-system` matches `00-design-system.png` at 1440 wide: the eyebrow, the serif title, ten swatches with their hex labels, the type scale, the four index cards, the controls row and the rules.
2. The cards match 03: the tab, ruled lines, red rule, chips, New pill, selected outline and superseded card.
3. The dialog, table and tabs match 06, 05 and 07 in v2 colours.
4. At 375 wide: no horizontal page overflow, the cards stack in one column, the sheet is full width and the dialog fits.
5. 2px amber focus outline on every interactive element. Esc closes the overlays and focus returns to the trigger.
6. No animation anywhere. No hex values in components; everything goes through tokens.
7. All text is at least 4.5:1, except anything you approve keeping.

## Checks to run

- `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm build`.
- Playwright against the running dev server, at 1440 and 375:
  - full-page screenshots compared with 00, plus 03, 05, 06 and 07;
  - console errors;
  - an overflow check;
  - focus outlines, with a Tab loop inside the overlays;
  - Esc returns focus to the trigger;
  - computed font families are Instrument Sans, Instrument Serif and Martian Mono.
- Grep `components/` and `app/design-system/*.tsx` (except the swatch labels) for hex values and `teal`.
- Vitest and Convex don't exist yet, so those checks don't apply.

## Manual test steps

1. Open http://localhost:3000/design-system and compare it with `design/screens/00-design-system.png`.
2. Scroll to "Product components". The cards should look like screen 03, with the New pill, the amber selected outline and the tilted superseded card.
3. Click "Create a key". Tab through the dialog, press Esc, and check that focus returns to the button.
4. Open the detail sheet, then close it with ✕.
5. Narrow the window to phone width. The cards stack, nothing scrolls sideways, and the sheet fills the screen.
