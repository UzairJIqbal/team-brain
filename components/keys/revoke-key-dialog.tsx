"use client"

import * as React from "react"
import { useMutation } from "convex/react"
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

/** Confirms "Revoke key". The row turns revoked on its own once the list query updates. */
function RevokeKeyDialog({
  keyId,
  label,
  open,
  onOpenChange,
}: {
  keyId: Id<"agentKeys">
  label: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const revoke = useMutation(api.agentKeys.revoke)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function confirm() {
    setPending(true)
    setError(null)
    try {
      await revoke({ keyId })
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof ConvexError ? String(err.data) : "Couldn't revoke the key. Try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) {
          setError(null)
          onOpenChange(next)
        }
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Revoke {label}?</DialogTitle>
          <DialogDescription>
            This agent loses access on its next call. Other agents keep working. Cards it wrote
            stay.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="px-5 pt-3 type-small text-destructive">
            {error}
          </p>
        )}
        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Keep key
          </Button>
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {pending ? "Revoking…" : "Revoke key"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export { RevokeKeyDialog }
