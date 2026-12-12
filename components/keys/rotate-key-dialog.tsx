"use client"

import * as React from "react"
import { useAction } from "convex/react"
import { ConvexError } from "convex/values"

import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

import { RevealStep, type Created } from "./new-key-dialog"

/**
 * Confirms "Rotate key", then shows the new key once. The old key keeps
 * working for 24 hours. While the new key is on screen only "I saved the key"
 * closes the dialog.
 */
function RotateKeyDialog({
  keyId,
  label,
  onClose,
}: {
  keyId: Id<"agentKeys">
  label: string
  onClose: () => void
}) {
  const rotate = useAction(api.agentKeys.rotate)
  const [created, setCreated] = React.useState<Created | null>(null)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function confirm() {
    setPending(true)
    setError(null)
    try {
      const { keyId: newKeyId, rawKey } = await rotate({ keyId })
      setCreated({ label, rawKey, keyId: newKeyId })
    } catch (err) {
      setError(err instanceof ConvexError ? String(err.data) : "Couldn't rotate the key. Try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !pending && created === null) onClose()
      }}
      disablePointerDismissal={created !== null}
    >
      <DialogContent showCloseButton={false}>
        {created ? (
          <RevealStep created={created} onDone={onClose} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Rotate {label}?</DialogTitle>
              <DialogDescription>
                You get a new key for this agent. The old key keeps working for 24 hours, so you
                can update the agent without downtime, then it stops.
              </DialogDescription>
            </DialogHeader>
            {error && (
              <p role="alert" className="px-5 pt-3 type-small text-destructive">
                {error}
              </p>
            )}
            <DialogFooter className="mt-4">
              <Button variant="outline" onClick={onClose} disabled={pending}>
                Cancel
              </Button>
              <Button onClick={confirm} disabled={pending}>
                {pending ? "Rotating…" : "Rotate key"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export { RotateKeyDialog }
