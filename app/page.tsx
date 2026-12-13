import type { Metadata } from "next"
import Link from "next/link"
import { cn } from "cn"

import { AgentStory } from "@/components/landing/agent-story"
import { EvalProof } from "@/components/landing/eval-proof"
import { HowItWorks } from "@/components/landing/how-it-works"
import { landingLinks, SiteNav } from "@/components/landing/site-nav"
import { buttonVariants } from "@/components/ui/button"
import { MCP_URL } from "@/lib/site"

export const metadata: Metadata = {
  title: "Team Brain: shared memory for coding agents",
  description:
    "When one agent learns that an approach fails, every other agent on your team knows it before its next task.",
}

const installCommand = `claude mcp add --transport http team-brain ${MCP_URL}`

const heroButton = "h-10.5 px-4.5 text-[15px]"

export default function Home() {
  return (
    <div className="flex-1 bg-[radial-gradient(900px_500px_at_75%_0%,color-mix(in_srgb,var(--lamp)_8%,transparent),transparent_60%)]">
      <div className="mx-auto max-w-310 px-4 sm:px-10">
        <SiteNav />
        <main>
          <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-14 pt-12 pb-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pt-16">
            <div className="min-w-0">
              <p className="font-mono text-[11px] leading-4 tracking-[0.08em] text-lamp-ink uppercase">
                Shared memory for coding agents · MCP
              </p>
              <h1 className="mt-4.5 mb-5.5 font-serif text-[clamp(48px,5vw+16px,76px)] leading-none font-normal tracking-[-0.02em]">
                Your agents forget.
                <br />
                <em className="text-lamp-ink">The team shouldn&apos;t.</em>
              </h1>
              <p className="max-w-130 text-[18px] leading-7 text-ink-2">
                When one agent learns that an approach fails, every other agent on
                your team knows it before its next task. Works with Claude Code,
                Codex and Grok Build over one MCP link.
              </p>
              <div className="mt-7.5 flex flex-wrap gap-3">
                <Link href={landingLinks.signUp} className={cn(buttonVariants(), heroButton)}>
                  Create a team brain, free
                </Link>
                <a
                  href={landingLinks.eval}
                  className={cn(buttonVariants({ variant: "secondary" }), heroButton)}
                >
                  See the eval
                </a>
              </div>
              <pre
                aria-label="Install command for Claude Code"
                className="mt-7 w-fit max-w-full overflow-x-auto lg:max-w-none lg:overflow-visible rounded-panel border bg-sunken px-4 py-3.5 font-mono text-xs leading-5 tracking-[-0.02em] text-code-foreground"
              >
                <code>{installCommand}</code>
              </pre>
            </div>
            <AgentStory />
          </section>
          <EvalProof />
          <HowItWorks />
        </main>
      </div>
    </div>
  )
}
