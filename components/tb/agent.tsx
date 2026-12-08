import { cn } from "cn"

import { Chip } from "./chip"

export type AgentKind = "claude_code" | "codex" | "grok_build" | "other"

const agentMeta: Record<AgentKind, { initial: string; className: string }> = {
  claude_code: { initial: "C", className: "bg-agent-claude-code text-white" },
  codex: { initial: "C", className: "bg-agent-codex text-agent-codex-ink" },
  grok_build: { initial: "G", className: "bg-agent-grok-build text-white" },
  other: { initial: "A", className: "bg-line-2 text-white" },
}

/** The 16px colored square that identifies an agent client. Grey once its key is revoked. */
function AgentMark({
  kind,
  revoked = false,
  initials,
  className,
}: {
  kind: AgentKind
  revoked?: boolean
  /** Overrides the single-letter mark, e.g. "CC" on the landing page. */
  initials?: string
  className?: string
}) {
  const meta = agentMeta[kind]
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-4 shrink-0 place-items-center rounded-sm text-[9px] leading-none font-bold",
        revoked ? "bg-ink-3 text-room" : meta.className,
        className
      )}
    >
      {initials ?? meta.initial}
    </span>
  )
}

/** Mark plus label, e.g. "Claude Code on Uzair's Mac". */
function AgentLabel({
  kind,
  label,
  revoked = false,
  className,
}: {
  kind: AgentKind
  label: string
  revoked?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 text-[13px] text-ink-2",
        className
      )}
    >
      <AgentMark kind={kind} revoked={revoked} />
      <span className={cn("truncate", revoked && "line-through")}>{label}</span>
    </span>
  )
}

function AgentChip({ kind, label }: { kind: AgentKind; label: string }) {
  return (
    <Chip>
      <AgentLabel kind={kind} label={label} />
    </Chip>
  )
}

export { AgentChip, AgentLabel, AgentMark }
