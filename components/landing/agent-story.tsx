import { cn } from "cn"

import { AgentMark, type AgentKind } from "@/components/tb/agent"
import { MemoryCard } from "@/components/tb/memory-card"

/** A small terminal: agent header, then mono output. */
function Terminal({
  kind,
  initials,
  header,
  className,
  children,
}: {
  kind: AgentKind
  initials: string
  header: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <figure
      className={cn(
        "rounded-panel border bg-sunken px-3.5 py-3 lg:w-82.5",
        className
      )}
    >
      <figcaption className="mb-2 flex items-center gap-2 text-xs text-ink-3">
        <AgentMark kind={kind} initials={initials} />
        {header}
      </figcaption>
      <pre className="font-mono text-[11px] leading-[19px] tracking-[-0.02em] whitespace-pre-wrap text-code-foreground">
        {children}
      </pre>
    </figure>
  )
}

function Note({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn("font-serif text-[18px] leading-6 text-ink-3 italic", className)}
    >
      {children}
    </span>
  )
}

/**
 * The two-agent story in the hero: Codex hits a failure and writes a card,
 * Claude Code recalls it later. Absolutely placed on desktop as in the
 * design, a plain top-to-bottom stack below lg.
 */
function AgentStory() {
  return (
    <div className="relative flex flex-col gap-4 lg:block lg:h-107.5">
      <Terminal
        kind="codex"
        initials="CX"
        header="Codex · CI runner · 10:41"
        className="lg:absolute lg:top-0 lg:left-0"
      >
        {"Trying next/font in proxy.ts\n"}
        <span className="text-failed">{"✕ edge bundle 1.4 MB > limit"}</span>
        {"\n"}
        <span className="text-code-keyword">remember</span>
        {'(failed_approach, "next/font breaks the Edge bundle")'}
      </Terminal>

      <Note className="pl-1.5 lg:absolute lg:top-[205px] lg:left-1.5 lg:pl-0">
        writes a card ↘
      </Note>

      <MemoryCard
        type="failed_approach"
        title="next/font breaks the Edge bundle"
        body="Load fonts only in app/layout.tsx, never in proxy.ts."
        agent={{ label: "Codex · CI" }}
        repo="acme/web"
        when="10:41"
        className="w-full max-w-90 -rotate-2 self-center lg:absolute lg:top-37.5 lg:left-37.5 lg:mt-0 lg:w-90"
      />

      <Note className="pl-1.5 lg:absolute lg:top-82.5 lg:right-87.5 lg:pl-0">
        another agent reads it
        <br className="hidden lg:inline" /> ↘
      </Note>

      <Terminal
        kind="claude_code"
        initials="CC"
        header="Claude Code · Uzair's Mac · 11:05"
        className="lg:absolute lg:top-75 lg:right-0"
      >
        <span className="text-code-keyword">recall</span>
        {'("fonts in proxy")\n'}
        <span className="text-convention">✓ 1 card: skip next/font in proxy.ts</span>
        {"\nUsing app/layout.tsx instead."}
      </Terminal>
    </div>
  )
}

export { AgentStory }
