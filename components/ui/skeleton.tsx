import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("rounded-chip bg-secondary", className)}
      {...props}
    />
  )
}

export { Skeleton }
