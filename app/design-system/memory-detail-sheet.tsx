"use client"

import { AgentLabel } from "@/components/tb/agent"
import { SupersededCard } from "@/components/tb/memory-card"
import { MemoryTypeBadge } from "@/components/tb/memory-type-badge"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"

const details: [string, React.ReactNode][] = [
  ["Written by", <AgentLabel key="a" kind="grok_build" label="Grok Build on Sara's laptop" />],
  ["Repo", <span key="r" className="font-mono">acme/api</span>],
  [
    "Commit",
    <span key="c" className="font-mono">
      91c0d2e <span className="text-ink-3">feat: validate tool input</span>
    </span>,
  ],
  ["Session", <span key="s" className="font-mono">7f2c</span>],
  [
    "Files",
    <span key="f" className="flex flex-col font-mono">
      <span>app/api/mcp/route.ts</span>
      <span>convex/memories.ts</span>
    </span>,
  ],
]

const recalls = [
  { agent: "Codex", task: "add supersede tool", when: "18m ago" },
  { agent: "Claude Code", task: "list_decisions", when: "1h ago" },
]

/** The memory detail panel from screen 03, in its mobile role as a sheet. */
function MemoryDetailSheet() {
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" />}>Open detail sheet</SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <MemoryTypeBadge type="decision" />
          <Button variant="outline" size="sm" className="ml-auto">
            Edit
          </Button>
        </SheetHeader>
        <div className="flex flex-col gap-5 overflow-y-auto px-5 pt-4 pb-6">
          <div className="flex flex-col gap-2">
            <SheetTitle>Zod at the route, validators inside</SheetTitle>
            <SheetDescription className="text-ink-2">
              Agents get readable errors from Zod in the MCP route. Convex validators still check
              every function argument, so a bad call can never write bad data even if the route
              is bypassed.
            </SheetDescription>
          </div>
          <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-2.5 type-small">
            {details.map(([term, value]) => (
              <div key={term} className="contents">
                <dt className="text-ink-3">{term}</dt>
                <dd className="min-w-0 wrap-break-word">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-1">
            <h3 className="type-h3">Replaced this card</h3>
            <SupersededCard
              type="decision"
              title="Validate input only in the route"
              byline="Dec 5, by Claude Code"
            />
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="type-h2">Recalled 6 times</h3>
            <ul className="flex flex-col type-small">
              {recalls.map((recall) => (
                <li
                  key={recall.task}
                  className="flex items-baseline justify-between gap-3 border-b py-2 last:border-b-0"
                >
                  <span className="min-w-0 text-ink-2">
                    {recall.agent}, <span className="text-foreground">&ldquo;{recall.task}&rdquo;</span>
                  </span>
                  <span className="shrink-0 font-mono text-xs text-ink-3">{recall.when}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

export { MemoryDetailSheet }
