# Implementation prompt: "Mark as replaced" on the memory detail panel

## Goal

Screen 03's detail panel is missing one of the three options in the spec: **Mark as replaced** (a person sets `supersededBy`, the card goes grey). Edit, Delete, "Replaced this card" and the link to the older card already work and are tested. This closes the gap and nothing else.

## Review result (what already matches the spec and AGENTS.md)

- Filters (type with counts, repo, agent), search, day groups, "↑ N new cards", detail panel, Edit with re-embedding, people-only Delete: all built, org-scoped through `requireOrg`, covered by tests. `tsc`, `eslint` and `vitest` (55 tests) pass on `agents-and-keys`.
- Only gap: **Mark as replaced** has no mutation and no UI. Today only an agent can supersede (MCP), which contradicts the spec's people-facing option.

## Convex concepts

- **Mutation:** a function that writes in one all-or-nothing transaction. The new `markReplaced` is one.
- **Index:** a sorted lookup. The existing `by_supersededBy` already finds the cards a card replaced.

## Decisions and assumptions

1. `memories.markReplaced({ id, replacedById })`, a public mutation. Org from `requireOrg`, never from args.
2. Both cards must belong to the caller's org (else "Memory not found", same as `update`/`remove`). `id !== replacedById`. The old card must be active (not already superseded) and the replacement must be active too, so no cycles are possible.
3. It patches `supersededBy` through the existing `patchCounted`, so the counts aggregate stays right. No embedding change. Superseded cards stop appearing in `recall` already.
4. UI: a quiet "Mark as replaced" button next to Edit (only on active cards). It opens an inline picker in the panel: a search box over `memories.list` (existing query, `search` arg, first 8 results, excluding the card itself), each result a radio row (type badge + title). A "Mark as replaced" amber button confirms; Cancel closes. After success the old card leaves the grid (existing design: superseded cards show only under their replacement) and the panel jumps to the replacement card, where it appears under "Replaced this card".
5. No "undo". Reversing is deleting the replacement (existing behaviour reactivates the old card). Stated, not built.
6. Provenance stays untouched. Tokens and existing components only.

## Files expected to touch

- `convex/memories.ts`: `markReplaced`.
- `components/memories/memory-detail.tsx`: button and picker.
- `components/memories/memories-view.tsx`: pass an `onReplaced(newId)` that navigates to the replacement (same pattern as `onDeleted`).
- `convex/teambrain.test.ts`: tests below.

## Security

- Org check on both ids, derived from the token. A foreign id is indistinguishable from a missing one.
- People only: the mutation uses the Clerk session; there's no agent-key path.

## Acceptance criteria

- Marking card A as replaced by B: A leaves the grid, counts drop by one for A's type, B's panel lists A under "Replaced this card", `recall` no longer returns A.
- Already-superseded A, self-replacement, a superseded B, or another org's card on either side is rejected with a clear message.

## Tests (convex-test)

- Happy path (counts, `list`, `detail.replaced`, recall excludes A).
- Rejections: self, A already superseded, B superseded, org B using org A's ids (both positions).

## Checks

`pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm vitest run`, `npx convex dev --once`, `pnpm build`, convex-reviewer on the diff.

## Manual test steps

1. `pnpm convex` and `pnpm dev`, open `/memories`, click a card.
2. Click "Mark as replaced", search for another card, pick it, confirm.
3. The panel jumps to the replacement; "Replaced this card" shows the old card greyed and tilted. The old card is gone from the grid and the pill count dropped.
4. Click the old card: "Superseded… Replaced by <title>" links back.
