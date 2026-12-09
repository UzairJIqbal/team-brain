import { MemoryCard } from "@/components/tb/memory-card"
import { Badge } from "@/components/ui/badge"

/** Live preview of the team being created, beside the onboarding form. */
function TeamPreview({ name, people }: { name: string; people: number }) {
  return (
    <aside aria-label="Team preview" className="min-w-0">
      <p className="mb-3 type-small text-ink-3">Preview</p>
      <div className="overflow-hidden rounded-modal border bg-surface p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 className="min-w-0 truncate type-h2">{name || "Your team"}</h2>
          <Badge variant="ok" className="mt-1">
            NEW TEAM
          </Badge>
        </div>
        <p className="mt-1 type-small text-ink-2">
          0 cards · 0 agents · {people} {people === 1 ? "person" : "people"}
        </p>
        <div className="my-4.5 h-px bg-line" />
        <div className="grid h-27.5 place-items-center rounded-panel border-[1.5px] border-dashed border-line-2 px-4 text-center font-serif text-lg text-ink-3 italic">
          Your first card will land here
        </div>
        <div aria-hidden>
          <MemoryCard
            type="convention"
            title="What your agents will write"
            body="Decisions, failed approaches, conventions, gotchas."
            agent={{ label: "your agent" }}
            repo="your repo"
            when="soon"
            className="mt-8.5 -rotate-[1.5deg] opacity-55 motion-reduce:rotate-0"
          />
        </div>
      </div>
    </aside>
  )
}

export { TeamPreview }
