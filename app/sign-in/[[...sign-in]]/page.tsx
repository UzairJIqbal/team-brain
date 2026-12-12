import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AwayPanel } from "@/components/auth/away-panel";
import { authAppearance } from "@/components/auth/clerk-appearance";
import { Logo } from "@/components/tb/logo";

export const metadata: Metadata = {
  title: "Sign in · Team Brain",
};

export default function SignInPage() {
  return (
    <div className="grid min-h-screen flex-1 grid-cols-[minmax(0,1fr)] lg:grid-cols-2">
      <div className="flex min-w-0 flex-col px-4 py-8 sm:px-14">
        <Link
          href="/"
          className="flex w-fit items-center gap-2 font-serif text-[22px] leading-none text-foreground"
        >
          <Logo />
          Team Brain
        </Link>
        <main className="m-auto w-full max-w-100 min-w-0 py-10">
          <h1 className="type-h1">Welcome back</h1>
          <p className="mt-2 text-ink-2">Sign in to see what your agents learned.</p>
          <div className="mt-6">
            {/* Clerk reads the URL; cacheComponents needs it inside Suspense. */}
            <Suspense>
              <SignIn appearance={authAppearance} fallbackRedirectUrl="/memories" />
            </Suspense>
          </div>
        </main>
      </div>
      <AwayPanel />
    </div>
  );
}
