import * as React from "react"
import { cn } from "cn"

import { AgentLabel } from "@/components/tb/agent"
import { agentKindFromLabel } from "@/components/tb/agent-label"
import { Badge } from "@/components/ui/badge"

export type KeyRow = {
  id: string
  label: string
  /** Visible part of the key, e.g. "tb_live_9fK2…". */
  prefix: string
  lastUsed: string
  createdBy: string
  /** "Revoked Dec 6" once revoked. */
  revoked?: string
  /** The ⋯ menu, for active keys the viewer may manage. */
  actions?: React.ReactNode
}

// tb.css .kcols: 1.4fr 1fr 1fr 1fr 40px with a 12px gap. Below md each row
// stacks: agent and ⋯ on top, key · last used · creator underneath.
const cols = "md:grid-cols-[1.4fr_1fr_1fr_1fr_40px] md:gap-x-3"

/** The agents and keys table from screen 05. Presentational: rows come in ready to show. */
function KeysTable({ rows, className }: { rows: KeyRow[]; className?: string }) {
  return (
    <div
      role="table"
      aria-label="Agent keys"
      className={cn("overflow-hidden rounded-panel border bg-card tabular-nums", className)}
    >
      <div role="rowgroup" className="hidden md:block">
        <div
          role="row"
          className={cn("grid border-b bg-secondary px-4 py-2 text-xs leading-5 font-medium text-ink-3", cols)}
        >
          <span role="columnheader">Agent</span>
          <span role="columnheader">Key</span>
          <span role="columnheader">Last used</span>
          <span role="columnheader">Created by</span>
          <span role="columnheader">
            <span className="sr-only">Actions</span>
          </span>
        </div>
      </div>
      <div role="rowgroup">
        {rows.map((row) => (
          <div
            key={row.id}
            role="row"
            className={cn(
              "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-b px-4 py-3 leading-5 last:border-b-0",
              cols,
              row.revoked && "text-ink-3"
            )}
          >
            <span role="cell" className="min-w-0">
              <AgentLabel
                kind={agentKindFromLabel(row.label)}
                label={row.label}
                revoked={Boolean(row.revoked)}
                className={cn("max-w-full", row.revoked ? "text-ink-3" : "text-foreground")}
              />
            </span>
            <div className="col-span-full row-start-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 md:contents">
              <span role="cell" className="truncate type-data text-[13px]">
                {row.prefix}
              </span>
              <span role="cell" className="type-small">
                {row.lastUsed}
              </span>
              <span role="cell" className="min-w-0 truncate type-small">
                {row.revoked ? (
                  <Badge variant="neutral">{row.revoked}</Badge>
                ) : (
                  <span className="text-ink-2">{row.createdBy}</span>
                )}
              </span>
            </div>
            <span role="cell" className="col-start-2 row-start-1 -my-1 flex md:col-start-auto md:row-start-auto">
              {row.actions}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export { KeysTable }
