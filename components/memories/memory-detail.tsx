"use client"

import { useId, useState } from "react"
import Link from "next/link"
import { useMutation, usePaginatedQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { ConvexError } from "convex/values"
import { XIcon } from "lucide-react"
import { cn } from "cn"

import { api } from "@/convex/_generated/api"
import { AgentLabel, AgentMark } from "@/components/tb/agent"
import { agentKindFromLabel, agentShortName } from "@/components/tb/agent-label"
import { SupersededCard } from "@/components/tb/memory-card"
import { MEMORY_TYPES, memoryTypeMeta, type MemoryType } from "@/components/tb/memory-type"
import { MemoryTypeBadge } from "@/components/tb/memory-type-badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"

import { ago, shortDate } from "./time"

export type Detail = NonNullable<FunctionReturnType<typeof api.memories.detail>>

// Same caps as convex/lib/validators.ts LIMITS.
const TITLE_MAX = 200
const BODY_MAX = 4000

type Variant = "panel" | "sheet"

function errorText(err: unknown) {
  return err instanceof ConvexError ? String(err.data) : "Couldn't save the card. Try again."
}

function EditForm({
  detail,
  onDone,
  onDeleted,
}: {
  detail: Detail
  onDone: () => void
  onDeleted: () => void
}) {
  const id = useId()
  const m = detail.memory
  const update = useMutation(api.memories.update)
  const remove = useMutation(api.memories.remove)
  const [type, setType] = useState<MemoryType>(m.type)
  const [title, setTitle] = useState(m.title)
  const [body, setBody] = useState(m.body)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string>()
  const [confirming, setConfirming] = useState(false)

  const titleError = !title.trim()
    ? "Add a title: one line naming what was learned."
    : title.trim().length > TITLE_MAX
      ? `Keep the title under ${TITLE_MAX} characters.`
      : undefined
  const bodyError = !body.trim()
    ? "Add a body: what happened and why it matters."
    : body.trim().length > BODY_MAX
      ? `Keep the body under ${BODY_MAX} characters.`
      : undefined

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (titleError || bodyError) return
    setBusy(true)
    setFormError(undefined)
    try {
      await update({ id: m._id, type, title, body })
      onDone()
    } catch (err) {
      setFormError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    setBusy(true)
    try {
      await remove({ id: m._id })
      onDeleted()
    } catch (err) {
      setFormError(errorText(err))
      setBusy(false)
    }
  }

  const label = "mb-1.5 block text-[13px] leading-[18px] font-medium"
  const fieldError = "mt-1.5 type-xs text-destructive"

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor={`${id}-type`} className={label}>
          Type
        </label>
        <select
          id={`${id}-type`}
          value={type}
          onChange={(e) => setType(e.target.value as MemoryType)}
          className="h-[34px] w-full rounded-control border border-input bg-card px-2 text-sm text-foreground [&_option]:bg-surface"
        >
          {MEMORY_TYPES.map((t) => (
            <option key={t} value={t}>
              {memoryTypeMeta[t].label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-title`} className={label}>
          Title
        </label>
        <Input
          id={`${id}-title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={titleError ? true : undefined}
          aria-describedby={titleError ? `${id}-title-error` : undefined}
        />
        {titleError && (
          <p id={`${id}-title-error`} className={fieldError}>
            {titleError}
          </p>
        )}
      </div>
      <div>
        <label htmlFor={`${id}-body`} className={label}>
          Body
        </label>
        <textarea
          id={`${id}-body`}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={7}
          aria-invalid={bodyError ? true : undefined}
          aria-describedby={bodyError ? `${id}-body-error` : undefined}
          className="w-full rounded-control border border-input bg-card px-2.5 py-2 text-sm text-foreground aria-invalid:border-destructive"
        />
        {bodyError && (
          <p id={`${id}-body-error`} className={fieldError}>
            {bodyError}
          </p>
        )}
      </div>
      <p className="type-xs text-ink-3">
        Who wrote it, the repo, commit, session and files stay as the agent recorded them.
      </p>
      {formError && (
        <p role="alert" className="type-small text-destructive">
          {formError}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={busy || !!titleError || !!bodyError}>
          Save
        </Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={busy}>
          Cancel
        </Button>
        {!confirming && (
          <Button
            type="button"
            variant="ghost"
            className="ml-auto text-destructive hover:text-destructive"
            onClick={() => setConfirming(true)}
            disabled={busy}
          >
            Delete card
          </Button>
        )}
      </div>
      {confirming && (
        <div
          role="alertdialog"
          aria-labelledby={`${id}-confirm`}
          className="flex flex-col gap-3 rounded-panel border border-destructive/50 p-3"
        >
          <p id={`${id}-confirm`} className="type-small">
            Delete this card? Agents will stop seeing it.
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="destructive" size="sm" onClick={confirmDelete} disabled={busy}>
              Delete
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(false)} disabled={busy}>
              Keep
            </Button>
          </div>
        </div>
      )}
    </form>
  )
}

const PICKER_SIZE = 8

/**
 * Lets a person retire the open card by choosing the card that replaces it.
 * Lists active cards (searchable) from the same query as the catalog.
 */
function ReplacePicker({
  detail,
  onDone,
  onReplaced,
}: {
  detail: Detail
  onDone: () => void
  onReplaced: (newId: string) => void
}) {
  const id = useId()
  const m = detail.memory
  const markReplaced = useMutation(api.memoryReplace.markReplaced)
  const [search, setSearch] = useState("")
  const [chosen, setChosen] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string>()
  const { results, status } = usePaginatedQuery(
    api.memories.list,
    { search: search.trim() || undefined },
    { initialNumItems: PICKER_SIZE + 1 },
  )
  const options = results.filter((r) => r._id !== m._id).slice(0, PICKER_SIZE)

  async function confirm() {
    if (!chosen) return
    setBusy(true)
    setFormError(undefined)
    try {
      await markReplaced({ id: m._id, replacedById: chosen as typeof m._id })
      onReplaced(chosen)
    } catch (err) {
      setFormError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="flex flex-col gap-3">
      <h3 id={`${id}-heading`} className="type-h3">
        Which card replaces this one?
      </h3>
      <Input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search cards"
        aria-label="Search for the replacement card"
      />
      <fieldset className="flex flex-col gap-2" disabled={busy}>
        <legend className="sr-only">Replacement card</legend>
        {status === "LoadingFirstPage" ? (
          <Skeleton className="h-16 w-full" />
        ) : options.length === 0 ? (
          <p className="type-small text-ink-3">No other active cards match.</p>
        ) : (
          options.map((o) => (
            <label
              key={o._id}
              className="flex cursor-pointer items-start gap-2.5 rounded-control border border-line px-3 py-2 has-checked:border-lamp"
            >
              <input
                type="radio"
                name={`${id}-replacement`}
                value={o._id}
                checked={chosen === o._id}
                onChange={() => setChosen(o._id)}
                className="mt-1"
              />
              <span className="flex min-w-0 flex-col gap-1">
                <MemoryTypeBadge type={o.type} className="self-start" />
                <span className="type-small wrap-break-word">{o.title}</span>
              </span>
            </label>
          ))
        )}
      </fieldset>
      {formError && (
        <p role="alert" className="type-small text-destructive">
          {formError}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button type="button" onClick={confirm} disabled={busy || !chosen}>
          Mark as replaced
        </Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={busy}>
          Cancel
        </Button>
      </div>
    </section>
  )
}

function Details({
  detail,
  now,
  hrefFor,
}: {
  detail: Detail
  now: number | null
  hrefFor: (id: string) => string
}) {
  const m = detail.memory
  const rows: [string, React.ReactNode][] = [
    [
      "Written by",
      <AgentLabel
        key="a"
        kind={agentKindFromLabel(m.agentLabel)}
        label={m.agentLabel}
        className="text-foreground"
      />,
    ],
  ]
  if (m.repo) rows.push(["Repo", <span key="r" className="font-mono">{m.repo}</span>])
  if (m.commitSha) rows.push(["Commit", <span key="c" className="font-mono">{m.commitSha}</span>])
  if (m.sessionId) rows.push(["Session", <span key="s" className="font-mono">{m.sessionId}</span>])
  if (m.files.length > 0) {
    rows.push([
      "Files",
      <span key="f" className="flex flex-col font-mono">
        {m.files.map((f) => (
          <span key={f}>{f}</span>
        ))}
      </span>,
    ])
  }
  if (m.tags.length > 0) rows.push(["Tags", <span key="t">{m.tags.join(", ")}</span>])

  const recalls = detail.recalls
  const recallCount = recalls.capped ? "100+" : String(recalls.count)

  return (
    <>
      <dl className="grid grid-cols-[90px_1fr] gap-x-3 gap-y-2.5 text-[13px] leading-[18px]">
        {rows.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-ink-3">{term}</dt>
            <dd className="min-w-0 wrap-break-word">{value}</dd>
          </div>
        ))}
      </dl>

      {detail.replaced.length > 0 && (
        <section aria-labelledby="replaced-heading">
          <h3 id="replaced-heading" className="type-h3">
            Replaced this card
          </h3>
          <ul className="mt-3 flex flex-col gap-4 pb-2">
            {detail.replaced.map((old) => (
              <li key={old._id}>
                <Link
                  href={hrefFor(old._id)}
                  scroll={false}
                  aria-label={`Open the replaced card: ${old.title}`}
                  className="block rounded-card"
                >
                  <SupersededCard
                    type={old.type}
                    title={old.title}
                    byline={`${now === null ? "" : shortDate(old._creationTime, now)}, by ${agentShortName(old.agentLabel)}`}
                    className="-rotate-[2.2deg] opacity-55 grayscale-60"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="recalls-heading" className="flex flex-col gap-2">
        <h3 id="recalls-heading" className="type-h3">
          {recalls.count === 0
            ? "Not recalled yet."
            : `Recalled ${recallCount} ${recalls.count === 1 ? "time" : "times"}`}
        </h3>
        {recalls.latest.length > 0 && (
          <ul className="flex flex-col gap-2 type-small">
            {recalls.latest.map((r) => (
              <li key={r._id} className="flex items-center justify-between gap-3">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-ink-2">
                  <AgentMark kind={agentKindFromLabel(r.agentLabel)} />
                  <span className="truncate">
                    {agentShortName(r.agentLabel)}, &ldquo;{r.query}&rdquo;
                  </span>
                </span>
                <span className="shrink-0 font-mono text-xs text-ink-3">
                  {now === null ? "" : ago(r._creationTime, now)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/**
 * The open card: type, title, body, provenance, the cards it replaced and who
 * recalled it. Edit swaps in a form. Used by the desktop aside and the sheet.
 */
function MemoryDetail({
  detail,
  variant,
  now,
  hrefFor,
  onClose,
  onDeleted,
  onReplaced,
}: {
  detail: Detail | null | undefined
  variant: Variant
  now: number | null
  hrefFor: (id: string) => string
  onClose: () => void
  onDeleted: () => void
  onReplaced: (newId: string) => void
}) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pickingId, setPickingId] = useState<string | null>(null)

  if (detail === undefined) {
    return (
      <div className={cn("flex flex-col gap-4", variant === "panel" ? "p-6" : "px-5 pt-14 pb-6")}>
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    )
  }

  if (detail === null) {
    const message = "This card isn't in this team. It may have been deleted."
    return variant === "panel" ? (
      <div className="flex items-start justify-between gap-3 p-6">
        <p className="text-ink-2">{message}</p>
        <Button variant="outline" size="icon-sm" onClick={onClose} aria-label="Close">
          <XIcon />
        </Button>
      </div>
    ) : (
      <div className="px-5 pt-14 pb-6">
        <SheetTitle className="type-h3 font-sans">Card not found</SheetTitle>
        <SheetDescription className="mt-2 text-ink-2">{message}</SheetDescription>
      </div>
    )
  }

  const m = detail.memory
  const editing = editingId === m._id
  const picking = pickingId === m._id
  const editButton = !editing && !picking && (
    <span className="flex gap-2">
      {m.supersededBy === undefined && (
        <Button variant="outline" size="sm" onClick={() => setPickingId(m._id)}>
          Mark as replaced
        </Button>
      )}
      <Button variant="outline" size="sm" onClick={() => setEditingId(m._id)}>
        Edit
      </Button>
    </span>
  )

  const superseded = m.supersededBy !== undefined && (
    <p className="rounded-control border border-line bg-raised px-3 py-2 type-small text-ink-2">
      Superseded. Agents no longer recall this card.
      {detail.replacedBy && (
        <>
          {" "}
          Replaced by{" "}
          <Link
            href={hrefFor(detail.replacedBy._id)}
            scroll={false}
            className="text-lamp-ink underline-offset-4 hover:underline"
          >
            {detail.replacedBy.title}
          </Link>
        </>
      )}
    </p>
  )

  const content = editing ? (
    <EditForm
      key={m._id}
      detail={detail}
      onDone={() => setEditingId(null)}
      onDeleted={() => {
        setEditingId(null)
        onDeleted()
      }}
    />
  ) : (
    <>
      {superseded}
      {picking && (
        <ReplacePicker
          key={m._id}
          detail={detail}
          onDone={() => setPickingId(null)}
          onReplaced={(newId) => {
            setPickingId(null)
            onReplaced(newId)
          }}
        />
      )}
      <Details detail={detail} now={now} hrefFor={hrefFor} />
    </>
  )

  if (variant === "sheet") {
    return (
      <>
        <SheetHeader>
          <MemoryTypeBadge type={m.type} />
          <span className="ml-auto">{editButton}</span>
        </SheetHeader>
        <div className="flex flex-col gap-5 overflow-y-auto px-5 pt-1 pb-6">
          <div className="flex flex-col gap-2">
            <SheetTitle>{editing ? "Edit card" : m.title}</SheetTitle>
            {!editing && (
              <SheetDescription className="whitespace-pre-line text-ink-2">{m.body}</SheetDescription>
            )}
          </div>
          {content}
        </div>
      </>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      <div className="flex items-center justify-between gap-3">
        <MemoryTypeBadge type={m.type} />
        <span className="flex gap-2">
          {editButton}
          <Button variant="outline" size="icon-sm" onClick={onClose} aria-label="Close card">
            <XIcon />
          </Button>
        </span>
      </div>
      <h2 className="type-h2 wrap-break-word">{editing ? "Edit card" : m.title}</h2>
      {!editing && <p className="whitespace-pre-line text-ink-2">{m.body}</p>}
      {content}
    </div>
  )
}

export { MemoryDetail }
