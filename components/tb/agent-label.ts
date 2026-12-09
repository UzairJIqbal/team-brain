import type { AgentKind } from "./agent"

/** Display names for the agent kinds, e.g. in "Dec 5, by Claude Code". */
export const agentKindName: Record<AgentKind, string> = {
  claude_code: "Claude Code",
  codex: "Codex",
  grok_build: "Grok Build",
  other: "Agent",
}

/**
 * Guesses the agent client from a key's label ("Claude Code on Uzair's Mac").
 * Cursor was renamed Grok Build, so old labels still map there.
 */
export function agentKindFromLabel(label: string): AgentKind {
  const l = label.toLowerCase()
  if (l.includes("claude code")) return "claude_code"
  if (l.includes("codex")) return "codex"
  if (l.includes("grok build") || l.includes("cursor")) return "grok_build"
  return "other"
}

/** "Grok Build on Sara's laptop" → { label: "Grok Build", machine: "Sara's laptop" }. */
export function splitAgentLabel(label: string): { label: string; machine?: string } {
  const at = label.indexOf(" on ")
  if (at <= 0) return { label }
  return { label: label.slice(0, at), machine: label.slice(at + 4) || undefined }
}

/** Short agent name for bylines: the kind's name, or the label's first part. */
export function agentShortName(label: string): string {
  const kind = agentKindFromLabel(label)
  return kind === "other" ? splitAgentLabel(label).label : agentKindName[kind]
}
