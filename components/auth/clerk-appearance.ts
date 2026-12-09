import type { SignIn } from "@clerk/nextjs"

type Appearance = NonNullable<React.ComponentProps<typeof SignIn>["appearance"]>

/**
 * Clerk's prebuilt card restyled to the design. Utilities win because Clerk's
 * own styles sit in the lower "clerk" CSS layer (app/globals.css).
 *
 * The page renders the heading, so Clerk's header is hidden. `cardBox` is the
 * visible card; the footer action sits inside it and Clerk's "Secured by"
 * row is lifted out to sit just under it, as in the design.
 */
export const authAppearance: Appearance = {
  options: {
    socialButtonsVariant: "blockButton",
    socialButtonsPlacement: "top",
  },
  elements: {
    rootBox: "w-full",
    cardBox:
      "relative w-full max-w-none overflow-visible rounded-modal border bg-surface shadow-pop",
    card: "w-full max-w-none gap-0 rounded-none border-0 bg-transparent px-5 pt-5 pb-0 shadow-none sm:px-7 sm:pt-7",
    header: "hidden",
    main: "gap-0",
    socialButtonsRoot: "gap-0",
    socialButtons: "flex flex-col gap-2.5",
    socialButtonsBlockButton:
      "h-10 gap-2.5 rounded-control border border-line-2 bg-raised shadow-none hover:border-ink-3 hover:bg-raised",
    socialButtonsBlockButtonText: "text-sm font-medium text-foreground",
    dividerRow: "my-4.5 gap-3",
    dividerLine: "bg-line",
    dividerText: "text-xs text-ink-3",
    form: "gap-4",
    formFieldLabel: "mb-1.5 text-[13px] leading-[18px] font-medium text-foreground",
    formFieldInput:
      "h-10 rounded-control border border-line-2 bg-surface px-2.5 text-sm text-foreground shadow-none",
    formButtonPrimary:
      "h-10 w-full rounded-control bg-lamp text-sm font-medium text-on-lamp shadow-none hover:bg-lamp-ink",
    buttonArrowIcon: "hidden",
    footer: "gap-0 border-0 bg-none bg-transparent px-5 pt-4 pb-5 shadow-none sm:px-7 sm:pb-7",
    footerAction: "justify-center p-0",
    footerActionText: "text-[13px] leading-[18px] text-ink-3",
    footerActionLink: "text-[13px] leading-[18px] font-normal text-lamp-ink hover:text-lamp",
    // "Secured by Clerk · Development mode", one line under the card.
    footerItem: [
      "absolute inset-x-0 top-full mt-3.5 border-0 bg-transparent p-0 text-xs text-ink-3",
      "[&_[data-clerk-dev-mode-overlay]]:hidden",
      "[&>div:last-child]:flex-row [&>div:last-child]:items-center [&>div:last-child]:justify-center [&>div:last-child]:gap-1.5 [&>div:last-child]:p-0",
      "[&>div:last-child>*]:w-auto [&>div:last-child>*]:flex-none [&>div:last-child>*]:whitespace-nowrap",
      "[&_p]:text-xs [&_p]:font-normal [&_p]:text-ink-3 [&_a]:text-ink-3",
      "[&_[data-clerk-dev-mode-notice]]:m-0 [&_[data-clerk-dev-mode-notice]]:before:mr-1.5 [&_[data-clerk-dev-mode-notice]]:before:content-['·']",
    ].join(" "),
  },
}

/** Copy changes for Clerk's components. Passed to ClerkProvider. */
export const authLocalization = {
  // Full "Continue with Google" even when two providers share the card.
  socialButtonsBlockButtonManyInView: "Continue with {{provider|titleize}}",
  signIn: {
    start: {
      actionText: "No account?",
      actionLink: "Create a team brain",
    },
  },
}
