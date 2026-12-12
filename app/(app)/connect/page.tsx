import type { Metadata } from "next"

import { ConnectView } from "@/components/connect/connect-view"

export const metadata: Metadata = {
  title: "Connect an agent · Team Brain",
}

export default function ConnectPage() {
  return <ConnectView />
}
