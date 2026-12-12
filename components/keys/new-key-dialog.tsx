"use client"

import * as React from "react"
import { useAction, useMutation } from "convex/react"
import { ConvexError } from "convex/values"

import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { AgentLabel, type AgentKind } from "@/components/tb/agent"
import { agentKindFromLabel, agentKindName } from "@/components/tb/agent-label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

// Same caps as convex/lib/validators.ts LIMITS.
const LABEL_MAX = 100
const SAVED_WHERE_MAX = 100

const clients: { kind: AgentKind; name: string }[] = [
  { kind: "claude_code", name: agentKindName.claude_code },
  { kind: "codex", name: agentKindName.codex },
  { kind: "grok_build", name: "Grok Build (was Cursor)" },
  { kind: "other", name: "Other" },
]

const field = "flex flex-col gap-1.5"
const fieldLabel = "type-small font-medium"
const select =
  "h-[34px] w-full rounded-control border border-input bg-card px-2 text-sm text-foreground [&_option]:bg-surface"

function errorText(err: unknown, fallback: string) {
  return err instanceof ConvexError ? String(err.data) : fallback
}

export type Created = { label: string; rawKey: string; keyId: Id<"agentKeys"> }

/** Step 1: name the agent. Builds "Claude Code on Uzair's Mac" so the mark comes out right. */
function NameStep({ onCreated, onCancel }: { onCreated: (c: Created) => void; onCancel: () => void }) {
  const create = useAction(api.agentKeys.create)
  const id = React.useId()
  const [kind, setKind] = React.useState<AgentKind>("claude_code")
  const [machine, setMachine] = React.useState("")
  const [custom, setCustom] = React.useState("")
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const label = (
    kind === "other"
      ? custom
      : machine.trim()
        ? `${agentKindName[kind]} on ${machine.trim()}`
        : ""
  ).trim()
  const tooLong = label.length > LABEL_MAX

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!label || tooLong || pending) return
    setPending(true)
    setError(null)
    try {
      const { keyId, rawKey } = await create({ label })
      onCreated({ label, rawKey, keyId })
    } catch (err) {
      setError(errorText(err, "Couldn't create the key. Try again."))
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>New agent key</DialogTitle>
        <DialogDescription>
          One key per agent, so you can revoke one without touching the others.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3 px-5 py-4">
        <div className={field}>
          <label htmlFor={`${id}-kind`} className={fieldLabel}>
            Agent
          </label>
          <select
            id={`${id}-kind`}
            value={kind}
            onChange={(e) => setKind(e.target.value as AgentKind)}
            className={select}
          >
            {clients.map((c) => (
              <option key={c.kind} value={c.kind}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        {kind === "other" ? (
          <div className={field}>
            <label htmlFor={`${id}-label`} className={fieldLabel}>
              Name
            </label>
            <Input
              id={`${id}-label`}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="e.g. Release bot on build server"
              aria-invalid={tooLong || undefined}
              autoFocus
            />
          </div>
        ) : (
          <div className={field}>
            <label htmlFor={`${id}-machine`} className={fieldLabel}>
              Runs on
            </label>
            <Input
              id={`${id}-machine`}
              value={machine}
              onChange={(e) => setMachine(e.target.value)}
              placeholder="e.g. Uzair's Mac, CI runner"
              aria-invalid={tooLong || undefined}
              autoFocus
            />
          </div>
        )}
        <div className="flex min-h-6 items-center gap-2 type-small text-ink-3">
          {label ? (
            <>
              Shows as
              <AgentLabel kind={agentKindFromLabel(label)} label={label} className="text-foreground" />
            </>
          ) : (
            "Name it after the agent and the machine it runs on."
          )}
        </div>
        {tooLong && (
          <p role="alert" className="type-small text-destructive">
            Keep the name under {LABEL_MAX} characters.
          </p>
        )}
        {error && (
          <p role="alert" className="type-small text-destructive">
            {error}
          </p>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={!label || tooLong || pending}>
          {pending ? "Creating key…" : "Create key"}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Step 2: screen 06. The raw key is shown here once and never again. */
function RevealStep({ created, onDone }: { created: Created; onDone: () => void }) {
  const setSavedWhere = useMutation(api.agentKeys.setSavedWhere)
  const id = React.useId()
  const [copied, setCopied] = React.useState(false)
  const [savedWhere, setSavedWhereValue] = React.useState("")
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(created.rawKey)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  async function done() {
    const note = savedWhere.trim()
    if (note.length > SAVED_WHERE_MAX) return
    if (note) {
      setPending(true)
      setError(null)
      try {
        await setSavedWhere({ keyId: created.keyId, savedWhere: note })
      } catch (err) {
        setError(errorText(err, "Couldn't save the note. Try again, or leave it empty."))
        setPending(false)
        return
      }
    }
    onDone()
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Copy your new key</DialogTitle>
        <DialogDescription>
          Key for <b className="font-semibold text-foreground">{created.label}</b> is ready.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3 px-5 py-4">
        <div className="flex items-center gap-2 rounded-control border border-input bg-card py-2.5 pr-2.5 pl-3">
          <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{created.rawKey}</span>
          <Button variant="accent" size="sm" onClick={copy}>
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
        <Alert variant="warning" className="grid-cols-[auto_1fr] gap-x-2.5">
          <b aria-hidden>!</b>
          <AlertDescription>
            Save it now in your password manager or the agent&apos;s config. You won&apos;t be able
            to see it again.
          </AlertDescription>
        </Alert>
        <div className={field}>
          <label htmlFor={`${id}-saved-where`} className={fieldLabel}>
            Where did you save it?{" "}
            <span className="font-normal text-ink-3">Optional, only for your team</span>
          </label>
          <Input
            id={`${id}-saved-where`}
            value={savedWhere}
            onChange={(e) => setSavedWhereValue(e.target.value)}
            placeholder={'e.g. 1Password, "Team Brain keys" vault'}
            aria-invalid={savedWhere.trim().length > SAVED_WHERE_MAX || undefined}
          />
          {savedWhere.trim().length > SAVED_WHERE_MAX && (
            <p role="alert" className="type-small text-destructive">
              Keep the note under {SAVED_WHERE_MAX} characters.
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className="type-small text-destructive">
            {error}
          </p>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" disabled title="Coming soon">
          Connect this agent
        </Button>
        <Button onClick={done} disabled={pending}>
          {pending ? "Saving…" : "I saved the key"}
        </Button>
      </DialogFooter>
    </>
  )
}

/**
 * "+ New agent key": name the agent, create the key, then show it once.
 * While the key is on screen only "I saved the key" closes the dialog, so an
 * outside click or Esc can't lose it.
 */
function NewKeyDialog({ trigger }: { trigger: (open: () => void) => React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  const [created, setCreated] = React.useState<Created | null>(null)

  function close() {
    setOpen(false)
    setCreated(null)
  }

  return (
    <>
      {trigger(() => setOpen(true))}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next) setOpen(true)
          else if (created === null) close()
        }}
        disablePointerDismissal={created !== null}
      >
        <DialogContent showCloseButton={false}>
          {created ? (
            <RevealStep created={created} onDone={close} />
          ) : (
            <NameStep onCreated={setCreated} onCancel={close} />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

export { NewKeyDialog, RevealStep }
