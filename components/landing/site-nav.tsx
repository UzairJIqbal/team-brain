import { Suspense } from "react"
import Link from "next/link"
import { Show, UserButton } from "@clerk/nextjs"
import { cn } from "cn"

import { Logo } from "@/components/tb/logo"
import { buttonVariants } from "@/components/ui/button"

export const landingLinks = {
  howItWorks: "#how-it-works",
  eval: "#eval",
  // No docs site yet; the README is the docs.
  docs: "https://github.com/UzairJIqbal/team-brain#readme",
  report: "https://github.com/UzairJIqbal/team-brain/blob/main/eval/runs/2026-12-13-sonnet-5-5.md",
  github: "https://github.com/UzairJIqbal/team-brain",
  signIn: "/sign-in",
  signUp: "/sign-up",
} as const

const navItem = "font-medium text-ink-2 transition-colors hover:text-foreground"

/** Public top nav: brand, section links, and Sign in plus the amber action (or the user menu once signed in). */
function SiteNav() {
  return (
    <header className="flex h-18 items-center gap-2.5 whitespace-nowrap sm:gap-4 md:gap-7">
      <Link
        href="/"
        className="flex shrink-0 items-center gap-2 font-serif text-[20px] leading-none text-foreground sm:gap-2.5 sm:text-[24px]"
      >
        <Logo />
        Team Brain
      </Link>
      <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
        <a href={landingLinks.howItWorks} className={navItem}>
          How it works
        </a>
        <a href={landingLinks.eval} className={navItem}>
          Eval
        </a>
        <a href={landingLinks.docs} rel="noreferrer" className={navItem}>
          Docs
        </a>
        <a href={landingLinks.github} rel="noreferrer" className={navItem}>
          GitHub
        </a>
      </nav>
      <div className="ml-auto flex items-center gap-2.5 sm:gap-4 md:gap-7">
        {/* Show reads the request; cacheComponents needs it inside Suspense. */}
        <Suspense>
          <Show when="signed-out">
            <Link href={landingLinks.signIn} className={navItem}>
              Sign in
            </Link>
            {/* Smaller below sm so Sign in still fits beside it on phones. */}
            <Link
              href={landingLinks.signUp}
              className={cn(buttonVariants({ size: "sm" }), "sm:h-8 sm:px-3 sm:text-sm")}
            >
              Create a team brain
            </Link>
          </Show>
          <Show when="signed-in">
            <Link href="/memories" className={navItem}>
              Open dashboard
            </Link>
            <UserButton />
          </Show>
        </Suspense>
      </div>
    </header>
  )
}

export { SiteNav }
