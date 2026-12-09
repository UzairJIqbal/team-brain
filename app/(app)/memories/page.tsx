import { Suspense } from "react"
import type { Metadata } from "next"

import { CatalogSkeleton, MemoriesView } from "@/components/memories/memories-view"

export const metadata: Metadata = {
  title: "Memories · Team Brain",
}

export default function MemoriesPage() {
  return (
    <Suspense fallback={<CatalogSkeleton />}>
      <MemoriesView />
    </Suspense>
  )
}
