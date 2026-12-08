// The four memory types, keyed by the values stored in convex/schema.ts.
export const MEMORY_TYPES = [
  "decision",
  "failed_approach",
  "convention",
  "gotcha",
] as const

export type MemoryType = (typeof MEMORY_TYPES)[number]

export const memoryTypeMeta: Record<
  MemoryType,
  { label: string; plural: string; description: string; tab: string }
> = {
  decision: {
    label: "Decision",
    plural: "Decisions",
    description: "A choice the team made and why.",
    tab: "bg-decision",
  },
  failed_approach: {
    label: "Failed approach",
    plural: "Failed approaches",
    description: "Something tried that did not work.",
    tab: "bg-failed",
  },
  convention: {
    label: "Convention",
    plural: "Conventions",
    description: "A rule the codebase follows.",
    tab: "bg-convention",
  },
  gotcha: {
    label: "Gotcha",
    plural: "Gotchas",
    description: "A surprise that will bite again.",
    tab: "bg-gotcha",
  },
}
