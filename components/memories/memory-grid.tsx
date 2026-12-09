"use client"

import Link from "next/link"
import type { FunctionReturnType } from "convex/server"

import type { api } from "@/convex/_generated/api"
import { splitAgentLabel } from "@/components/tb/agent-label"
import { DayLabel } from "@/components/tb/day-label"
import { MemoryCard } from "@/components/tb/memory-card"

import { dayKey, dayLabel, relativeWhen } from "./time"

export type Memory = FunctionReturnType<typeof api.memories.list>["page"][number]

function CardLink({
  memory,
  now,
  href,
  selected,
  isNew,
}: {
  memory: Memory
  now: number
  href: string
  selected: boolean
  isNew: boolean
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      className="block min-w-0 rounded-card"
    >
      <MemoryCard
        type={memory.type}
        title={memory.title}
        body={memory.body}
        agent={splitAgentLabel(memory.agentLabel)}
        repo={memory.repo}
        commit={memory.commitSha?.slice(0, 7)}
        session={memory.sessionId?.slice(0, 4)}
        when={relativeWhen(memory._creationTime, now)}
        isNew={isNew}
        selected={selected}
      />
    </Link>
  )
}

/**
 * Cards in two columns. Newest first under day labels ("Today", "Yesterday",
 * "Dec 5"), or in relevance order under one heading while searching.
 */
function MemoryGrid({
  memories,
  now,
  selectedId,
  newIds,
  hrefFor,
  heading,
}: {
  memories: Memory[]
  now: number
  selectedId: string | undefined
  newIds: ReadonlySet<string>
  hrefFor: (id: string) => string
  /** Set while searching: one heading, no day groups. */
  heading?: string
}) {
  const card = (m: Memory) => (
    <CardLink
      key={m._id}
      memory={m}
      now={now}
      href={hrefFor(m._id)}
      selected={m._id === selectedId}
      isNew={newIds.has(m._id)}
    />
  )

  const groups: { day: number; items: Memory[] }[] = []
  if (heading === undefined) {
    for (const m of memories) {
      const day = dayKey(m._creationTime)
      const last = groups.at(-1)
      if (last?.day === day) last.items.push(m)
      else groups.push({ day, items: [m] })
    }
  }

  return (
    <div className="mt-[22px] grid grid-cols-1 gap-x-[22px] gap-y-[30px] md:grid-cols-2">
      {heading !== undefined ? (
        <>
          <DayLabel className="col-span-full -mb-1">{heading}</DayLabel>
          {memories.map(card)}
        </>
      ) : (
        groups.map((g) => (
          <div key={g.day} className="contents">
            <DayLabel className="col-span-full -mb-1">{dayLabel(g.day, now)}</DayLabel>
            {g.items.map(card)}
          </div>
        ))
      )}
    </div>
  )
}

export { MemoryGrid }
