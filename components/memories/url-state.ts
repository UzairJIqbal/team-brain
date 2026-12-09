"use client"

import { useCallback } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import { MEMORY_TYPES, type MemoryType } from "@/components/tb/memory-type"

export const MEMORIES_PATH = "/memories"

type Key = "type" | "repo" | "agent" | "q" | "m"
export type Changes = Partial<Record<Key, string | null>>

/**
 * Filters, search and the open card live in the URL, so a view survives a
 * reload and can be shared. Reading it needs a Suspense boundary above.
 */
export function useMemoriesUrl() {
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()

  const rawType = params.get("type")
  const type = MEMORY_TYPES.includes(rawType as MemoryType) ? (rawType as MemoryType) : undefined

  const hrefWith = useCallback(
    (changes: Changes) => {
      const next = new URLSearchParams(params)
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
      const query = next.toString()
      return query ? `${MEMORIES_PATH}?${query}` : MEMORIES_PATH
    },
    [params],
  )

  const replace = useCallback(
    (changes: Changes) => router.replace(hrefWith(changes), { scroll: false }),
    [router, hrefWith],
  )

  return {
    onMemories: pathname === MEMORIES_PATH,
    type,
    repo: params.get("repo") || undefined,
    agent: params.get("agent") || undefined,
    q: params.get("q")?.trim() || undefined,
    m: params.get("m") || undefined,
    hrefWith,
    replace,
  }
}
