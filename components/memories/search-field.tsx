"use client"

import { useEffect, useRef, useState } from "react"
import { cn } from "cn"

import { Kbd } from "@/components/tb/kbd"

import { useMemoriesUrl } from "./url-state"

const DEBOUNCE_MS = 250

/**
 * "Search memories ⌘K". Typing filters the catalog through `?q=` after a short
 * pause; Esc clears it. ⌘K / Ctrl+K focuses whichever copy is on screen.
 */
function SearchField({ className }: { className?: string }) {
  const { q = "", replace } = useMemoriesUrl()
  const [value, setValue] = useState(q)
  // The q this field last sent, so a slow URL update never undoes typing.
  const [sent, setSent] = useState(q)
  const [seenQ, setSeenQ] = useState(q)
  const input = useRef<HTMLInputElement>(null)

  // The URL changed from elsewhere (Back, "Clear filters"): follow it.
  if (q !== seenQ) {
    setSeenQ(q)
    if (q !== sent) {
      setValue(q)
      setSent(q)
    }
  }

  useEffect(() => {
    const next = value.trim()
    if (next === sent) return
    const id = setTimeout(() => {
      setSent(next)
      replace({ q: next || null, m: null })
    }, DEBOUNCE_MS)
    return () => clearTimeout(id)
  }, [value, sent, replace])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = input.current
      // Both the nav and the mobile copy listen; only the visible one acts.
      if (!el || el.offsetParent === null) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        el.focus()
        el.select()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <div role="search" className={cn("relative", className)}>
      <input
        ref={input}
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.preventDefault()
            setValue("")
            setSent("")
            replace({ q: null })
          }
        }}
        placeholder="Search memories"
        aria-label="Search memories"
        maxLength={200}
        className="h-[34px] w-full rounded-control border border-line bg-raised pr-11 pl-2.5 text-sm text-foreground placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden"
      />
      <Kbd aria-hidden className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2">
        ⌘K
      </Kbd>
    </div>
  )
}

export { SearchField }
