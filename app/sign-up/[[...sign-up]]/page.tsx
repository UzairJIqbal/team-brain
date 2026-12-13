import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";

export default function SignUpPage() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Suspense>
        {/* Stack the providers: the shared "Continue with …" labels don't fit side by side. */}
        <SignUp appearance={{ elements: { socialButtons: "flex flex-col gap-2.5" } }} fallbackRedirectUrl="/memories" />
      </Suspense>
    </div>
  );
}
