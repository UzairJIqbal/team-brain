import Link from "next/link"

import { Logo } from "@/components/tb/logo"

export default function Home() {
  return (
    <main className="flex min-h-full flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="flex items-center gap-2.5 font-serif text-[22px]">
        <Logo />
        Team Brain
      </div>
      <p className="text-ink-2">Shared, team-safe memory for AI coding agents.</p>
      <Link
        href="/design-system"
        className="text-[13px] font-medium text-lamp-ink underline underline-offset-4"
      >
        View the design system
      </Link>
    </main>
  )
}
