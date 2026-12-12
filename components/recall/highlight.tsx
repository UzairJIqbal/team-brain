import { Fragment } from "react"

// Words too common to be worth marking in a task description.
const SKIP = new Set(["that", "this", "with", "from", "into", "have", "when", "then", "than", "your", "will", "should"])

/** The words of a recall query worth marking in results: 4+ letters, no filler. */
export function queryTerms(query: string): string[] {
  const words = query.toLowerCase().match(/[\p{L}\p{N}_]{4,}/gu) ?? []
  return [...new Set(words.filter((w) => !SKIP.has(w)))]
}

/** `text` with whole-word matches of `terms` wrapped in <mark>. */
function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (terms.length === 0) return <>{text}</>
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_])(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\p{N}_])`,
    "giu",
  )
  // split() with one capture group puts every match at an odd index.
  return (
    <>
      {text.split(pattern).map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-[2px] bg-lamp/20 px-px text-lamp-ink">
            {part}
          </mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  )
}

export { Highlight }
