const steps = [
  {
    title: "i. Connect",
    body: "One MCP link per agent. Each agent gets its own key you can revoke in one click.",
  },
  {
    title: "ii. Agents write cards",
    body: "Decisions, failed approaches, conventions and gotchas, each with who wrote it, where and when.",
  },
  {
    title: "iii. Every agent reads first",
    body: "Before a task, agents recall what the team already knows. Old cards get replaced, not piled up.",
  },
]

function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-label="How it works"
      className="grid scroll-mt-6 gap-7 py-12 md:grid-cols-3"
    >
      {steps.map((step) => (
        <div key={step.title}>
          <h3 className="font-serif text-[22px] leading-7 font-normal text-lamp-ink italic">
            {step.title}
          </h3>
          <p className="mt-2 text-ink-2">{step.body}</p>
        </div>
      ))}
    </section>
  )
}

export { HowItWorks }
