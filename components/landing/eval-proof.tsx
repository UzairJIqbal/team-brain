// Sample numbers from the design. Replace with the real eval run before publishing.
const stats = [
  { before: "18", after: "6", caption: "repeated mistakes across 40 paired tasks" },
  { before: "45%", after: "15%", caption: "task failure rate, same model, same tasks" },
  { after: "p = 0.003", caption: "paired McNemar test (13 fixed, 1 broken)" },
]

/** "Does it actually help?" headline numbers, clearly labelled as sample data. */
function EvalProof() {
  return (
    <section id="eval" aria-labelledby="eval-heading" className="scroll-mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="eval-heading" className="type-h2">
          Does it actually help? We measured.
        </h2>
        <span className="rounded-sm border border-dashed border-line-2 px-1.5 py-0.5 font-mono text-[10px] leading-4 text-ink-3">
          Sample data: replace with your real run
        </span>
      </div>
      <dl className="mt-2 grid border-y md:grid-cols-3">
        {stats.map((stat) => (
          <div
            key={stat.caption}
            className="flex flex-col-reverse border-b px-7 pt-7 pb-6.5 last:border-b-0 md:border-r md:border-b-0 md:last:border-r-0"
          >
            <dt className="mt-2.5 text-ink-2">{stat.caption}</dt>
            <dd className="font-serif text-[56px] leading-[56px]">
              {stat.before ? (
                <>
                  <span className="sr-only">
                    {stat.after}, down from {stat.before}
                  </span>
                  <span aria-hidden>
                    <s className="text-[36px] text-ink-3 decoration-2">{stat.before}</s>{" "}
                    {stat.after}
                  </span>
                </>
              ) : (
                stat.after
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export { EvalProof }
