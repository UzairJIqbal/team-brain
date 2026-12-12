import { shortDate } from "@/components/memories/time"

const MINUTE = 60_000
const HOUR = 60 * MINUTE

/** "just now", "4 min ago", "3 h ago", "Yesterday", then "Dec 6". */
export function lastUsedLabel(ts: number | undefined, now: number) {
  if (ts === undefined) return "Never used"
  const diff = Math.max(0, now - ts)
  if (diff < MINUTE) return "just now"
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`
  if (diff < 24 * HOUR) return `${Math.floor(diff / HOUR)} h ago`
  if (diff < 48 * HOUR) return "Yesterday"
  return shortDate(ts, now)
}

/** "Uzair J." from a first and last name, falling back to whatever is set. */
export function shortPersonName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  fallback: string | null | undefined,
) {
  const first = firstName?.trim()
  const last = lastName?.trim()
  if (first && last) return `${first} ${last.charAt(0).toUpperCase()}.`
  return first || last || fallback || "Team member"
}

/** "Retires in 5 h" for a key a rotation is phasing out. */
export function retiresLabel(retireAt: number, now: number) {
  const diff = Math.max(0, retireAt - now)
  if (diff < HOUR) return `retires in ${Math.max(1, Math.ceil(diff / MINUTE))} min`
  return `retires in ${Math.ceil(diff / HOUR)} h`
}
