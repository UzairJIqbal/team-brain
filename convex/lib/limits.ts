import { RateLimiter, DAY } from "@convex-dev/rate-limiter";
import { components } from "../_generated/api";

// Per-organization daily caps, keyed by orgId, so a looping agent can't burn
// the free tier. `remember` also covers `supersede`; `embed` covers memory and
// recall-query embeddings.
export const rateLimiter = new RateLimiter(components.rateLimiter, {
  remember: { kind: "fixed window", rate: 200, period: DAY },
  embed: { kind: "fixed window", rate: 500, period: DAY },
});
