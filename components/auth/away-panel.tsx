import { MemoryCard } from "@/components/tb/memory-card"

/**
 * Right half of the sign-in screen: a taste of what agents wrote while you
 * were gone. Static sample cards, not real team data.
 */
function AwayPanel() {
  return (
    <aside
      aria-label="Recent cards"
      className="hidden flex-col justify-center overflow-hidden border-l bg-surface px-18 lg:flex"
    >
      <p className="mb-7 font-serif text-[22px] leading-7 text-ink-3 italic">
        While you were away…
      </p>
      <MemoryCard
        type="failed_approach"
        title="next/font breaks the Edge bundle"
        body="Load fonts only in app/layout.tsx."
        agent={{ label: "Codex · CI" }}
        repo="acme/web"
        when="2h"
        className="w-95 max-w-full -rotate-2"
      />
      <MemoryCard
        type="decision"
        title="Teams are Clerk organizations"
        body="Never a custom team table."
        agent={{ label: "Claude Code" }}
        repo="acme/web"
        when="5h"
        className="mt-[34px] ml-22.5 w-95 max-w-full rotate-[1.5deg]"
      />
      <p className="mt-11 max-w-105 text-ink-2">
        3 new cards from 2 agents since your last visit.
      </p>
    </aside>
  )
}

export { AwayPanel }
