"use client"

import { useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useAction, AuthLoading, Authenticated, Unauthenticated, useConvexConnectionState, useQuery } from "convex/react"
import { ConvexError } from "convex/values"
import { ChevronDownIcon, SearchIcon } from "lucide-react"
import { cn } from "cn"

import { api } from "@/convex/_generated/api"
import { ChipSelect } from "@/components/memories/memory-filters"
import { useNow } from "@/components/memories/time"
import { Chip } from "@/components/tb/chip"
import { Kbd } from "@/components/tb/kbd"
import { MEMORY_TYPES, memoryTypeMeta, type MemoryType } from "@/components/tb/memory-type"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"

import { queryTerms } from "./highlight"
import { PayloadPanel } from "./payload-panel"
import { RecallResult, type RecallHit } from "./recall-result"

const QUERY_MAX = 1000
const LIMITS = [3, 5, 10, 20]

type Params = { query: string; repo?: string; types: MemoryType[]; limit: number }
type Outcome = {
  params: Params
  hits: RecallHit[]
  hidden: number
  vector: "used" | "off" | "capped" | "failed"
  tookMs: number
}

const VECTOR_NOTE = {
  off: "Vector search is off for this deployment, so these results come from full text search only.",
  capped: "The team's daily embedding limit is used up, so these results come from full text search only.",
  failed: "Vector search failed for this query, so these results come from full text search only.",
} as const

const shell = "flex flex-col gap-5 px-4 pt-7 pb-10 sm:px-8"

function Header() {
  return (
    <div>
      <h1 className="type-h1">Recall playground</h1>
      <p className="mt-1 text-ink-2">
        See exactly what an agent gets back before it starts a task. Same search the MCP{" "}
        <code className="font-mono text-[0.95em] tracking-[-0.02em] text-foreground">recall</code> tool runs.
      </p>
    </div>
  )
}

function TypesFilter({ value, onChange }: { value: MemoryType[]; onChange: (types: MemoryType[]) => void }) {
  const label =
    value.length === 0
      ? "Types: all"
      : value.length === 1
        ? `Types: ${memoryTypeMeta[value[0]].plural.toLowerCase()}`
        : `Types: ${value.length}`
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Chip
            render-as="button"
            className="cursor-pointer hover:border-ink-3 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
        }
        nativeButton={false}
        aria-label="Card types"
        tabIndex={0}
        role="button"
      >
        {label}
        <ChevronDownIcon aria-hidden className="ml-1 inline size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {MEMORY_TYPES.map((t) => (
          <DropdownMenuCheckboxItem
            key={t}
            checked={value.includes(t)}
            closeOnClick={false}
            onCheckedChange={(on) => onChange(on ? [...value, t] : value.filter((x) => x !== t))}
          >
            {memoryTypeMeta[t].plural}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ResultsSkeleton() {
  return (
    <div className="overflow-hidden rounded-panel border bg-card" aria-busy aria-label="Searching">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="flex flex-col gap-2.5 border-b p-4 last:border-b-0">
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-6 w-2/5" />
        </div>
      ))}
    </div>
  )
}

function Playground() {
  const now = useNow()
  const recall = useAction(api.playground.recall)
  const teamRepos = useQuery(api.playground.repos)
  const [query, setQuery] = useState("")
  const [repo, setRepo] = useState<string | undefined>()
  const [types, setTypes] = useState<MemoryType[]>([])
  const [limit, setLimit] = useState(5)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Only the latest search may land, however the responses interleave.
  const latest = useRef(0)

  const repoOptions = useMemo(() => {
    const set = new Set(teamRepos ?? [])
    if (repo) set.add(repo)
    return [...set].sort()
  }, [teamRepos, repo])

  async function run(params: Params) {
    const id = ++latest.current
    setPending(true)
    setError(null)
    try {
      const result = await recall({
        query: params.query,
        repo: params.repo,
        types: params.types.length > 0 ? params.types : undefined,
        limit: params.limit,
      })
      if (id === latest.current) setOutcome({ params, ...result })
    } catch (err) {
      if (id === latest.current) {
        setError(err instanceof ConvexError ? String(err.data) : "Couldn't run the search. Try again.")
      }
    } finally {
      if (id === latest.current) setPending(false)
    }
  }

  const current = (over: Partial<Params> = {}): Params => ({
    query: query.trim(),
    repo,
    types,
    limit,
    ...over,
  })

  // Changing a filter re-runs the search that is on screen.
  function change(over: Partial<Params>) {
    if (over.repo !== undefined || "repo" in over) setRepo(over.repo)
    if (over.types) setTypes(over.types)
    if (over.limit) setLimit(over.limit)
    if (outcome) void run({ ...current(over), query: outcome.params.query })
  }

  const terms = useMemo(() => (outcome ? queryTerms(outcome.params.query) : []), [outcome])
  const submit = () => {
    const q = query.trim()
    if (q && !pending) void run(current({ query: q }))
  }

  let results: React.ReactNode
  if (error) {
    results = (
      <p role="alert" className="rounded-panel border bg-card px-4 py-4 text-ink-2">
        {error}
      </p>
    )
  } else if (outcome === null) {
    results = pending ? (
      <ResultsSkeleton />
    ) : (
      <div className="rounded-panel border bg-card px-4 py-6">
        <p className="font-medium">Describe a task to see what an agent would get back.</p>
        <p className="mt-1 text-ink-2">
          Write it the way an agent would: one line, like &ldquo;add Clerk organizations to the Convex auth
          config&rdquo;. Nothing you search here counts as a recall on a card.
        </p>
      </div>
    )
  } else if (outcome.hits.length === 0) {
    results = (
      <div className="rounded-panel border bg-card px-4 py-6">
        <p className="font-medium">Nothing matched.</p>
        <p className="mt-1 text-ink-2">An agent would get an empty list and start the task without any team memory.</p>
      </div>
    )
  } else if (now === null) {
    results = <ResultsSkeleton />
  } else {
    results = (
      <ol className={cn("overflow-hidden rounded-panel border bg-card transition-opacity", pending && "opacity-60")}>
        {outcome.hits.map((hit, i) => (
          <RecallResult key={hit.memory.id} rank={i + 1} hit={hit} terms={terms} now={now} />
        ))}
      </ol>
    )
  }

  const hidden = outcome?.hidden ?? 0
  return (
    <main className={shell}>
      <Header />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
            className="flex items-center gap-2.5 rounded-control border border-lamp bg-surface px-3 py-2.5 ring-4 ring-lamp-tint"
          >
            <SearchIcon aria-hidden className="size-4 shrink-0 text-ink-3" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Describe the task an agent is about to start"
              aria-label="Task"
              maxLength={QUERY_MAX}
              autoFocus
              className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none focus-visible:outline-none! placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden"
            />
            <button
              type="submit"
              disabled={!query.trim() || pending}
              aria-label="Run recall"
              className="disabled:opacity-40"
            >
              <Kbd aria-hidden>↵</Kbd>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <ChipSelect label="Repo" value={repo ?? ""} onChange={(v) => change({ repo: v || undefined })}>
              <option value="">Any repo</option>
              {repoOptions.map((r) => (
                <option key={r} value={r}>
                  Repo {r}
                </option>
              ))}
            </ChipSelect>
            <TypesFilter value={types} onChange={(t) => change({ types: t })} />
            <ChipSelect label="Limit" value={String(limit)} onChange={(v) => change({ limit: Number(v) })}>
              {LIMITS.map((n) => (
                <option key={n} value={n}>
                  Limit {n}
                </option>
              ))}
            </ChipSelect>
            <span className="grow" />
            <span aria-live="polite" className="type-small text-ink-3 tabular-nums">
              {outcome && !error
                ? `${outcome.hits.length} ${outcome.hits.length === 1 ? "result" : "results"} in ${outcome.tookMs} ms`
                : pending
                  ? "Searching…"
                  : ""}
            </span>
          </div>

          {results}

          {outcome && !error && (
            <div className="type-xs flex flex-col gap-1 text-ink-3">
              <p>
                Superseded memories are never returned.
                {hidden > 0 &&
                  ` ${hidden} ${hidden === 1 ? "match was" : "matches were"} hidden because a newer memory replaced ${hidden === 1 ? "it" : "them"}.`}
              </p>
              {outcome.vector !== "used" && <p>{VECTOR_NOTE[outcome.vector]}</p>}
            </div>
          )}
        </div>

        {outcome && !error && outcome.hits.length > 0 && (
          <aside aria-label="What the agent receives" className="min-w-0 lg:sticky lg:top-[84px]">
            <PayloadPanel memories={outcome.hits.map((h) => h.memory)} />
          </aside>
        )}
      </div>
    </main>
  )
}

function PlaygroundSkeleton() {
  return (
    <div className={shell} aria-busy aria-label="Loading the recall playground">
      <Header />
      <Skeleton className="h-[50px] w-full rounded-control" />
    </div>
  )
}

/** /recall: run the MCP recall search as a signed-in person and see the agent's payload. */
function RecallView() {
  const connection = useConvexConnectionState()
  // Auth only resolves over the socket, so without one the skeleton would never end.
  const unreachable = !connection.hasEverConnected && connection.connectionRetries >= 3

  if (unreachable) {
    return (
      <p role="alert" className="px-4 pt-7 text-ink-2 sm:px-8">
        Can’t reach Team Brain right now. Check your connection, VPN or any blocker for
        convex.cloud, then reload.
      </p>
    )
  }

  return (
    <>
      <AuthLoading>
        <PlaygroundSkeleton />
      </AuthLoading>
      <Authenticated>
        <Playground />
      </Authenticated>
      <Unauthenticated>
        <p className="px-4 pt-7 text-ink-2 sm:px-8">
          Your session ended.{" "}
          <Link href="/sign-in" className="text-lamp-ink underline-offset-4 hover:underline">
            Sign in again
          </Link>
        </p>
      </Unauthenticated>
    </>
  )
}

export { RecallView }
