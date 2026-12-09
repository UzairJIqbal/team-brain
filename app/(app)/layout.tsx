import { AppNav } from "@/components/app/app-nav";

// Signed-in dashboard shell. proxy.ts protects these routes and sends
// people without a team to /onboarding.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <AppNav />
      {children}
    </div>
  );
}
