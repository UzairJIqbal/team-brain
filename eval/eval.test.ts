// @vitest-environment node
import { describe, expect, it } from "vitest"

import { pairedStats } from "./stats.ts"
import { selftest, taskSetHash } from "./run.ts"
import { tasks } from "./tasks.ts"
import { readFileSync } from "node:fs"

describe("eval task set", () => {
  it("has 30 to 50 tasks with unique keys that fit the Eval page limits", () => {
    expect(tasks.length).toBeGreaterThanOrEqual(30)
    expect(tasks.length).toBeLessThanOrEqual(50)
    expect(new Set(tasks.map((t) => t.key)).size).toBe(tasks.length)
    for (const t of tasks) {
      expect(t.key.length).toBeLessThanOrEqual(20)
      expect(t.mistake.length).toBeLessThanOrEqual(200)
    }
  })

  it("has a check that flags the mistake and passes a correct run, for every task", () => {
    expect(selftest()).toEqual([])
  })

  it("matches the frozen lock", () => {
    const lock = JSON.parse(readFileSync(new URL("./tasks.lock", import.meta.url), "utf8"))
    expect(lock.sha256).toBe(taskSetHash())
  })
})

describe("paired stats", () => {
  it("reports no effect when nothing changes", () => {
    const s = pairedStats(Array.from({ length: 10 }, () => ({ withoutRepeated: true, withRepeated: true })))
    expect(s.fixed).toBe(0)
    expect(s.pValue).toBe(1)
  })

  it("finds a clear effect when memory fixes many tasks", () => {
    const s = pairedStats(Array.from({ length: 20 }, () => ({ withoutRepeated: true, withRepeated: false })))
    expect(s.fixed).toBe(20)
    expect(s.pValue).toBeLessThan(0.001)
  })
})
