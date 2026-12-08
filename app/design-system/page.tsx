import type { Metadata } from "next"

import { AgentLabel, type AgentKind } from "@/components/tb/agent"
import { Kbd } from "@/components/tb/kbd"
import { LiveIndicator } from "@/components/tb/live-indicator"
import { MemoryCard } from "@/components/tb/memory-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import { ConnectTabs } from "./connect-tabs"
import { MemoryCardStates } from "./memory-card-states"
import { MemoryDetailSheet } from "./memory-detail-sheet"
import { NewKeyDialog } from "./new-key-dialog"
import { RemovableRepoChip } from "./removable-repo-chip"

export const metadata: Metadata = {
  title: "Design system · Team Brain",
}

const baseColors = [
  { name: "Room", hex: "--bg #0D1524", className: "bg-room" },
  { name: "Surface", hex: "#131D30", className: "bg-surface" },
  { name: "Raised", hex: "#182439", className: "bg-raised" },
  { name: "Ink", hex: "#EDF1F7", className: "bg-ink" },
  { name: "Lamp (accent)", hex: "#F4B740", className: "bg-lamp" },
  { name: "Card paper", hex: "#F4F1EA", className: "bg-paper" },
]

const typeColors = [
  { name: "Decision", hex: "#8EC1FF", className: "bg-decision" },
  { name: "Failed approach", hex: "#FF8B7B", className: "bg-failed" },
  { name: "Convention", hex: "#74D9AE", className: "bg-convention" },
  { name: "Gotcha", hex: "#C3A8FF", className: "bg-gotcha" },
]

const typeScale = [
  {
    spec: "Display · Instrument Serif 60",
    sample: <span className="type-display">Your agents forget.</span>,
  },
  { spec: "H1 · Instrument Serif 42", sample: <span className="type-h1">The team&apos;s memory</span> },
  { spec: "H2 · Instrument Serif 28", sample: <span className="type-h2">Recalled 6 times</span> },
  { spec: "Day label · Serif italic 20", sample: <span className="type-day">Yesterday</span> },
  {
    spec: "Body · Instrument Sans 14/20",
    sample: <span>Every agent reads these cards before it starts a task.</span>,
  },
  {
    spec: "Data · Martian Mono 11",
    sample: <span className="type-data text-xs">tb_live_8f2c… · acme/web · 4be19a0</span>,
  },
]

const specimenCards = [
  {
    type: "decision",
    title: "Use Convex for realtime",
    when: "2h",
    body: "No polling. Dashboard subscribes to queries.",
    agent: "Claude Code",
  },
  {
    type: "failed_approach",
    title: "next/font in proxy.ts",
    when: "1m",
    body: "Breaks the Edge bundle. Use layout.tsx.",
    agent: "Codex · CI",
  },
  {
    type: "convention",
    title: "Zod at every boundary",
    when: "1d",
    body: "Parse all MCP tool input before Convex.",
    agent: "Grok Build",
  },
  {
    type: "gotcha",
    title: "org_id missing in JWT",
    when: "3m",
    body: 'Add it to the "convex" Clerk template.',
    agent: "Claude Code",
  },
] as const

const rules = [
  "Top navigation, no sidebar. Pages open with a serif H1 and one plain sentence.",
  "Memories are always shown as index cards, never as table rows. Keys and eval runs may use tables.",
  "Every card shows who wrote it (agent + machine), where (repo, commit) and when.",
  "One amber primary action per screen. Radius 6 / 10 / 14. Body text never below 12px.",
  'Eval numbers stay labelled "Sample data" until a real run replaces them.',
]

const agentKeys: {
  kind: AgentKind
  label: string
  prefix: string
  lastUsed: string
  createdBy: string
  revoked?: string
}[] = [
  { kind: "claude_code", label: "Claude Code on Uzair's Mac", prefix: "tb_live_9fK2…", lastUsed: "1 min ago", createdBy: "Uzair J." },
  { kind: "codex", label: "Codex on CI runner", prefix: "tb_live_Q71a…", lastUsed: "4 min ago", createdBy: "Uzair J." },
  { kind: "grok_build", label: "Grok Build on Sara's laptop", prefix: "tb_live_c0Pe…", lastUsed: "42 min ago", createdBy: "Sara K." },
  { kind: "claude_code", label: "Claude Code on old laptop", prefix: "tb_live_m3Xd…", lastUsed: "Dec 6", createdBy: "Uzair J.", revoked: "Revoked Dec 6" },
]

function Section({
  title,
  id,
  children,
}: {
  title: string
  id?: string
  children: React.ReactNode
}) {
  return (
    <section id={id} className="grid gap-4 border-t pt-6 md:grid-cols-[220px_1fr] md:gap-8">
      <h2 className="font-serif text-[26px] leading-8">{title}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

function Swatch({ name, hex, className }: { name: string; hex: string; className: string }) {
  return (
    <div className="overflow-hidden rounded-lg border bg-surface">
      <div className={`h-16 ${className}`} />
      <div className="px-2.5 py-2 type-xs">
        {name}
        <span className="block font-mono text-ink-3">{hex}</span>
      </div>
    </div>
  )
}

export default function DesignSystemPage() {
  return (
    <main className="min-h-full">
      <div className="flex flex-col gap-10 px-4 py-8 md:px-14 md:py-12">
        <header>
          <div className="font-mono text-[11px] tracking-[0.08em] text-lamp-ink">
            TEAM BRAIN · DESIGN SYSTEM v2
          </div>
          <h1 className="mt-2.5 font-serif text-[44px] leading-[48px] md:text-[60px] md:leading-[62px]">
            The card catalog
          </h1>
          <p className="mt-2.5 text-base text-ink-2">
            A night library: dark navy room, warm amber lamp, and every memory is a paper index
            card.
          </p>
        </header>

        <Section title="Colour">
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {baseColors.map((color) => (
                <Swatch key={color.name} {...color} />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {typeColors.map((color) => (
                <Swatch key={color.name} {...color} />
              ))}
            </div>
            <p className="type-small text-ink-3">
              Amber is the only action colour: primary buttons, active tab, live dot, focus ring.
              Type colours appear only on card tabs, badges and filters.
            </p>
          </div>
        </Section>

        <Section title="Type">
          <div>
            {typeScale.map((row) => (
              <div
                key={row.spec}
                className="flex flex-col gap-1 border-b border-dashed py-2 sm:flex-row sm:items-baseline sm:gap-6"
              >
                <span className="w-[180px] flex-none font-mono text-[10.5px] text-ink-3">
                  {row.spec}
                </span>
                <span className="min-w-0">{row.sample}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Index card">
          <p className="text-ink-2">
            The signature component. Paper, ruled lines, red rule under the title, coloured tab
            for the type, provenance chips at the bottom.
          </p>
          <div className="mt-[22px] grid gap-[22px] pt-4 sm:grid-cols-2 xl:grid-cols-4">
            {specimenCards.map((card) => (
              <MemoryCard
                key={card.title}
                type={card.type}
                title={card.title}
                body={card.body}
                agent={{ label: card.agent }}
                when={card.when}
                className="mt-0"
              />
            ))}
          </div>
        </Section>

        <Section title="Controls">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Create a key</Button>
            <Button variant="accent">Run eval</Button>
            <Button variant="outline">Cancel</Button>
            <Button variant="ghost">Skip</Button>
            <Button variant="destructive">Revoke</Button>
            <span
              aria-hidden
              className="flex h-[34px] w-[220px] items-center rounded-control border border-lamp bg-surface px-2.5 outline-2 outline-offset-2 outline-lamp outline-solid"
            >
              Search memories
            </span>
            <Badge variant="decision">DECISION</Badge>
            <Badge variant="failed_approach">FAILED</Badge>
            <Badge variant="convention">CONVENTION</Badge>
            <Badge variant="gotcha">GOTCHA</Badge>
            <LiveIndicator />
            <Kbd>⌘K</Kbd>
          </div>
        </Section>

        <Section title="Rules">
          <ul className="ml-[18px] flex list-disc flex-col gap-2 text-ink-2">
            {rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </Section>

        <div className="flex flex-col gap-1 pt-6 sm:flex-row sm:items-baseline sm:gap-3">
          <h2 className="type-h2">Product components</h2>
          <span className="type-small text-ink-3">
            Themed shadcn pieces, as the product screens use them.
          </span>
        </div>

        <Section title="Card states" id="memory-card-states">
          <MemoryCardStates />
        </Section>

        <Section title="Keys table">
          <div className="flex max-w-[900px] flex-col gap-3">
            <div className="overflow-hidden rounded-panel border bg-card">
              <Table className="tabular-nums">
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead>Key</TableHead>
                    <TableHead>Last used</TableHead>
                    <TableHead>Created by</TableHead>
                    <TableHead className="w-10">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agentKeys.map((key) => (
                    <TableRow key={key.prefix} className={key.revoked ? "text-ink-3" : undefined}>
                      <TableCell>
                        <AgentLabel
                          kind={key.kind}
                          label={key.label}
                          revoked={Boolean(key.revoked)}
                          className={key.revoked ? "text-ink-3 line-through" : "text-foreground"}
                        />
                      </TableCell>
                      <TableCell className="type-data text-[13px]">{key.prefix}</TableCell>
                      <TableCell>{key.lastUsed}</TableCell>
                      <TableCell>
                        {key.revoked ? <Badge variant="neutral">{key.revoked}</Badge> : key.createdBy}
                      </TableCell>
                      <TableCell className="py-1.5 text-right">
                        {!key.revoked && (
                          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${key.label}`}>
                            <span aria-hidden className="text-ink-3">⋯</span>
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="type-xs text-ink-3">
              Keys are stored as a SHA-256 hash. Only the prefix is kept so you can tell them
              apart.
            </p>
          </div>
        </Section>

        <Section title="Chips">
          <div className="flex flex-wrap items-center gap-3">
            <RemovableRepoChip />
            <Badge variant="ok">Connected</Badge>
            <Badge variant="neutral">Revoked Dec 6</Badge>
          </div>
        </Section>

        <Section title="Tabs and code">
          <ConnectTabs />
        </Section>

        <Section title="Dialog and sheet">
          <div className="flex flex-wrap items-center gap-3">
            <NewKeyDialog />
            <MemoryDetailSheet />
          </div>
        </Section>

        <Section title="Skeleton">
          <div
            aria-busy
            aria-label="Loading memories"
            className="grid max-w-[900px] gap-x-5 gap-y-6 md:grid-cols-2"
          >
            {[0, 1].map((card) => (
              <div key={card} className="flex flex-col gap-2.5 rounded-card border bg-card px-[18px] pt-4 pb-3.5">
                <Skeleton className="h-6 w-3/5" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-2/3" />
                <div className="flex gap-1.5">
                  <Skeleton className="h-5 w-28" />
                  <Skeleton className="h-5 w-16" />
                </div>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </main>
  )
}
