import type { AuthConfig } from "convex/server";

// Accept Clerk session tokens for this deployment. The issuer is the Clerk
// Frontend API URL, stored in Convex env (`npx convex env set`). The audience
// "convex" is added by Clerk's native Convex integration.
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
