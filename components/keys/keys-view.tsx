"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useAuth, useOrganization } from "@clerk/nextjs"
import {
  AuthLoading,
  Authenticated,
  Unauthenticated,
  useConvexConnectionState,
  useQuery,
} from "convex/react"

import { api } from "@/convex/_generated/api"
import type { Doc, Id } from "@/convex/_generated/dataModel"
import { shortDate, useNow } from "@/components/memories/time"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"

import { lastUsedLabel, retiresLabel, shortPersonName } from "./format"
import { KeysTable, type KeyRow } from "./keys-table"
import { NewKeyDialog } from "./new-key-dialog"
import { RevokeKeyDialog } from "./revoke-key-dialog"
import { RotateKeyDialog } from "./rotate-key-dialog"

type AgentKey = Pick<
  Doc<"agentKeys">,
  "_id" | "_creationTime" | "label" | "keyPrefix" | "createdBy" | "lastUsedAt" | "revokedAt" | "retireAt" | "savedWhere"
>

const shell = "flex flex-col gap-5 px-4 pt-7 pb-8 sm:px-8"

/** Clerk user id → "Uzair J." for everyone in the active team. */
function useMemberNames() {
  const { memberships } = useOrganization({ memberships: { pageSize: 100 } })
  const data = memberships?.data
  return useMemo(() => {
    if (!data) return null
    const names = new Map<string, string>()
    for (const m of data) {
      const u = m.publicUserData
      if (u?.userId) names.set(u.userId, shortPersonName(u.firstName, u.lastName, u.identifier))
    }
    return names
  }, [data])
}

function Header({ action }: { action?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="type-h1">Agents and keys</h1>
        <p className="mt-1 text-ink-2">
          Each agent gets its own key. Revoke one and only that agent loses access.
        </p>
      </div>
      {action}
    </div>
  )
}

const footnote = (
  <p className="type-small text-ink-3">
    Keys are stored as a SHA-256 hash. Team Brain cannot show a key again after you close the dialog.
  </p>
)

function KeysSkeleton() {
  return (
    <div className={shell} aria-busy aria-label="Loading agent keys">
      <Header />
      <div className="overflow-hidden rounded-panel border bg-card">
        <div className="h-9 border-b bg-secondary" />
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 border-b px-4 py-3 last:border-b-0">
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="hidden h-5 w-28 md:block" />
          </div>
        ))}
      </div>
    </div>
  )
}

function KeyActions({
  agentKey,
  onRotate,
  onRevoke,
}: {
  agentKey: AgentKey
  onRotate: () => void
  onRevoke: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${agentKey.label}`}
            className="text-ink-3 md:-ml-2"
          />
        }
      >
        <span aria-hidden>⋯</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {agentKey.savedWhere && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel className="max-w-64 truncate font-normal">
                Saved in {agentKey.savedWhere}
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        {agentKey.retireAt === undefined && (
          <DropdownMenuItem onClick={onRotate}>Rotate key</DropdownMenuItem>
        )}
        <DropdownMenuItem variant="destructive" onClick={onRevoke}>
          Revoke key
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function KeysPage() {
  const keys = useQuery(api.agentKeys.list)
  const names = useMemberNames()
  const now = useNow()
  const { orgRole } = useAuth()
  const isAdmin = orgRole === "org:admin"
  const [revoking, setRevoking] = useState<{ keyId: Id<"agentKeys">; label: string } | null>(null)
  const [rotating, setRotating] = useState<{ keyId: Id<"agentKeys">; label: string } | null>(null)

  const newKey = (
    <NewKeyDialog
      trigger={(open) => (
        <Button
          onClick={open}
          disabled={!isAdmin}
          title={isAdmin ? undefined : "Only team admins can create keys"}
          className="w-full sm:w-auto"
        >
          + New agent key
        </Button>
      )}
    />
  )

  if (keys === undefined || now === null) return <KeysSkeleton />

  // A rotated-out key whose grace window has passed fails like a revoked one.
  const endedAt = (k: AgentKey) =>
    k.revokedAt ?? (k.retireAt !== undefined && k.retireAt <= now ? k.retireAt : undefined)

  // Active keys newest first, then ended keys by most recent end.
  const sorted = [...keys].sort((a, b) => {
    const ea = endedAt(a)
    const eb = endedAt(b)
    if ((ea === undefined) !== (eb === undefined)) return ea === undefined ? -1 : 1
    return (eb ?? b._creationTime) - (ea ?? a._creationTime)
  })

  const rows: KeyRow[] = sorted.map((k) => {
    const ended = endedAt(k)
    const retiring = ended === undefined && k.retireAt !== undefined
    const used = lastUsedLabel(k.lastUsedAt, now)
    return {
      id: k._id,
      label: k.label,
      prefix: `${k.keyPrefix}…`,
      lastUsed: ended !== undefined ? "Never again" : retiring ? `${used} · ${retiresLabel(k.retireAt!, now)}` : used,
      createdBy: names === null ? "…" : (names.get(k.createdBy) ?? "Former member"),
      revoked:
        ended === undefined
          ? undefined
          : `${k.revokedAt !== undefined ? "Revoked" : "Retired"} ${shortDate(ended, now)}`,
      actions:
        isAdmin && ended === undefined ? (
          <KeyActions
            agentKey={k}
            onRotate={() => setRotating({ keyId: k._id, label: k.label })}
            onRevoke={() => setRevoking({ keyId: k._id, label: k.label })}
          />
        ) : undefined,
    }
  })

  return (
    <div className={shell}>
      <Header action={newKey} />
      {rows.length === 0 ? (
        <div className="flex flex-col items-start gap-1 rounded-panel border bg-card px-4 py-6">
          <p className="font-medium">No agent keys yet.</p>
          <p className="text-ink-2">
            {isAdmin
              ? "Create one for each agent that should read and write your team's memory."
              : "Ask a team admin to create one for each agent."}
          </p>
        </div>
      ) : (
        <KeysTable rows={rows} />
      )}
      {footnote}
      {rotating && (
        <RotateKeyDialog keyId={rotating.keyId} label={rotating.label} onClose={() => setRotating(null)} />
      )}
      {revoking && (
        <RevokeKeyDialog
          keyId={revoking.keyId}
          label={revoking.label}
          open
          onOpenChange={(open) => !open && setRevoking(null)}
        />
      )}
    </div>
  )
}

/** /keys: every agent key in the team, with create and revoke for admins. */
function KeysView() {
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
        <KeysSkeleton />
      </AuthLoading>
      <Authenticated>
        <KeysPage />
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

export { KeysSkeleton, KeysView }
