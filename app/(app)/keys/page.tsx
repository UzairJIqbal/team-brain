import type { Metadata } from "next"

import { KeysView } from "@/components/keys/keys-view"

export const metadata: Metadata = {
  title: "Agents and keys · Team Brain",
}

export default function KeysPage() {
  return <KeysView />
}
