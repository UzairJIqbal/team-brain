import { cn } from "cn"

/** A keyboard key, e.g. ⌘K in the search field. */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "inline-flex h-5 items-center rounded-chip border border-b-2 border-input bg-secondary px-[5px] font-mono text-[11px] leading-none text-ink-2",
        className
      )}
      {...props}
    />
  )
}

export { Kbd }
