import { cn } from "cn"

/** Amber dot with a soft halo. The lamp here means "live". */
function LiveIndicator({
  children = "Live",
  className,
}: {
  children?: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-[13px] font-medium text-lamp-ink",
        className
      )}
    >
      <span
        aria-hidden
        className="size-2 rounded-full bg-lamp ring-4 ring-lamp-tint"
      />
      {children}
    </span>
  )
}

export { LiveIndicator }
