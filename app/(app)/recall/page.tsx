import type { Metadata } from "next"

import { RecallView } from "@/components/recall/recall-view"

export const metadata: Metadata = {
  title: "Recall playground · Team Brain",
}

export default function RecallPage() {
  return <RecallView />
}
