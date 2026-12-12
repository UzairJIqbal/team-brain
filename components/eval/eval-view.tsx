"use client"

import { useState } from "react"
import { useQuery } from "convex/react"
import { CheckIcon, XIcon } from "lucide-react"
import { cn } from "cn"

import { api } from "@/convex/_generated/api"
import { MemoryTypeBadge } from "@/components/tb/memory-type-badge"
import { Button } from "@/components/ui/button"

import { sampleRun } from "./sample-data"

type Run = NonNullable<typeof api.evals.latest._returnType>
type EvalTask = Run["tasks"][number]

type Filter = "all" | "fixed" | "hurt" | "same"

const outcome = (t: EvalTask): Filter =>
  t.withoutRepeated && !t.withRepeated ? "fixed" : !t.withoutRepeated && t.withRepeated ? "hurt" : "same"

function RateBar({
  label,
  count,
  n,
  range: [lo, hi],
  strong,
}: {
  label: string
  count: number
  n: number
  range: number[]
  strong?: boolean
}) {
  const pct = (x: number) => `${x * 100}%`
  return (
    <div className="grid grid-cols-[88px_1fr_40px] items-center gap-x-3 sm:grid-cols-[140px_1fr_44px]">
      <span className={cn("text-[15px]", strong ? "font-semibold text-foreground" : "text-ink-2")}>{label}</span>
      <div className="relative h-5 rounded-sm bg-sunken">
        <div
          className={cn("h-full rounded-sm", strong ? "bg-lamp" : "bg-ink-3")}
          style={{ width: pct(count / n) }}
        />
        <div className="absolute top-1/2 h-px bg-foreground" style={{ left: pct(lo), width: pct(hi - lo) }} />
        <div className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-foreground" style={{ left: pct(lo) }} />
        <div className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-foreground" style={{ left: pct(hi) }} />
      </div>
      <span className="text-right font-mono text-[13px] font-medium">{Math.round((count / n) * 100)}%</span>
    </div>
  )
}

function Result({ repeated }: { repeated: boolean }) {
  return repeated ? (
    <span className="inline-flex items-center gap-1 text-failed">
      <XIcon aria-hidden className="size-3.5" /> repeated
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-lamp">
      <CheckIcon aria-hidden className="size-3.5" /> avoided
    </span>
  )
}

function downloadReport(run: Run, sample: boolean) {
  const blob = new Blob([JSON.stringify({ sample, ...run }, null, 2)], { type: "application/json" })
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = "team-brain-eval-report.json"
  a.click()
  URL.revokeObjectURL(a.href)
}

function EvalView() {
  const data = useQuery(api.evals.latest)
  if (data === undefined) return <div className="px-4 pt-7 sm:px-8" aria-busy />
  return <EvalResults run={data ?? sampleRun} sample={data === null} />
}

function EvalResults({ run, sample }: { run: Run; sample: boolean }) {
  const [filter, setFilter] = useState<Filter>("all")
  const { stats, tasks } = run
  const rows = filter === "all" ? tasks : tasks.filter((t) => outcome(t) === filter)
  const tabs: [Filter, string][] = [
    ["all", `All ${stats.total}`],
    ["fixed", `Fixed ${stats.fixed}`],
    ["hurt", `Hurt ${stats.hurt}`],
    ["same", `Same ${stats.same}`],
  ]
  const details: [string, string][] = [
    ["Test", "McNemar, paired"],
    ["Model and settings", run.settings],
    ["Task set", `frozen ${run.frozenOn}, ${run.taskSetVersion}`],
    ["Scored by", `automatic checks (${stats.total - run.judgeCount}), LLM judge (${run.judgeCount})`],
  ]

  return (
    <div className="flex flex-col gap-6 px-4 pt-7 pb-10 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="type-h1">Eval results</h1>
          <p className="mt-1 text-ink-2">
            Does Team Brain stop agents from repeating mistakes? Same {stats.total} tasks, run with and without memory.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {sample && (
            <span className="rounded-control bg-lamp-tint px-2.5 py-1.5 text-[13px] text-lamp">
              Sample data: replace with your real run
            </span>
          )}
          <Button variant="outline" onClick={() => downloadReport(run, sample)}>
            Download report
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-panel border bg-surface p-7">
          <p className="text-ink-2">Repeated mistakes</p>
          <p className="mt-2 flex items-baseline gap-3 font-serif text-[56px] leading-none">
            {stats.withoutRepeated} <span className="text-[32px]">→</span> {stats.withRepeated}
            <span className="font-sans text-[18px] text-ink-2">out of {stats.total} tasks</span>
          </p>
          <p className="mt-3 text-ink-2">
            <b className="text-lamp">{stats.withoutRepeated - stats.withRepeated} fewer repeated mistakes with memory.</b> This is
            very unlikely to be luck (p = {stats.pValue < 0.001 ? "< 0.001" : stats.pValue.toFixed(3)}).
          </p>
          <div className="mt-4 flex flex-col gap-3">
            <RateBar label="Without memory" count={stats.withoutRepeated} n={stats.total} range={stats.withoutRange} />
            <RateBar label="With Team Brain" count={stats.withRepeated} n={stats.total} range={stats.withRange} strong />
          </div>
          <p className="mt-4 text-[13px] text-ink-3">Lines show the 95% range. Lower is better.</p>
        </section>

        <section className="overflow-hidden rounded-panel border bg-surface">
          <h2 className="border-b px-6 py-4 text-[17px] font-semibold">How the {stats.total} tasks changed</h2>
          <div className="grid grid-cols-2 border-b">
            <div className="border-r px-6 py-7">
              <p className="font-serif text-[44px] leading-none text-lamp">{stats.fixed}</p>
              <p className="mt-3 text-ink-2">fixed by memory</p>
              <p className="text-[13px] text-ink-3">failed without, passed with</p>
            </div>
            <div className="px-6 py-7">
              <p className="font-serif text-[44px] leading-none text-failed">{stats.hurt}</p>
              <p className="mt-3 text-ink-2">hurt by memory</p>
              <p className="text-[13px] text-ink-3">passed without, failed with</p>
            </div>
          </div>
          <dl className="flex flex-col gap-2 px-6 py-4 text-[15px]">
            {details.map(([k, v], i) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-ink-2">{k}</dt>
                <dd className={cn("text-right", i < 3 && "font-mono text-[13px]")}>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="overflow-hidden rounded-panel border bg-surface">
        <div className="flex flex-wrap items-center gap-4 px-6 py-4">
          <h2 className="text-[17px] font-semibold">Every task</h2>
          <div role="tablist" className="flex gap-0.5 rounded-control border bg-sunken p-0.5">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  "rounded-sm px-3 py-1.5 text-[15px]",
                  filter === key ? "bg-raised text-foreground" : "text-ink-2 hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[15px]">
            <thead>
              <tr className="border-y bg-raised text-left text-[14px] font-normal text-ink-3">
                {["Task", "Mistake it could repeat", "Memory recalled", "Without", "With"].map((h) => (
                  <th key={h} className="px-6 py-3 font-normal first:pr-0">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.taskKey} className="border-b last:border-b-0">
                  <td className="px-6 py-5 font-mono font-medium">{t.taskKey}</td>
                  <td className="px-6 py-5">{t.mistake}</td>
                  <td className="px-6 py-5">
                    <MemoryTypeBadge type={t.memoryType} />
                  </td>
                  <td className="px-6 py-5">
                    <Result repeated={t.withoutRepeated} />
                  </td>
                  <td className="px-6 py-5">
                    <Result repeated={t.withRepeated} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export { EvalView }
