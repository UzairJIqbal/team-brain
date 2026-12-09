import { UserButton } from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";

import { OnboardingSteps } from "@/components/onboarding/onboarding-steps";
import { TeamForm } from "@/components/onboarding/team-form";
import { Logo } from "@/components/tb/logo";

export const metadata: Metadata = {
  title: "Create your team · Team Brain",
};

// Signed-in only: proxy.ts protects /onboarding.
export default function OnboardingPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex h-16 items-center gap-4 border-b bg-background px-4 sm:px-10">
        <Link
          href="/"
          aria-label="Team Brain home"
          className="flex shrink-0 items-center gap-2 font-serif text-[22px] leading-none text-foreground"
        >
          <Logo />
          <span className="hidden sm:inline">Team Brain</span>
        </Link>
        <OnboardingSteps current={1} />
        <div className="flex size-6 shrink-0 items-center justify-center">
          <UserButton appearance={{ elements: { avatarBox: "size-6" } }} />
        </div>
      </header>
      <TeamForm />
    </div>
  );
}
