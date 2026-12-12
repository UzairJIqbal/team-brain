import Link from "next/link"
import { cn } from "cn"

import type { Doc } from "@/convex/_generated/dataModel"
import { ago } from "@/components/memories/time"
import { AgentChip } from "@/components/tb/agent"
import { agentKindFromLabel, agentShortName } from "@/components/tb/agent-label"
import { Chip } from "@/components/tb/chip"
import { MemoryTypeBadge } from "@/components/tb/memory-type-badge"

import { Highlight } from "./highlight"

export type RecallMemory = {
  id: Doc<"memories">["_id"]
  type: Doc<"memories">["type"]
  title: string
  body: string
  provenance: { agent: string; repo?: string; files: string[]; commitSha?: string; sessionId?: string }
  createdAt: string
}

export type RecallHit = {
  memory: RecallMemory
  score: number
  matched: { vector: boolean; text: boolean }
}

function MatchTag({ on, children }: { on: boolean; children: string }) {
  return (
    <span
      className={cn(
        "rounded-chip border px-1.5 py-px font-mono text-[11px] leading-4",
        on ? "border-lamp bg-lamp-tint text-lamp-ink" : "border-line text-ink-2",
      )}
    >
      {children}
      <span className="sr-only">{on ? " matched" : " did not match"}</span>
    </span>
  )
}

/** One recalled memory: rank, card summary with provenance, and how it scored. */
function RecallResult({
  rank,
  hit,
  terms,
  now,
}: {
  rank: number
  hit: RecallHit
  terms: string[]
  now: number
}) {
  const { memory: m, score, matched } = hit
  const sha = m.provenance.commitSha
  const session = m.provenance.sessionId
  return (
    <li className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-3 border-b p-4 last:border-b-0 sm:grid-cols-[44px_1fr_150px]">
      <span className="font-mono text-[13px] text-ink-3 sm:pt-0.5">#{rank}</span>
      <div className="col-span-2 col-start-1 row-start-2 flex min-w-0 flex-col gap-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <MemoryTypeBadge type={m.type} />
          <Link
            href={`/memories?m=${m.id}`}
            className="min-w-0 font-semibold text-foreground underline-offset-4 hover:underline"
          >
            {m.title}
          </Link>
        </div>
        <p className="type-small line-clamp-2 text-ink-2">
          <Highlight text={m.body} terms={matched.text ? terms : []} />
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <AgentChip kind={agentKindFromLabel(m.provenance.agent)} label={agentShortName(m.provenance.agent)} />
          {sha ? (
            <Chip mono>commit {sha.slice(0, 7)}</Chip>
          ) : session ? (
            <Chip mono>session {session.slice(0, 4)}</Chip>
          ) : null}
          <span className="type-xs text-ink-3">{ago(Date.parse(m.createdAt), now)}</span>
        </div>
      </div>
      <div className="flex flex-col items-end gap-1.5 sm:col-start-3 sm:row-start-1">
        <span className="font-mono text-[13px] tabular-nums">
          <span className="sr-only">Score </span>
          {score.toFixed(2)}
        </span>
        <span aria-hidden className="h-1.5 w-[120px] overflow-hidden rounded-[3px] bg-sunken">
          <span className="block h-full bg-lamp" style={{ width: `${Math.round(score * 100)}%` }} />
        </span>
        <span className="flex gap-1">
          <MatchTag on={matched.vector}>vector</MatchTag>
          <MatchTag on={matched.text}>text</MatchTag>
        </span>
      </div>
    </li>
  )
}

export { RecallResult }
