"use client"

import Link from "next/link"
import { AuthLoading, Authenticated, Unauthenticated, useQuery } from "convex/react"
import { cn } from "cn"

import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { ConnectTabs } from "@/components/connect/connect-tabs"
import { Skeleton } from "@/components/ui/skeleton"

const shell = "flex flex-col gap-5 px-4 pt-7 pb-8 sm:px-8"
const panel = "rounded-panel border bg-card"
const step = "grid grid-cols-[24px_1fr] gap-x-3.5 border-b p-5 last:border-b-0"

const tools = [
  ["remember", "save a memory"],
  ["recall", "find relevant memories"],
  ["list_decisions", "active decisions for a repo"],
  ["supersede", "replace an old memory"],
]

function Header() {
  return (
    <div>
      <h1 className="type-h1">Connect an agent</h1>
      <p className="mt-1 text-ink-2">Three steps. Most agents are connected in under two minutes.</p>
    </div>
  )
}

function StepNumber({ n, done }: { n: number; done?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "mt-px grid size-6 place-items-center rounded-full border text-xs font-semibold",
        done ? "border-lamp bg-lamp text-on-lamp" : "border-line-2 text-ink-2"
      )}
    >
      {done ? "✓" : n}
    </span>
  )
}

function Mono({ children }: { children: React.ReactNode }) {
  return <span className="font-mono">{children}</span>
}

/** Step 3: waits on the key's first call; Convex pushes it, so no polling. */
function CheckConnection({ keyId, label }: { keyId: Id<"agentKeys">; label: string }) {
  const connection = useQuery(api.agentKeys.connection, { keyId })
  const call = connection?.firstCall

  return (
    <div className="flex flex-col gap-3">
      <h3 className="type-h3">Check the connection</h3>
      <p className="type-small text-ink-2">
        Ask your agent:{" "}
        <span className="font-mono text-foreground">
          &quot;Use Team Brain to recall what we know about auth.&quot;
        </span>
      </p>
      {call ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-control bg-lamp-tint px-3 py-3 type-small text-lamp-ink"
        >
          <span aria-hidden className="font-bold">✓</span>
          <p>
            <b>Connected.</b> {label} called <Mono>{call.tool}</Mono>
            {call.tool === "recall" || call.tool === "list_decisions"
              ? ` and got ${call.resultCount} ${call.resultCount === 1 ? "memory" : "memories"} back`
              : ""}
            .{" "}
            <Link href="/memories" className="underline underline-offset-2">
              See them in the feed
            </Link>
          </p>
        </div>
      ) : (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-control border border-dashed border-line-2 bg-raised px-3 py-3"
        >
          <span
            aria-hidden
            className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-line-2 border-t-lamp"
          />
          <span className="type-small">
            Waiting for the first call from <b>{label}</b>
          </span>
          <span className="type-xs text-ink-3 sm:ml-auto">This page updates on its own</span>
        </div>
      )}
    </div>
  )
}

function ConnectPage() {
  const status = useQuery(api.onboarding.status)
  if (status === undefined) return <ConnectSkeleton />
  const key = status.key
  // Once any key has called in, keep showing the key the page would wait on.
  const label = key?.label

  return (
    <div className={shell}>
      <Header />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className={panel}>
          <div className={step}>
            <StepNumber n={1} done={key !== null} />
            <div className="flex flex-col gap-1">
              <h3 className="type-h3">Create a key for this agent</h3>
              {key ? (
                <p className="type-small text-ink-2">
                  Key <Mono>{key.keyPrefix}…</Mono> for <b className="text-foreground">{key.label}</b>.
                </p>
              ) : (
                <p className="type-small text-ink-2">
                  Each agent gets its own key.{" "}
                  <Link href="/keys" className="text-lamp-ink underline-offset-4 hover:underline">
                    {status.isAdmin ? "Create one on Agents and keys" : "Ask a team admin to create one"}
                  </Link>
                  .
                </p>
              )}
            </div>
          </div>
          <div className={step}>
            <StepNumber n={2} />
            <div className="flex min-w-0 flex-col gap-3">
              <h3 className="type-h3">Add Team Brain to your agent</h3>
              <ConnectTabs />
            </div>
          </div>
          <div className={step}>
            <StepNumber n={3} />
            {key && label ? (
              <CheckConnection keyId={key._id} label={label} />
            ) : (
              <div className="flex flex-col gap-1">
                <h3 className="type-h3">Check the connection</h3>
                <p className="type-small text-ink-2">Create a key first, then this step watches for the agent&apos;s first call.</p>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className={cn(panel, "p-4")}>
            <h3 className="type-h3">Not working?</h3>
            <ul className="mt-2.5 ml-4.5 flex list-disc flex-col gap-2 type-small text-ink-2">
              <li>
                <b className="text-foreground">401 from Team Brain:</b> the key is wrong or revoked.
                Create a new one.
              </li>
              <li>
                <b className="text-foreground">Tool not listed:</b> restart the agent, then run{" "}
                <Mono>/mcp</Mono> in Claude Code.
              </li>
              <li>
                <b className="text-foreground">Nothing in the feed:</b> the agent connected but has not
                called a tool yet. Give it a task.
              </li>
            </ul>
          </div>
          <div className={cn(panel, "p-4")}>
            <h3 className="type-h3">What agents can do</h3>
            <dl className="mt-2.5 flex flex-col gap-2 type-small">
              {tools.map(([name, desc]) => (
                <div key={name} className="flex justify-between gap-3">
                  <dt className="font-mono">{name}</dt>
                  <dd className="text-right text-ink-3">{desc}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 type-xs text-ink-3">
              Agents can never delete. Only people can, from this dashboard.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

function ConnectSkeleton() {
  return (
    <div className={shell} aria-busy aria-label="Loading">
      <Header />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Skeleton className="h-96 w-full" />
        <Skeleton className="hidden h-64 w-full lg:block" />
      </div>
    </div>
  )
}

/** /connect: the three-step guide for adding Team Brain to an agent. */
function ConnectView() {
  return (
    <>
      <AuthLoading>
        <ConnectSkeleton />
      </AuthLoading>
      <Authenticated>
        <ConnectPage />
      </Authenticated>
      <Unauthenticated>
        <p className="px-4 pt-7 text-ink-2 sm:px-8">
          Your session ended.{" "}
          <Link href="/sign-in" className="text-lamp-ink underline-offset-4 hover:underline">
            Sign in
          </Link>
        </p>
      </Unauthenticated>
    </>
  )
}

export { ConnectView }
