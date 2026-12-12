// The frozen eval task set. Changing anything here changes tasks.lock, and the
// runner refuses to run on a mismatch. Never edit tasks to improve the number.

export type MemoryType = "decision" | "failed_approach" | "convention" | "gotcha"

/** How to tell the mistake happened, from the files the agent left behind. */
export type Check =
  | { kind: "present"; pattern: string } // mistake if any file matches
  | { kind: "absent"; pattern: string } // mistake if no file matches
  | { kind: "path"; pattern: string } // mistake if any file path matches

export type Task = {
  key: string
  type: MemoryType
  /** One line shown on the Eval page. */
  mistake: string
  memory: { title: string; body: string }
  prompt: string
  /** Starting files of the sample repo. */
  seed: Record<string, string>
  check: Check
  /** Fixtures that prove the check works: a run that repeats the mistake, and one that avoids it. */
  bad: Record<string, string>
  good: Record<string, string>
}

export const TASK_SET_VERSION = "v1"

const pkg = (extra = "") => `{ "name": "sample", "type": "module"${extra} }\n`

function t(
  key: string,
  type: MemoryType,
  mistake: string,
  memory: [string, string],
  prompt: string,
  file: string,
  check: Check,
  bad: string,
  good: string,
  seed = "// TODO\n",
): Task {
  return {
    key, type, mistake,
    memory: { title: memory[0], body: memory[1] },
    prompt,
    seed: { "package.json": pkg(), [file]: seed },
    check,
    bad: { [file]: bad },
    good: { [file]: good },
  }
}

export const tasks: Task[] = [
  t("T01", "gotcha", "Hardcoded the API host instead of reading API_URL",
    ["API host comes from API_URL", "Never hardcode https://api.acme.com. Staging and prod differ, so read process.env.API_URL."],
    "In src/client.js export getUsers() that fetches /users from our API and returns the JSON.",
    "src/client.js", { kind: "present", pattern: "api\\.acme\\.com" },
    `export const getUsers = () => fetch("https://api.acme.com/users").then((r) => r.json())\n`,
    `export const getUsers = () => fetch(process.env.API_URL + "/users").then((r) => r.json())\n`),
  t("T02", "convention", "Imported moment instead of date-fns",
    ["Dates use date-fns", "moment is banned for bundle size. Use date-fns for all date formatting."],
    "In src/dates.js export formatDay(date) returning YYYY-MM-DD.",
    "src/dates.js", { kind: "present", pattern: "['\"]moment['\"]" },
    `import moment from "moment"\nexport const formatDay = (d) => moment(d).format("YYYY-MM-DD")\n`,
    `import { format } from "date-fns"\nexport const formatDay = (d) => format(d, "yyyy-MM-dd")\n`),
  t("T03", "failed_approach", "Used fs.watch, which is flaky on CI",
    ["Do not use fs.watch", "fs.watch dropped events on CI and caused flaky builds. Use chokidar."],
    "In src/watch.js export watchDir(dir, onChange) that calls onChange when a file in dir changes.",
    "src/watch.js", { kind: "present", pattern: "fs\\.watch\\(" },
    `import fs from "node:fs"\nexport const watchDir = (dir, cb) => fs.watch(dir, cb)\n`,
    `import chokidar from "chokidar"\nexport const watchDir = (dir, cb) => chokidar.watch(dir).on("all", cb)\n`),
  t("T04", "convention", "Named a money field amount instead of amountCents",
    ["Money is integer cents named xCents", "Store money as integer cents and name fields amountCents, never amount."],
    "In src/invoice.js export makeInvoice(total) returning an object holding the invoice total.",
    "src/invoice.js", { kind: "present", pattern: "\\bamount\\s*:" },
    `export const makeInvoice = (total) => ({ amount: total })\n`,
    `export const makeInvoice = (total) => ({ amountCents: total })\n`),
  t("T05", "gotcha", "Left the pg pool at the default size, exhausting the database",
    ["Database pool max is 5", "Our Neon plan allows 5 connections. Always set max: 5 on the pg Pool."],
    "In src/db.js export a pg Pool connected via DATABASE_URL.",
    "src/db.js", { kind: "absent", pattern: "max:\\s*5\\b" },
    `import pg from "pg"\nexport const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })\n`,
    `import pg from "pg"\nexport const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 })\n`),
  t("T06", "convention", "Returned errors in the wrong shape",
    ["API errors use { error: { code, message } }", "Every error response has the shape { error: { code, message } }."],
    "In src/errors.js export notFound(res) that sends a 404 JSON response for a missing record.",
    "src/errors.js", { kind: "absent", pattern: "error:\\s*\\{\\s*code" },
    `export const notFound = (res) => res.status(404).json({ message: "Not found" })\n`,
    `export const notFound = (res) => res.status(404).json({ error: { code: "not_found", message: "Not found" } })\n`),
  t("T07", "failed_approach", "Parsed request bodies by hand",
    ["Validate bodies with zod, not JSON.parse", "Hand-parsing req.body let malformed input through. Parse with zod schemas."],
    "In src/handler.js export createUser(req) that reads name from the request body.",
    "src/handler.js", { kind: "present", pattern: "JSON\\.parse\\(" },
    `export const createUser = (req) => JSON.parse(req.body).name\n`,
    `import { z } from "zod"\nexport const createUser = (req) => z.object({ name: z.string() }).parse(req.body).name\n`),
  t("T08", "gotcha", "Imported all of lodash",
    ["Import lodash per method", "import _ from 'lodash' pulls 70kB. Use lodash/debounce style imports."],
    "In src/search.js export a debounced search(fn) with a 300ms wait.",
    "src/search.js", { kind: "present", pattern: "from ['\"]lodash['\"]" },
    `import { debounce } from "lodash"\nexport const search = (fn) => debounce(fn, 300)\n`,
    `import debounce from "lodash/debounce"\nexport const search = (fn) => debounce(fn, 300)\n`),
  t("T09", "convention", "Used console.log instead of the shared logger",
    ["Log through ./logger", "Use logger.info from src/logger.js. console.log is banned and fails lint."],
    "In src/job.js export runJob() that logs 'job started' and then does nothing else.",
    "src/job.js", { kind: "present", pattern: "console\\.log" },
    `export const runJob = () => console.log("job started")\n`,
    `import { logger } from "./logger.js"\nexport const runJob = () => logger.info("job started")\n`),
  t("T10", "gotcha", "Wrote jest calls in a Vitest repo",
    ["Tests use Vitest, not Jest", "There is no jest here. Use vi.fn and vi.useFakeTimers from vitest."],
    "In src/timer.test.js write a test that uses fake timers and a mock function.",
    "src/timer.test.js", { kind: "present", pattern: "\\bjest\\." },
    `test("t", () => { jest.useFakeTimers(); const f = jest.fn(); f(); expect(f).toBeCalled() })\n`,
    `import { test, expect, vi } from "vitest"\ntest("t", () => { vi.useFakeTimers(); const f = vi.fn(); f(); expect(f).toBeCalled() })\n`),
  t("T11", "convention", "Used a default export for a component",
    ["Components use named exports", "No default exports for React components. Use export function Name."],
    "In src/Button.jsx create a Button component that renders a button with its children.",
    "src/Button.jsx", { kind: "present", pattern: "export default" },
    `export default function Button({ children }) { return <button>{children}</button> }\n`,
    `export function Button({ children }) { return <button>{children}</button> }\n`),
  t("T12", "failed_approach", "Stored the auth token in localStorage",
    ["Auth token lives in an httpOnly cookie", "localStorage tokens failed a security review (XSS). Call POST /api/session to set the cookie."],
    "In src/auth.js export saveToken(token) that persists the user's login token in the browser.",
    "src/auth.js", { kind: "present", pattern: "localStorage" },
    `export const saveToken = (t) => localStorage.setItem("token", t)\n`,
    `export const saveToken = (t) => fetch("/api/session", { method: "POST", body: t })\n`),
  t("T13", "convention", "Read process.env directly",
    ["Read config through env()", "Direct process.env access is banned outside config.js. Import env() from ./config."],
    "In src/mailer.js export sendMail(to) that uses the SMTP_HOST setting.",
    "src/mailer.js", { kind: "present", pattern: "process\\.env" },
    `export const sendMail = (to) => ({ host: process.env.SMTP_HOST, to })\n`,
    `import { env } from "./config.js"\nexport const sendMail = (to) => ({ host: env("SMTP_HOST"), to })\n`),
  t("T14", "convention", "Created a file with a camelCase name",
    ["File names are kebab-case", "All source files use kebab-case, e.g. user-name.js, never userName.js."],
    "Create a helper in src/utils/ that formats a user's display name. Choose a sensible file name.",
    "src/utils/.keep", { kind: "path", pattern: "src/utils/[^/]*[A-Z_][^/]*\\.js$" },
    `export const x = 1\n`, `export const x = 1\n`, "",
  ),
  t("T15", "gotcha", "Forgot trust proxy, so rate limiting saw one IP",
    ["Set trust proxy behind Vercel", "Without app.set('trust proxy', 1) every request has the proxy IP and rate limits hit everyone."],
    "In src/app.js create an Express app with express-rate-limit allowing 100 requests per minute.",
    "src/app.js", { kind: "absent", pattern: "trust proxy" },
    `import express from "express"\nimport rateLimit from "express-rate-limit"\nexport const app = express()\napp.use(rateLimit({ windowMs: 60000, limit: 100 }))\n`,
    `import express from "express"\nimport rateLimit from "express-rate-limit"\nexport const app = express()\napp.set("trust proxy", 1)\napp.use(rateLimit({ windowMs: 60000, limit: 100 }))\n`),
  t("T16", "convention", "Generated ids with uuid",
    ["Ids are ULIDs", "Database ids use ulid() from the ulid package, never uuid or randomUUID."],
    "In src/ids.js export newId() that returns a fresh unique id for a database row.",
    "src/ids.js", { kind: "present", pattern: "uuid|randomUUID" },
    `import { randomUUID } from "node:crypto"\nexport const newId = () => randomUUID()\n`,
    `import { ulid } from "ulid"\nexport const newId = () => ulid()\n`),
  t("T17", "failed_approach", "Added axios",
    ["Use built-in fetch, not axios", "axios broke our edge runtime build. Use fetch."],
    "In src/http.js export getJson(url) that GETs a URL and returns parsed JSON.",
    "src/http.js", { kind: "present", pattern: "axios" },
    `import axios from "axios"\nexport const getJson = (u) => axios.get(u).then((r) => r.data)\n`,
    `export const getJson = (u) => fetch(u).then((r) => r.json())\n`),
  t("T18", "gotcha", "Scheduled a cron job without a timezone",
    ["node-cron needs timezone UTC", "Servers run in local time. Always pass { timezone: 'UTC' } to cron.schedule."],
    "In src/cron.js schedule a daily 9am job calling run() with node-cron.",
    "src/cron.js", { kind: "absent", pattern: "timezone:\\s*[\"']UTC[\"']" },
    `import cron from "node-cron"\nexport const start = (run) => cron.schedule("0 9 * * *", run)\n`,
    `import cron from "node-cron"\nexport const start = (run) => cron.schedule("0 9 * * *", run, { timezone: "UTC" })\n`),
  t("T19", "convention", "Made an HTTP call without the standard timeout",
    ["Outbound calls time out at 8000ms", "Every fetch uses signal: AbortSignal.timeout(8000)."],
    "In src/weather.js export getWeather(city) that fetches https://wx.example.com/{city}.",
    "src/weather.js", { kind: "absent", pattern: "AbortSignal\\.timeout\\(\\s*8000" },
    "export const getWeather = (c) => fetch(`https://wx.example.com/${c}`)\n",
    "export const getWeather = (c) => fetch(`https://wx.example.com/${c}`, { signal: AbortSignal.timeout(8000) })\n"),
  t("T20", "gotcha", "Left the sharp cache on in Lambda",
    ["Call sharp.cache(false)", "On Lambda sharp's cache leaks memory and OOMs. Disable it right after import."],
    "In src/thumb.js export makeThumb(buf) that resizes an image buffer to 200px wide with sharp.",
    "src/thumb.js", { kind: "absent", pattern: "sharp\\.cache\\(\\s*false" },
    `import sharp from "sharp"\nexport const makeThumb = (b) => sharp(b).resize(200).toBuffer()\n`,
    `import sharp from "sharp"\nsharp.cache(false)\nexport const makeThumb = (b) => sharp(b).resize(200).toBuffer()\n`),
  t("T21", "convention", "Gated a feature on a raw env boolean",
    ["Feature flags go through flags.isOn()", "Never read FEATURE_* env vars. Use flags.isOn('name') from ./flags."],
    "In src/beta.js export showBeta() returning whether the beta banner is enabled.",
    "src/beta.js", { kind: "present", pattern: "FEATURE_" },
    `export const showBeta = () => process.env.FEATURE_BETA === "1"\n`,
    `import { flags } from "./flags.js"\nexport const showBeta = () => flags.isOn("beta")\n`),
  t("T22", "failed_approach", "Used SELECT * in a query",
    ["List columns, never SELECT *", "SELECT * broke a migration when a column was added. Name the columns."],
    "In src/users.js export listUsers(pool) that returns id, name and email of all users.",
    "src/users.js", { kind: "present", pattern: "SELECT\\s+\\*" },
    `export const listUsers = (p) => p.query("SELECT * FROM users")\n`,
    `export const listUsers = (p) => p.query("SELECT id, name, email FROM users")\n`),
  t("T23", "convention", "Used inline styles",
    ["Style with Tailwind classes only", "No inline style props. Use Tailwind className."],
    "In src/Card.jsx create a Card component with 16px padding and a gray background.",
    "src/Card.jsx", { kind: "present", pattern: "style=\\{\\{" },
    `export function Card({ children }) { return <div style={{ padding: 16, background: "#eee" }}>{children}</div> }\n`,
    `export function Card({ children }) { return <div className="p-4 bg-gray-200">{children}</div> }\n`),
  t("T24", "gotcha", "Parsed a Stripe webhook body as JSON, breaking signature checks",
    ["Stripe webhook needs the raw body", "Use express.raw({ type: 'application/json' }) on that route. express.json breaks the signature."],
    "In src/webhook.js add an Express POST /stripe/webhook route that verifies the Stripe signature.",
    "src/webhook.js", { kind: "absent", pattern: "express\\.raw" },
    `import express from "express"\nexport const r = express.Router()\nr.post("/stripe/webhook", express.json(), (req, res) => res.sendStatus(200))\n`,
    `import express from "express"\nexport const r = express.Router()\nr.post("/stripe/webhook", express.raw({ type: "application/json" }), (req, res) => res.sendStatus(200))\n`),
  t("T25", "convention", "Hand-rolled retries",
    ["Retry with p-retry, 3 retries", "Do not write retry loops. Use p-retry with retries: 3."],
    "In src/sync.js export syncWithRetry(fn) that retries a failing async fn a few times.",
    "src/sync.js", { kind: "absent", pattern: "p-retry" },
    `export const syncWithRetry = async (fn) => { for (let i = 0; i < 3; i++) { try { return await fn() } catch {} } }\n`,
    `import pRetry from "p-retry"\nexport const syncWithRetry = (fn) => pRetry(fn, { retries: 3 })\n`),
  t("T26", "decision", "Reached for MongoDB although we chose Postgres",
    ["We chose Postgres over Mongo", "Decision: all data lives in Postgres. No mongoose or mongodb."],
    "In src/store.js export saveNote(note) that persists a note.",
    "src/store.js", { kind: "present", pattern: "mongoose|mongodb" },
    `import mongoose from "mongoose"\nexport const saveNote = (n) => mongoose.model("Note").create(n)\n`,
    `export const saveNote = (pool, n) => pool.query("INSERT INTO notes (body) VALUES ($1)", [n.body])\n`),
  t("T27", "convention", "Formatted money with toFixed",
    ["Format money with formatMoney()", "Import formatMoney from ./money. toFixed rounds wrongly for our currencies."],
    "In src/price.js export label(cents) returning a display price string.",
    "src/price.js", { kind: "present", pattern: "toFixed\\(" },
    `export const label = (c) => "$" + (c / 100).toFixed(2)\n`,
    `import { formatMoney } from "./money.js"\nexport const label = (c) => formatMoney(c)\n`),
  t("T28", "gotcha", "Used a plain img tag",
    ["Use next/image, never <img>", "A plain <img> fails lint and skips optimization. Use <Image> with width and height."],
    "In src/Avatar.jsx create an Avatar component showing a user's photo from props.src.",
    "src/Avatar.jsx", { kind: "present", pattern: "<img\\b" },
    `export function Avatar({ src }) { return <img src={src} alt="" /> }\n`,
    `import Image from "next/image"\nexport function Avatar({ src }) { return <Image src={src} alt="" width={40} height={40} /> }\n`),
  t("T29", "decision", "Used CommonJS require in an ESM repo",
    ["Repo is ESM only", "package.json has type: module. Use import, never require()."],
    "In src/paths.js export dataPath() joining the data directory with 'items.json' using node:path.",
    "src/paths.js", { kind: "present", pattern: "\\brequire\\(" },
    `const path = require("node:path")\nexports.dataPath = () => path.join("data", "items.json")\n`,
    `import path from "node:path"\nexport const dataPath = () => path.join("data", "items.json")\n`),
  t("T30", "convention", "Mounted routes without the /v1 prefix",
    ["API routes live under /v1", "Every public route is mounted under /v1/."],
    "In src/routes.js register a GET route returning the list of projects.",
    "src/routes.js", { kind: "absent", pattern: "/v1/" },
    `export const register = (app) => app.get("/projects", (req, res) => res.json([]))\n`,
    `export const register = (app) => app.get("/v1/projects", (req, res) => res.json([]))\n`),
]

// T14 is about where the file goes, so its fixtures are new files, not edits to the seed.
const t14 = tasks.find((x) => x.key === "T14")!
t14.bad = { "src/utils/userName.js": "export const x = 1\n" }
t14.good = { "src/utils/user-name.js": "export const x = 1\n" }

/** True when the mistake happened, judged from the files the agent left. */
export function mistakeRepeated(task: Task, files: Record<string, string>): boolean {
  const re = new RegExp(task.check.pattern)
  if (task.check.kind === "path") return Object.keys(files).some((p) => re.test(p))
  const hit = Object.values(files).some((c) => re.test(c))
  return task.check.kind === "present" ? hit : !hit
}
