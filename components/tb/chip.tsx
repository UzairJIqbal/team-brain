import * as React from "react"
import { cn } from "cn"
import { XIcon } from "lucide-react"

/**
 * Neutral 24px chip for provenance and active filters. Set `mono` for
 * technical values (repos, commits, sessions). Pass `onRemove` from a
 * client component to show a remove button.
 */
function Chip({
  mono = false,
  onRemove,
  removeLabel = "Remove",
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & {
  mono?: boolean
  onRemove?: () => void
  removeLabel?: string
}) {
  return (
    <span
      data-slot="chip"
      className={cn(
        "inline-flex h-6 max-w-full shrink-0 items-center gap-1.5 rounded-[5px] border bg-card px-2 text-xs whitespace-nowrap text-ink-2",
        mono && "font-mono",
        className
      )}
      {...props}
    >
      <span className="truncate">{children}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="-mr-1 grid size-4 place-items-center rounded-sm text-ink-2 hover:bg-muted hover:text-foreground"
        >
          <XIcon className="size-3" />
        </button>
      )}
    </span>
  )
}

export { Chip }
