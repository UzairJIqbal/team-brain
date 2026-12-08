"use client"

import * as React from "react"

import { Chip } from "@/components/tb/chip"
import { Button } from "@/components/ui/button"

/** Demo of an active filter chip that can be removed and restored. */
function RemovableRepoChip() {
  const [shown, setShown] = React.useState(true)

  if (!shown) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setShown(true)}>
        Restore filter
      </Button>
    )
  }

  return (
    <Chip onRemove={() => setShown(false)} removeLabel="Remove repo filter">
      Repo <b className="font-mono font-medium text-foreground">acme/web</b>
    </Chip>
  )
}

export { RemovableRepoChip }
