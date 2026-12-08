import Link from "next/link"
import { cn } from "cn"

import { Logo } from "@/components/tb/logo"
import { buttonVariants } from "@/components/ui/button"

export const landingLinks = {
  howItWorks: "#how-it-works",
  eval: "#eval",
  // No docs page yet; point at the steps until there is one.
  docs: "#how-it-works",
  github: "https://github.com/UzairJIqbal/team-brain",
  signIn: "/sign-in",
  signUp: "/sign-up",
} as const

const navItem = "font-medium text-ink-2 transition-colors hover:text-foreground"

/** Public top nav: brand, section links, Sign in and the one amber action. */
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
        <a href={landingLinks.docs} className={navItem}>
          Docs
        </a>
        <a href={landingLinks.github} rel="noreferrer" className={navItem}>
          GitHub
        </a>
      </nav>
      <Link href={landingLinks.signIn} className={cn(navItem, "ml-auto")}>
        Sign in
      </Link>
      {/* Smaller below sm so Sign in still fits beside it on phones. */}
      <Link
        href={landingLinks.signUp}
        className={cn(buttonVariants({ size: "sm" }), "sm:h-8 sm:px-3 sm:text-sm")}
      >
        Create a team brain
      </Link>
    </header>
  )
}

export { SiteNav }
