import { cn } from "cn"

/** Serif italic label that groups cards by day, e.g. "Today" or "Yesterday". */
function DayLabel({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <h3 data-slot="day-label" className={cn("type-day", className)}>
      {children}
    </h3>
  )
}

export { DayLabel }
