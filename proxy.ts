import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isProtectedRoute = createRouteMatcher([
  "/onboarding(.*)",
  "/memories(.*)",
  "/keys(.*)",
  "/connect(.*)",
  "/recall(.*)",
  "/eval(.*)",
  "/design-system(.*)",
]);
// Dashboard screens and onboarding steps 2 and 3 read team data, so they need
// an active team. /onboarding itself (step 1) works with or without one.
const needsTeam = createRouteMatcher([
  "/memories(.*)",
  "/keys(.*)",
  "/connect(.*)",
  "/recall(.*)",
  "/eval(.*)",
  "/onboarding/key(.*)",
  "/onboarding/connect(.*)",
]);

// Protects only the routes above; signed-out visitors go to /sign-in.
// Keep /api/mcp unprotected: agents have no Clerk session and authenticate
// with their Team Brain key, which Convex verifies.
export default clerkMiddleware(async (auth, req) => {
  if (!isProtectedRoute(req)) return;
  const { orgId } = await auth.protect();
  if (needsTeam(req) && !orgId) {
    return NextResponse.redirect(new URL("/onboarding", req.url));
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
