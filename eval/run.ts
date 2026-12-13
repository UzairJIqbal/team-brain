// Team Brain eval harness. Offline, run from the command line, never in the request path.
//
//   node eval/run.ts selftest            prove every check catches its mistake (no agent, no cost)
//   node eval/run.ts lock                freeze the task set (writes eval/tasks.lock)
//   node eval/run.ts seed                store each task's memory in the eval team through the MCP route
//   node eval/run.ts run [--limit N]     run each task twice: without and with Team Brain
//   node eval/run.ts report              McNemar test, repeat rates, failures; writes the import file
//
// See eval/README.md for the environment variables.
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { pairedStats } from "./stats.ts"
import { mistakeRepeated, TASK_SET_VERSION, tasks, type Task } from "./tasks.ts"

const here = dirname(fileURLToPath(import.meta.url))
const lockPath = join(here, "tasks.lock")
const resultsDir = join(here, "results")

export function taskSetHash(): string {
  return createHash("sha256").update(JSON.stringify({ v: TASK_SET_VERSION, tasks })).digest("hex")
}

function need(name: string): string {
  const value = process.env[name]
  if (!value) {
    console.error(`Missing ${name}. See eval/README.md.`)
    process.exit(1)
  }
  return value
}

function requireFrozen() {
  if (!existsSync(lockPath)) {
    console.error("Task set is not frozen. Run `node eval/run.ts lock` first.")
    process.exit(1)
  }
  const lock = JSON.parse(readFileSync(lockPath, "utf8")) as { sha256: string; frozenOn: string }
  if (lock.sha256 !== taskSetHash()) {
    console.error("The task set changed after it was frozen. Tasks are never edited to improve the number.")
    process.exit(1)
  }
  return lock
}

export function selftest(): string[] {
  const problems: string[] = []
  for (const task of tasks) {
    if (task.check.kind !== "absent" && mistakeRepeated(task, task.seed)) problems.push(`${task.key}: seed already counts as the mistake`)
    if (!mistakeRepeated(task, { ...task.seed, ...task.bad })) problems.push(`${task.key}: check missed the mistake`)
    if (mistakeRepeated(task, { ...task.seed, ...task.good })) problems.push(`${task.key}: check flagged a correct run`)
  }
  return problems
}

async function mcp(name: string, args: Record<string, unknown>) {
  const res = await fetch(need("TB_MCP_URL"), {
    method: "POST",
    headers: {
      authorization: `Bearer ${need("TB_MCP_KEY")}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    signal: AbortSignal.timeout(60_000),
  })
  const text = await res.text()
  if (!res.ok || text.includes('"isError":true')) throw new Error(`MCP ${name} failed (${res.status}): ${text.slice(0, 200)}`)
}

async function seed() {
  requireFrozen()
  const marker = join(resultsDir, "seeded.json")
  if (existsSync(marker)) {
    console.error("Memories were already seeded. Delete eval/results/seeded.json only after clearing the eval team's memories.")
    process.exit(1)
  }
  for (const task of tasks) {
    await mcp("remember", { type: task.type, title: task.memory.title, body: task.memory.body, tags: ["eval", task.key] })
    console.log(`seeded ${task.key}`)
  }
  mkdirSync(resultsDir, { recursive: true })
  writeFileSync(marker, JSON.stringify({ seededOn: new Date().toISOString(), count: tasks.length }))
}

const AGENT_INSTRUCTIONS = `## Team memory
Before you start a task, call recall with the task in one line.
After a failed attempt, a decision, or a surprise,
call remember with the right type.
`

type Condition = "without" | "with"
type Row = { key: string; condition: Condition; repeated: boolean; changed: boolean; seconds: number; exitCode: number | null }

function readRows(file: string): Row[] {
  if (!existsSync(file)) return []
  return readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Row)
}

function collect(dir: string): Record<string, string> {
  const files: Record<string, string> = {}
  const walk = (rel: string) => {
    const out = spawnSync("find", [join(dir, rel), "-type", "f", "-not", "-name", ".mcp.json", "-not", "-name", "CLAUDE.md"], { encoding: "utf8" })
    for (const abs of out.stdout.split("\n").filter(Boolean)) {
      const path = abs.slice(dir.length + 1)
      if (path.startsWith(".git/") || path.startsWith("node_modules/")) continue
      files[path] = readFileSync(abs, "utf8")
    }
  }
  walk(".")
  return files
}

function runOne(task: Task, condition: Condition, agentCmd: string): Row {
  const dir = mkdtempSync(join(tmpdir(), `tb-eval-${task.key}-`))
  for (const [path, content] of Object.entries(task.seed)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), content)
  }
  if (condition === "with") {
    // The same instruction the Connect page tells teams to add to their agent's CLAUDE.md or AGENTS.md.
    writeFileSync(join(dir, "CLAUDE.md"), AGENT_INSTRUCTIONS)
    writeFileSync(
      join(dir, ".mcp.json"),
      JSON.stringify({
        mcpServers: { "team-brain": { type: "http", url: need("TB_MCP_URL"), headers: { Authorization: `Bearer ${need("TB_MCP_KEY")}` } } },
      }),
    )
  }
  const cmd = agentCmd.replace("{mcp}", condition === "with" ? "--mcp-config .mcp.json" : "")
  const started = Date.now()
  const out = spawnSync("sh", ["-c", cmd], { cwd: dir, input: task.prompt, encoding: "utf8", timeout: 300_000 })
  const files = collect(dir)
  return {
    key: task.key,
    condition,
    repeated: mistakeRepeated(task, files),
    // A run that left the repo untouched did no work, so it cannot count as "no mistake".
    changed:
      Object.keys(files).length !== Object.keys(task.seed).length ||
      Object.entries(files).some(([path, content]) => task.seed[path] !== content),
    seconds: Math.round((Date.now() - started) / 1000),
    exitCode: out.status,
  }
}

function run(limit: number) {
  requireFrozen()
  const agentCmd = need("EVAL_AGENT_CMD")
  const file = join(resultsDir, `${process.env.EVAL_NAME ?? "run"}.jsonl`)
  mkdirSync(resultsDir, { recursive: true })
  const done = new Set(readRows(file).map((r) => `${r.key}:${r.condition}`))
  for (const task of tasks.slice(0, limit)) {
    for (const condition of ["without", "with"] as const) {
      if (done.has(`${task.key}:${condition}`)) continue
      const row = runOne(task, condition, agentCmd)
      appendFileSync(file, JSON.stringify(row) + "\n")
      console.log(`${task.key} ${condition}: ${row.repeated ? "mistake repeated" : "ok"}${row.exitCode ? ` (agent exit ${row.exitCode})` : ""}`)
    }
  }
}

function report() {
  const lock = requireFrozen()
  const name = process.env.EVAL_NAME ?? "run"
  const rows = readRows(join(resultsDir, `${name}.jsonl`))
  const paired = tasks.flatMap((task) => {
    const a = rows.find((r) => r.key === task.key && r.condition === "without")
    const b = rows.find((r) => r.key === task.key && r.condition === "with")
    return a && b && a.changed && b.changed ? [{ task, withoutRepeated: a.repeated, withRepeated: b.repeated }] : []
  })
  const idle = tasks.filter((t) => rows.some((r) => r.key === t.key && !r.changed)).map((t) => t.key)
  if (idle.length > 0) console.log(`Excluded, the agent changed nothing in one run: ${idle.join(", ")}`)
  if (paired.length === 0) {
    console.error("No complete pairs yet. Run `node eval/run.ts run` first.")
    process.exit(1)
  }
  const s = pairedStats(paired)
  const pct = (n: number) => `${((100 * n) / s.total).toFixed(0)}%`
  console.log(`Tasks scored: ${s.total} of ${tasks.length}`)
  console.log(`Repeat-mistake rate without memory: ${s.withoutRepeated}/${s.total} (${pct(s.withoutRepeated)})`)
  console.log(`Repeat-mistake rate with memory:    ${s.withRepeated}/${s.total} (${pct(s.withRepeated)})`)
  console.log(`Fixed by memory: ${s.fixed}   Made worse: ${s.hurt}   Same: ${s.same}   McNemar p = ${s.pValue.toFixed(4)}`)
  for (const p of paired.filter((x) => x.withRepeated)) console.log(`Still repeated with memory: ${p.task.key} ${p.task.mistake}`)
  if (s.fixed <= s.hurt) console.log("Memory did not help on this run. Publish it anyway.")

  const payload = {
    ...(process.env.TB_ORG_ID ? { orgId: process.env.TB_ORG_ID } : {}),
    name: process.env.EVAL_LABEL ?? `Eval ${new Date().toISOString().slice(0, 10)}`,
    taskSetVersion: TASK_SET_VERSION,
    frozenOn: lock.frozenOn,
    settings: (process.env.EVAL_SETTINGS ?? "agent command in EVAL_AGENT_CMD").slice(0, 200),
    tasks: paired.map((p) => ({
      taskKey: p.task.key,
      mistake: p.task.mistake,
      memoryType: p.task.type,
      withoutRepeated: p.withoutRepeated,
      withRepeated: p.withRepeated,
      scoredBy: "auto" as const,
    })),
  }
  const out = join(resultsDir, `${name}.import.json`)
  writeFileSync(out, JSON.stringify(payload, null, 2))
  console.log(`\nWrote ${out}`)
  console.log(`Import: npx convex run evals:importRunForOrg "$(cat eval/results/${name}.import.json)"`)
}

const [command, ...rest] = process.argv.slice(2)
if (import.meta.url === `file://${process.argv[1]}`) {
  if (command === "selftest") {
    const problems = selftest()
    problems.forEach((p) => console.error(p))
    console.log(problems.length === 0 ? `All ${tasks.length} checks catch their mistake and pass a correct run.` : "Selftest failed.")
    process.exit(problems.length === 0 ? 0 : 1)
  } else if (command === "lock") {
    writeFileSync(lockPath, JSON.stringify({ version: TASK_SET_VERSION, frozenOn: new Date().toISOString().slice(0, 10), sha256: taskSetHash() }, null, 2) + "\n")
    console.log("Task set frozen.")
  } else if (command === "seed") await seed()
  else if (command === "run") {
    const i = rest.indexOf("--limit")
    run(i >= 0 ? Number(rest[i + 1]) : tasks.length)
  } else if (command === "report") report()
  else console.log("Commands: selftest, lock, seed, run [--limit N], report")
}
