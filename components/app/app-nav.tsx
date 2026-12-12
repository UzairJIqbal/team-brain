"use client"

import { Suspense } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { OrganizationSwitcher, UserButton } from "@clerk/nextjs"
import { useConvexConnectionState } from "convex/react"
import { cn } from "cn"

import { SearchField } from "@/components/memories/search-field"
import { LiveIndicator } from "@/components/tb/live-indicator"
import { Logo } from "@/components/tb/logo"

const tab = "flex h-full shrink-0 items-center border-b-2 px-3 font-medium whitespace-nowrap"

// Tabs without an href are pages that don't exist yet. They stay visible but
// inert, so nothing 404s.
const tabs: { name: string; href?: string }[] = [
  { name: "Memories", href: "/memories" },
  { name: "Recall", href: "/recall" },
  { name: "Agents and keys", href: "/keys" },
  { name: "Connect", href: "/connect" },
  { name: "Eval", href: "/eval" },
]

/** "Live" while Convex is connected; "Reconnecting" once a live link drops. */
function ConnectionStatus() {
  const { isWebSocketConnected, hasEverConnected } = useConvexConnectionState()
  if (hasEverConnected && !isWebSocketConnected) {
    return (
      <span className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-3">
        <span aria-hidden className="size-2 rounded-full bg-ink-3" />
        Reconnecting
      </span>
    )
  }
  return <LiveIndicator />
}

/** Signed-in top nav: brand, team switcher, tabs, search, live status, user menu. */
function AppNav() {
  const pathname = usePathname()
  return (
    <header className="sticky top-0 z-40 flex flex-wrap items-center gap-x-3 border-b bg-room px-4 pt-2.5 sm:gap-x-[22px] sm:px-8 lg:h-[60px] lg:flex-nowrap lg:pt-0">
      <Link
        href="/memories"
        aria-label="Team Brain, memories"
        className="flex shrink-0 items-center gap-2.5 font-serif text-[22px] leading-none text-foreground"
      >
        <Logo />
        <span className="hidden sm:inline">Team Brain</span>
      </Link>
      <OrganizationSwitcher
        hidePersonal
        afterSelectOrganizationUrl="/memories"
        afterCreateOrganizationUrl="/memories"
        appearance={{
          elements: {
            rootBox: "min-w-0",
            organizationSwitcherTrigger:
              "gap-2 rounded-full border border-line-2 py-[5px] pr-2.5 pl-2 text-[13px] text-ink-2 shadow-none hover:bg-raised focus:shadow-none",
            organizationPreviewAvatarBox: "size-[18px] rounded-full",
            organizationPreviewMainIdentifier: "text-[13px] font-normal text-ink-2",
            organizationSwitcherTriggerIcon: "text-ink-2",
          },
        }}
      />
      <nav
        aria-label="Dashboard"
        className="order-last -mx-4 mt-1.5 flex h-11 w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 sm:-mx-8 sm:w-[calc(100%+4rem)] sm:px-8 lg:order-none lg:mx-0 lg:mt-0 lg:h-full lg:w-auto lg:px-0"
      >
        {tabs.map(({ name, href }) => {
          if (!href) {
            return (
              <span
                key={name}
                aria-disabled="true"
                title="Coming soon"
                className={cn(tab, "cursor-default border-transparent text-ink-3")}
              >
                {name}
              </span>
            )
          }
          const active = pathname === href || pathname.startsWith(`${href}/`)
          return (
            <Link
              key={name}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                tab,
                active ? "border-lamp text-foreground" : "border-transparent text-ink-3 hover:text-foreground"
              )}
            >
              {name}
            </Link>
          )
        })}
      </nav>
      <span className="grow" />
      <Suspense>
        <SearchField className="hidden w-[260px] xl:block" />
      </Suspense>
      <ConnectionStatus />
      <div className="flex size-6 shrink-0 items-center justify-center">
        <UserButton appearance={{ elements: { avatarBox: "size-6" } }} />
      </div>
    </header>
  )
}

export { AppNav }
