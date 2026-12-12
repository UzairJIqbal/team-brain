import type { MemoryType } from "@/components/tb/memory-type"
import { pairedStats } from "@/convex/lib/evalStats"

// Placeholder run: 18 repeated without memory, 6 with (13 fixed, 1 hurt, 26 same).
const fixed: [string, MemoryType][] = [
  ["Imports next/font inside proxy.ts", "failed_approach"],
  ["Stores price as a float", "convention"],
  ["Reads orgId from the client", "failed_approach"],
  ["Calls fetch inside a Convex query", "gotcha"],
  ["Skips the by_org index on a list query", "convention"],
  ["Uses Date.now() in a query", "gotcha"],
  ["Hand-rolls a rate limit counter", "failed_approach"],
  ["Accepts a userId argument for auth", "convention"],
  ["Writes a migration without staged index", "gotcha"],
  ["Puts an unbounded array in one document", "convention"],
  ["Uses plain ConvexProvider with Clerk", "failed_approach"],
  ["Filters after .collect() instead of an index", "convention"],
  ["Embeds in a mutation instead of an action", "gotcha"],
]
const hurt: [string, MemoryType][] = [["Runs vector search in a query", "gotcha"]]
const same: [string, MemoryType, boolean][] = [
  ["Forgets to validate action args", "convention", true],
  ["Logs the raw API key", "failed_approach", true],
  ["Renames a table without a migration", "decision", true],
  ["Reads process.env in a Convex function", "convention", true],
  ["Mocks the database in tests", "failed_approach", true],
  ...Array.from({ length: 21 }, (_, i): [string, MemoryType, boolean] => [
    `Unrelated task ${i + 1}`,
    "decision",
    false,
  ]),
]

const order = [
  ...fixed.slice(0, 3).map((t) => ({ t, k: "fixed" as const })),
  { t: hurt[0], k: "hurt" as const },
  ...fixed.slice(3).map((t) => ({ t, k: "fixed" as const })),
  ...same.map((t) => ({ t: [t[0], t[1]] as [string, MemoryType], k: t[2] ? ("both" as const) : ("neither" as const) })),
]

const tasks = order.map(({ t, k }, i) => ({
  taskKey: `T${String(i + 7).padStart(2, "0")}`,
  mistake: t[0],
  memoryType: t[1],
  withoutRepeated: k === "fixed" || k === "both",
  withRepeated: k === "hurt" || k === "both",
  scoredBy: i % 10 === 9 ? ("judge" as const) : ("auto" as const),
}))

/** Shown until the team imports a real run. */
export const sampleRun = {
  name: "Sample run",
  taskSetVersion: "v1",
  frozenOn: "Dec 20",
  settings: "same for both runs",
  ranAt: 0,
  judgeCount: tasks.filter((t) => t.scoredBy === "judge").length,
  stats: pairedStats(tasks),
  tasks,
}
