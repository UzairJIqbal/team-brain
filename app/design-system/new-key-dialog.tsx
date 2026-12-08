"use client"

import * as React from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

// A made-up key for the specimen. Real keys are shown once by the keys screen.
const SAMPLE_KEY = "tb_live_c0PeR8vXn2LqT6wY4hJm9sKd3FbZ"

/** The "Copy your new key" modal from screen 06. */
function NewKeyDialog() {
  const [copied, setCopied] = React.useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(SAMPLE_KEY)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <Dialog onOpenChange={() => setCopied(false)}>
      <DialogTrigger render={<Button />}>+ New agent key</DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Copy your new key</DialogTitle>
          <DialogDescription>
            Key for <b className="font-semibold text-foreground">Grok Build on Sara&apos;s laptop</b> is
            ready.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 px-5 py-4">
          <div className="flex items-center gap-2 rounded-control border border-input bg-card py-2.5 pr-2.5 pl-3">
            <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{SAMPLE_KEY}</span>
            <Button variant="accent" size="sm" onClick={copy}>
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <Alert variant="warning" className="grid-cols-[auto_1fr] gap-x-2.5">
            <b aria-hidden>!</b>
            <AlertDescription>
              Save it now in your password manager or the agent&apos;s config. You won&apos;t be
              able to see it again.
            </AlertDescription>
          </Alert>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="saved-where" className="type-small font-medium">
              Where did you save it?{" "}
              <span className="font-normal text-ink-3">Optional, only for your team</span>
            </label>
            <Input id="saved-where" placeholder={'e.g. 1Password, "Team Brain keys" vault'} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline">Connect this agent</Button>
          <Button>I saved the key</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export { NewKeyDialog }
