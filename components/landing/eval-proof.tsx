import { landingLinks } from "@/components/landing/site-nav"

// Numbers from eval/runs/2026-12-13-sonnet-5-5.md (30 frozen tasks, Claude Sonnet 5.5).
const stats = [
  { before: "16", after: "5", caption: "repeated mistakes across 30 paired tasks" },
  { before: "53%", after: "17%", caption: "repeat-mistake rate, same model, same tasks" },
  { after: "p = 0.003", caption: "paired McNemar test (11 fixed, 0 made worse)" },
]

/** "Does it actually help?" headline numbers, from a single recorded run. */
function EvalProof() {
  return (
    <section id="eval" aria-labelledby="eval-heading" className="scroll-mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="eval-heading" className="type-h2">
          Does it actually help? We measured.
        </h2>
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
      <p className="mt-3 text-[13px] text-ink-3">
        One run, one model (Claude Sonnet 5.5), 30 frozen tasks.{" "}
        <a href={landingLinks.report} rel="noreferrer" className="underline underline-offset-2">
          Read the full report
        </a>
        .
      </p>
    </section>
  )
}

export { EvalProof }
