import { clerkMiddleware } from "@clerk/nextjs/server";

// Protects nothing by default; pages opt in with `await auth.protect()`.
// Keep /api/mcp unprotected: agents have no Clerk session and authenticate
// with their Team Brain key, which Convex verifies.
export default clerkMiddleware();

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
