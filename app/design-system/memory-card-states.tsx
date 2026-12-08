import { DayLabel } from "@/components/tb/day-label"
import { MemoryCard, SupersededCard } from "@/components/tb/memory-card"

/** The card states the memories screen (03) uses: new, selected, plain, superseded. */
function MemoryCardStates() {
  return (
    <div className="flex max-w-[900px] flex-col gap-3">
      <DayLabel>Today</DayLabel>
      <div className="grid gap-x-5 gap-y-6 md:grid-cols-2">
        <MemoryCard
          type="failed_approach"
          title="Vector search inside a Convex query"
          body="ctx.vectorSearch exists only in actions. Moved recall to an action."
          agent={{ label: "Codex", machine: "CI runner" }}
          repo="acme/web"
          commit="4be19a0"
          when="1m ago"
          isNew
        />
        <MemoryCard
          type="decision"
          title="Zod at the route, validators inside"
          body="Agents get readable errors from Zod. Convex validators still guard every write."
          agent={{ label: "Grok Build", machine: "Sara's laptop" }}
          repo="acme/api"
          session="7f2c"
          when="18m ago"
          selected
        />
        <MemoryCard
          type="convention"
          title="Memory types are fixed"
          body="decision, failed_approach, convention, gotcha. Nothing else is accepted."
          agent={{ label: "Claude Code", machine: "Uzair's Mac" }}
          repo="acme/web"
          when="2h ago"
        />
        <SupersededCard
          type="decision"
          title="Validate input only in the route"
          byline="Dec 5, by Claude Code"
          href="#memory-card-states"
        />
      </div>
    </div>
  )
}

export { MemoryCardStates }
