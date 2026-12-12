"use client"

import { useMemo, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import {
  AuthLoading,
  Authenticated,
  Unauthenticated,
  useConvexConnectionState,
  usePaginatedQuery,
  useQuery,
} from "convex/react"
import { cn } from "cn"

import { api } from "@/convex/_generated/api"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"

import { MemoryDetail } from "./memory-detail"
import { MemoryFilters } from "./memory-filters"
import { MemoryGrid } from "./memory-grid"
import { SearchField } from "./search-field"
import { useNow } from "./time"
import { useMemoriesUrl } from "./url-state"

const PAGE_SIZE = 24
const DESKTOP_QUERY = "(min-width: 64rem)"

function subscribeDesktop(onChange: () => void) {
  const mq = window.matchMedia(DESKTOP_QUERY)
  mq.addEventListener("change", onChange)
  return () => mq.removeEventListener("change", onChange)
}

// True at lg and up, where the open card sits in the aside instead of a sheet.
function useIsDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true,
  )
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`
}

function GridSkeleton() {
  return (
    <div className="mt-[22px] grid grid-cols-1 gap-x-[22px] gap-y-[30px] md:grid-cols-2">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-[178px] rounded-card" />
      ))}
    </div>
  )
}

function CatalogSkeleton() {
  return (
    <div className="px-4 pt-7 pb-8 sm:px-8">
      <Skeleton className="h-11 w-72 max-w-full" />
      <Skeleton className="mt-2 h-5 w-[420px] max-w-full" />
      <Skeleton className="mt-6 h-[30px] w-[560px] max-w-full" />
      <GridSkeleton />
    </div>
  )
}

function Catalog() {
  const url = useMemoriesUrl()
  const { type, repo, agent, q, m, hrefWith, replace } = url
  const now = useNow()
  const isDesktop = useIsDesktop()

  const agents = useQuery(api.agentKeys.list)
  // The agent param is only trusted once it matches one of this team's keys,
  // so a stale or hand-edited URL never reaches the validator.
  const agentKeyId = agent ? agents?.find((a) => a._id === agent)?._id : undefined
  const waitingForAgents = agent !== undefined && agents === undefined

  const counts = useQuery(api.memories.counts, { repo })
  const { results, status, loadMore } = usePaginatedQuery(
    api.memories.list,
    waitingForAgents ? "skip" : { type, repo, agentKeyId, search: q },
    { initialNumItems: PAGE_SIZE },
  )
  const detail = useQuery(api.memories.detail, m ? { id: m } : "skip")

  // New cards arrive live. Hold back anything newer than what was first shown
  // and count it for the "↑ N new cards" button instead of moving the grid.
  const filterKey = JSON.stringify([type ?? "", repo ?? "", agentKeyId ?? "", q ?? ""])
  const loaded = status !== "LoadingFirstPage" && !waitingForAgents
  const [held, setHeld] = useState<{ key: string; boundary: number } | null>(null)
  const [newIds, setNewIds] = useState<ReadonlySet<string>>(() => new Set())
  const newest = (list: typeof results) =>
    list.reduce((max, r) => Math.max(max, r._creationTime), 0)
  if (loaded && held?.key !== filterKey) {
    setHeld({ key: filterKey, boundary: newest(results) })
  }
  const boundary = q === undefined && held?.key === filterKey ? held.boundary : undefined
  const fresh = boundary === undefined ? [] : results.filter((r) => r._creationTime > boundary)
  const shown = boundary === undefined ? results : results.filter((r) => r._creationTime <= boundary)

  function showFresh() {
    setNewIds((prev) => new Set([...prev, ...fresh.map((r) => r._id)]))
    setHeld({ key: filterKey, boundary: newest(results) })
    window.scrollTo({ top: 0 })
  }

  const repoOptions = useMemo(() => {
    const set = new Set(results.flatMap((r) => (r.repo ? [r.repo] : [])))
    if (repo) set.add(repo)
    return [...set].sort()
  }, [results, repo])

  const agentOptions = (agents ?? []).map((a) => ({
    _id: a._id,
    label: a.label,
    revoked: a.revokedAt !== undefined,
  }))

  const filtered = type !== undefined || repo !== undefined || agent !== undefined || q !== undefined
  const total = counts?.all

  let body: React.ReactNode
  if (!loaded || now === null) {
    body = <GridSkeleton />
  } else if (shown.length === 0 && fresh.length === 0) {
    body = filtered ? (
      <div className="mt-10 flex flex-col items-start gap-3">
        <p className="text-ink-2">No cards match.</p>
        <Button
          variant="outline"
          onClick={() => replace({ type: null, repo: null, agent: null, q: null })}
        >
          Clear filters
        </Button>
      </div>
    ) : (
      <p className="mt-10 text-ink-2">
        No cards yet. Connect an agent with a key and the cards it writes show up here.
      </p>
    )
  } else if (shown.length === 0) {
    body = <p className="mt-10 text-ink-2">New cards just came in. Show them with the button above.</p>
  } else {
    body = (
      <>
        <MemoryGrid
          memories={shown}
          now={now}
          selectedId={m}
          newIds={newIds}
          hrefFor={(id) => hrefWith({ m: id })}
          heading={q !== undefined ? `Results for “${q}”` : undefined}
        />
        {(status === "CanLoadMore" || status === "LoadingMore") && (
          <div className="mt-8 flex justify-center">
            <Button
              variant="outline"
              onClick={() => loadMore(PAGE_SIZE)}
              disabled={status === "LoadingMore"}
            >
              {status === "LoadingMore" ? "Loading…" : "Load older cards"}
            </Button>
          </div>
        )}
      </>
    )
  }

  const closeCard = () => replace({ m: null })
  const detailProps = {
    detail,
    now,
    hrefFor: (id: string) => hrefWith({ m: id }),
    onClose: closeCard,
    onDeleted: closeCard,
    // The old card leaves the grid; its replacement shows it under "Replaced this card".
    onReplaced: (id: string) => replace({ m: id }),
  }

  return (
    <main className={cn("flex-1", m && "lg:grid lg:grid-cols-[minmax(0,1fr)_420px]")}>
      <section aria-labelledby="catalog-heading" className="min-w-0 px-4 pt-7 pb-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 id="catalog-heading" className="type-h1">
              The team&rsquo;s memory
            </h1>
            <p className="text-ink-2">
              {total === undefined ? " " : `${plural(total, "card", "cards")} your agents wrote. `}
              {total !== undefined && "Every agent reads these before it starts a task."}
            </p>
          </div>
          <div aria-live="polite">
            {fresh.length > 0 && (
              <Button onClick={showFresh}>↑ {plural(fresh.length, "new card", "new cards")}</Button>
            )}
          </div>
        </div>
        <SearchField className="mt-5 w-full sm:max-w-sm xl:hidden" />
        <MemoryFilters
          counts={counts}
          type={type}
          onType={(t) => replace({ type: t ?? null })}
          repo={repo}
          repoOptions={repoOptions}
          onRepo={(r) => replace({ repo: r ?? null })}
          agent={agentKeyId}
          agents={agentOptions}
          onAgent={(a) => replace({ agent: a ?? null })}
        />
        {body}
      </section>

      {m && (
        <aside
          aria-label="Open card"
          className="sticky top-[60px] hidden h-[calc(100dvh-60px)] flex-col overflow-y-auto border-l border-line bg-surface lg:flex"
        >
          {isDesktop && <MemoryDetail key={m} variant="panel" {...detailProps} />}
        </aside>
      )}

      <Sheet open={!isDesktop && m !== undefined} onOpenChange={(open) => !open && closeCard()}>
        <SheetContent>
          {m && <MemoryDetail key={m} variant="sheet" {...detailProps} />}
        </SheetContent>
      </Sheet>
    </main>
  )
}

/** The memories catalog with its detail panel. Needs a Suspense boundary (URL state). */
function MemoriesView() {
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
        <CatalogSkeleton />
      </AuthLoading>
      <Authenticated>
        <Catalog />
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

export { CatalogSkeleton, MemoriesView }
