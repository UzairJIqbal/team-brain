import { cn } from "cn"

import { memoryTypeMeta, type MemoryType } from "./memory-type"

type CardAgent = {
  label: string
  /** The machine the agent ran on, e.g. "Uzair's Mac". Joined to the label with a dot. */
  machine?: string
}

/** Mono provenance chip printed on the paper. */
function PaperChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="max-w-full truncate rounded-chip bg-paper-chip px-[7px] py-0.5 font-mono text-[10px] leading-4 tracking-[-0.02em] text-paper-chip-ink">
      {children}
    </span>
  )
}

/**
 * One memory as a paper index card: coloured tab for the type, serif title on
 * a plain band, red rule, ruled body, and provenance chips (agent and machine,
 * repo, commit or session). Memories are always cards, never table rows.
 */
function MemoryCard({
  type,
  title,
  body,
  agent,
  repo,
  commit,
  session,
  when,
  isNew = false,
  selected = false,
  className,
}: {
  type: MemoryType
  title: string
  body: string
  agent: CardAgent
  repo?: string
  commit?: string
  session?: string
  when: string
  /** Just arrived. Shows the amber "New" pill on the corner. */
  isNew?: boolean
  /** Open in the detail panel. Amber outline, 4px off the paper. */
  selected?: boolean
  className?: string
}) {
  return (
    <article
      data-slot="memory-card"
      className={cn(
        "paper-ruled relative mt-3.5 rounded-card px-[18px] pt-4 pb-3.5 text-paper-ink shadow-card",
        selected && "outline-2 outline-offset-4 outline-lamp outline-solid",
        className
      )}
    >
      <span
        aria-hidden
        className="absolute inset-x-0 top-[45px] h-[1.5px] bg-redline opacity-75"
      />
      <span
        className={cn(
          "absolute -top-3.5 left-0 h-4 rounded-t-md px-2.5 font-mono text-[9.5px] leading-4 font-medium tracking-[0.03em] text-on-type uppercase",
          memoryTypeMeta[type].tab
        )}
      >
        {memoryTypeMeta[type].label}
      </span>
      {isNew && (
        <span className="absolute -top-2.5 -right-2.5 rounded-full bg-lamp px-2 py-0.5 text-xs leading-4 font-semibold text-on-lamp">
          New
        </span>
      )}
      <div className="flex items-start gap-3">
        <h3 className="h-[26px] min-w-0 flex-1 truncate font-serif text-[21px] leading-6 font-normal">
          {title}
        </h3>
        <span className="shrink-0 pt-0.5 font-mono text-[10px] leading-4 tracking-[-0.02em] text-paper-muted tabular-nums">
          {when}
        </span>
      </div>
      <p className="mt-1.5 text-[13.5px] leading-6 text-paper-ink-2">{body}</p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <PaperChip>{agent.machine ? `${agent.label} · ${agent.machine}` : agent.label}</PaperChip>
        {repo && <PaperChip>{repo}</PaperChip>}
        {commit && <PaperChip>{commit}</PaperChip>}
        {session && <PaperChip>session {session}</PaperChip>}
      </div>
    </article>
  )
}

/**
 * The replaced card as it appears under "Replaced this card" in the detail
 * panel: greyed, struck through, tilted a little, its tab marked SUPERSEDED.
 */
function SupersededCard({
  type,
  title,
  byline,
  href,
  className,
}: {
  type: MemoryType
  title: string
  /** e.g. "Dec 5, by Claude Code". */
  byline: string
  href?: string
  className?: string
}) {
  const Title = href ? "a" : "span"
  return (
    <article
      data-slot="superseded-card"
      className={cn(
        "relative mt-3.5 -rotate-1 rounded-card bg-ink-3 px-[18px] pt-4 pb-3.5 text-paper-ink shadow-card motion-reduce:rotate-0",
        className
      )}
    >
      <span
        aria-hidden
        className="absolute inset-x-0 top-[45px] h-[1.5px] bg-redline opacity-60"
      />
      <span className="absolute -top-3.5 left-0 h-4 rounded-t-md bg-ink-3 px-2.5 font-mono text-[9.5px] leading-4 font-medium tracking-[0.03em] text-on-type uppercase">
        {memoryTypeMeta[type].label} · Superseded
      </span>
      <Title
        {...(href ? { href } : {})}
        className="block h-[26px] truncate font-serif text-[21px] leading-6 line-through"
      >
        {title}
      </Title>
      <p className="mt-2.5 text-[13.5px] leading-6 text-paper-ink-2">{byline}</p>
    </article>
  )
}

export { MemoryCard, SupersededCard }
