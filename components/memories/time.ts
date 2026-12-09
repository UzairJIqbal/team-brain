"use client"

import { useSyncExternalStore } from "react"

const MINUTE = 60_000
const HOUR = 60 * MINUTE

function subscribe(onChange: () => void) {
  const id = setInterval(onChange, MINUTE)
  return () => clearInterval(id)
}

// Rounded to the minute so the snapshot is stable between ticks.
const minuteNow = () => Math.floor(Date.now() / MINUTE) * MINUTE

/**
 * The current time, refreshed every minute. Null during server rendering, so
 * relative times are only ever computed in the browser.
 */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, minuteNow, () => null)
}

function startOfDay(ts: number) {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** "Dec 7", or "Dec 7, 2025" outside the current year. */
export function shortDate(ts: number, now: number) {
  const d = new Date(ts)
  const sameYear = d.getFullYear() === new Date(now).getFullYear()
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  })
}

/** "just now", "42m ago", "2h ago" for today; the date before that. */
export function relativeWhen(ts: number, now: number) {
  const diff = Math.max(0, now - ts)
  if (ts >= startOfDay(now)) {
    if (diff < MINUTE) return "just now"
    if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m ago`
    return `${Math.floor(diff / HOUR)}h ago`
  }
  return shortDate(ts, now)
}

/** Same as relativeWhen, but keeps "Nh ago" across midnight, for recall rows. */
export function ago(ts: number, now: number) {
  const diff = Math.max(0, now - ts)
  if (diff < MINUTE) return "just now"
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m ago`
  if (diff < 24 * HOUR) return `${Math.floor(diff / HOUR)}h ago`
  return shortDate(ts, now)
}

/** Local calendar day, as a sortable key. */
export function dayKey(ts: number) {
  return startOfDay(ts)
}

/** "Today", "Yesterday", or "Dec 5". */
export function dayLabel(day: number, now: number) {
  const today = startOfDay(now)
  if (day === today) return "Today"
  // Not today - 24h: a DST change can make a day 23 or 25 hours long.
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  if (day === yesterday.getTime()) return "Yesterday"
  return shortDate(day, now)
}
