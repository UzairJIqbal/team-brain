import { ImageResponse } from "next/og"

export const size = { width: 180, height: 180 }
export const contentType = "image/png"

// Same mark as components/tb/logo.tsx, drawn at 180px for iOS home screens.
export default function AppleIcon() {
  return new ImageResponse(
    (
      <svg width="180" height="180" viewBox="0 0 22 22">
        <rect width="22" height="22" rx="6" fill="#f4b740" />
        <rect x="5" y="5" width="6" height="12" rx="2" fill="#1a1406" />
        <rect x="12" y="5" width="5" height="7" rx="2" fill="#1a1406" fillOpacity="0.5" />
      </svg>
    ),
    size,
  )
}
