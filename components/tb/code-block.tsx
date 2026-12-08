"use client"

import * as React from "react"
import { cn } from "cn"

/**
 * Sunken mono block with a Copy button. `code` is what gets copied; `children`
 * (optional) is the highlighted rendering, built from `CodeToken`s. Use
 * `tone="alt"` for a second block that sits right under the first.
 */
function CodeBlock({
  code,
  tone = "default",
  children,
  className,
}: {
  code: string
  tone?: "default" | "alt"
  children?: React.ReactNode
  className?: string
}) {
  const [status, setStatus] = React.useState<"idle" | "copied" | "failed">(
    "idle"
  )

  React.useEffect(() => {
    if (status === "idle") return
    const timer = setTimeout(() => setStatus("idle"), 1600)
    return () => clearTimeout(timer)
  }, [status])

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setStatus("copied")
    } catch {
      setStatus("failed")
    }
  }

  return (
    <div
      data-slot="code-block"
      className={cn(
        "relative rounded-panel border text-code-foreground",
        tone === "alt" ? "bg-secondary/60" : "bg-sunken",
        className
      )}
    >
      <pre className="overflow-x-auto py-3.5 pr-20 pl-4 font-mono text-[13px] leading-5 tracking-[-0.02em]">
        <code>{children ?? code}</code>
      </pre>
      <button
        type="button"
        onClick={copy}
        className="absolute top-2.5 right-2.5 rounded-[5px] border border-input bg-secondary px-2 py-0.5 font-sans text-xs text-ink-2 hover:text-foreground"
      >
        {status === "copied" ? "Copied" : status === "failed" ? "Select to copy" : "Copy"}
      </button>
      <span aria-live="polite" className="sr-only">
        {status === "copied" ? "Copied to clipboard" : ""}
      </span>
    </div>
  )
}

const tokenClass = {
  keyword: "text-code-keyword",
  string: "text-code-string",
  comment: "text-code-comment",
} as const

function CodeToken({
  kind,
  children,
}: {
  kind: keyof typeof tokenClass
  children: React.ReactNode
}) {
  return <span className={tokenClass[kind]}>{children}</span>
}

export { CodeBlock, CodeToken }
