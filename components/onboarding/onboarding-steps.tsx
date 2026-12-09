import { cn } from "cn"

const steps = ["Name your team", "Create an agent key", "Connect an agent"] as const

/**
 * The 3-step indicator in the onboarding top bar. The active step is amber;
 * on small screens only the active step keeps its label.
 */
function OnboardingSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol aria-label="Setup progress" className="mx-auto flex items-center gap-4 md:gap-7">
      {steps.map((label, i) => {
        const step = i + 1
        const active = step === current
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className={cn(
              "flex items-center gap-2.5 font-medium",
              active ? "text-foreground" : "text-ink-3"
            )}
          >
            <span
              aria-hidden
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full border font-mono text-[10px]",
                active ? "border-lamp bg-lamp text-on-lamp" : "border-line-2"
              )}
            >
              {step}
            </span>
            <span className={cn(!active && "sr-only md:not-sr-only")}>{label}</span>
          </li>
        )
      })}
    </ol>
  )
}

export { OnboardingSteps }
