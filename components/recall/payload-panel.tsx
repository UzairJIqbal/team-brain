"use client"

import { useState } from "react"

import { LIMITS } from "@/convex/lib/validators"
import { CodeBlock, CodeToken } from "@/components/tb/code-block"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import type { RecallMemory } from "./recall-result"

type View = "json" | "text"

// Keys, strings and numbers in pretty-printed JSON.
const TOKEN = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?)/g

function colorize(json: string): React.ReactNode[] {
  const out: React.ReactNode[] = []
  let last = 0
  for (const m of json.matchAll(TOKEN)) {
    if (m.index > last) out.push(json.slice(last, m.index))
    const [, str, colon, num] = m
    if (str !== undefined) {
      out.push(<CodeToken key={m.index} kind={colon ? "string" : "keyword"}>{str}</CodeToken>, colon ?? "")
    } else {
      out.push(<span key={m.index} className="text-failed">{num}</span>)
    }
    last = m.index + m[0].length
  }
  out.push(json.slice(last))
  return out
}

// The first memory in full, then "… N more", so the panel stays short.
function preview(memories: RecallMemory[]): string {
  const [first, ...rest] = memories
  if (first === undefined) return "[]"
  const lines = JSON.stringify([first], null, 2).split("\n")
  if (rest.length === 0) return lines.join("\n")
  lines[lines.length - 2] += ","
  lines.splice(lines.length - 1, 0, `  … ${rest.length} more`)
  return lines.join("\n")
}

/**
 * Exactly what the MCP recall tool puts in the agent's context: its result
 * array as JSON text, with the token cost of sending it.
 */
function PayloadPanel({ memories }: { memories: RecallMemory[] }) {
  const [view, setView] = useState<View>("json")
  // The wire format is compact JSON; "JSON" is the same data, indented.
  const compact = JSON.stringify(memories)
  const pretty = JSON.stringify(memories, null, 2)
  // About four characters a token. An estimate, not a tokenizer.
  const tokens = Math.round(compact.length / 4)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="type-h3 text-[17px]">What the agent receives</h2>
        <ToggleGroup
          variant="segment"
          spacing={0}
          value={[view]}
          onValueChange={(next) => next[0] && setView(next[0] as View)}
          aria-label="Payload format"
        >
          <ToggleGroupItem value="json" variant="segment">JSON</ToggleGroupItem>
          <ToggleGroupItem value="text" variant="segment">Text</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {view === "json" ? (
        <CodeBlock code={pretty} className="max-h-[480px] overflow-auto">
          {colorize(preview(memories))}
        </CodeBlock>
      ) : (
        <CodeBlock code={compact} className="max-h-[480px] overflow-auto">
          <span className="break-all whitespace-pre-wrap">{compact}</span>
        </CodeBlock>
      )}
      <div className="rounded-panel border bg-card px-4 py-3.5">
        <p className="type-small">
          <b className="font-semibold tabular-nums">{tokens.toLocaleString("en-US")}</b> tokens added to the
          agent&rsquo;s context
          <span className="text-ink-3"> (estimate)</span>
        </p>
        <p className="type-xs mt-1 text-ink-3">
          Bodies are trimmed to {LIMITS.recallBodyMax} characters. Open a card to read the full text.
        </p>
      </div>
    </div>
  )
}

export { PayloadPanel }
