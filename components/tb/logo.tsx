import { cn } from "cn"

function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 22 22"
      aria-hidden
      className={cn("size-[22px] shrink-0", className)}
    >
      <rect width="22" height="22" rx="6" className="fill-lamp" />
      <rect x="5" y="5" width="6" height="12" rx="2" className="fill-on-lamp" />
      <rect x="12" y="5" width="5" height="7" rx="2" className="fill-on-lamp opacity-50" />
    </svg>
  )
}

export { Logo }
