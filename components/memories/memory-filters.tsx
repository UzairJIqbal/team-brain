"use client"

import { ChevronDownIcon } from "lucide-react"
import { cn } from "cn"

import { Chip } from "@/components/tb/chip"
import { MEMORY_TYPES, memoryTypeMeta, type MemoryType } from "@/components/tb/memory-type"

export type Counts = Record<MemoryType | "all", number>

type AgentOption = { _id: string; label: string; revoked: boolean }

const swatch: Record<MemoryType, string> = {
  decision: "bg-decision",
  failed_approach: "bg-failed",
  convention: "bg-convention",
  gotcha: "bg-gotcha",
}

function Pill({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex h-[30px] shrink-0 items-center gap-2 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap",
        pressed
          ? "border-foreground bg-foreground text-background"
          : "border-line-2 text-ink-2 hover:border-ink-3 hover:text-foreground",
      )}
    >
      {children}
    </button>
  )
}

/** A native select dressed as a Chip, e.g. "Any agent ⌄". */
function ChipSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: React.ReactNode
}) {
  return (
    <Chip className="relative pr-1.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring focus-within:outline-solid">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="max-w-48 cursor-pointer appearance-none truncate bg-transparent pr-4 text-xs text-ink-2 outline-none focus-visible:outline-none [&_option]:bg-surface [&_option]:text-foreground"
      >
        {children}
      </select>
      <ChevronDownIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-1.5 size-3 -translate-y-1/2"
      />
    </Chip>
  )
}

/** Type pills with counts, then the repo and agent chips on the right. */
function MemoryFilters({
  counts,
  type,
  onType,
  repo,
  repoOptions,
  onRepo,
  agent,
  agents,
  onAgent,
}: {
  counts: Counts | undefined
  type: MemoryType | undefined
  onType: (type: MemoryType | undefined) => void
  repo: string | undefined
  repoOptions: string[]
  onRepo: (repo: string | undefined) => void
  agent: string | undefined
  agents: AgentOption[]
  onAgent: (agent: string | undefined) => void
}) {
  const n = (key: MemoryType | "all") => (counts === undefined ? "" : ` ${counts[key]}`)
  return (
    <div className="mt-[18px] flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Card type" className="flex flex-wrap gap-2">
        <Pill pressed={type === undefined} onClick={() => onType(undefined)}>
          All{n("all")}
        </Pill>
        {MEMORY_TYPES.map((t) => (
          <Pill key={t} pressed={type === t} onClick={() => onType(type === t ? undefined : t)}>
            <span aria-hidden className={cn("size-2 rounded-[2px]", swatch[t])} />
            {memoryTypeMeta[t].plural}
            {n(t)}
          </Pill>
        ))}
      </div>
      <span className="grow" />
      <div className="flex flex-wrap items-center gap-2">
        {repo ? (
          <Chip onRemove={() => onRepo(undefined)} removeLabel={`Show every repo, not just ${repo}`}>
            Repo <b className="font-mono font-medium text-foreground">{repo}</b>
          </Chip>
        ) : (
          <ChipSelect label="Repo" value="" onChange={(v) => onRepo(v || undefined)}>
            <option value="">Any repo</option>
            {repoOptions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </ChipSelect>
        )}
        <ChipSelect label="Agent" value={agent ?? ""} onChange={(v) => onAgent(v || undefined)}>
          <option value="">Any agent</option>
          {agents.map((a) => (
            <option key={a._id} value={a._id}>
              {a.revoked ? `${a.label} (revoked)` : a.label}
            </option>
          ))}
        </ChipSelect>
      </div>
    </div>
  )
}

export { ChipSelect, MemoryFilters }
