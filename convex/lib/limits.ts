import { RateLimiter, DAY, MINUTE } from "@convex-dev/rate-limiter";
import { components } from "../_generated/api";

// Per-organization daily caps, keyed by orgId, so a looping agent can't burn
// the free tier. `remember` also covers `supersede`; `embed` covers memory and
// recall-query embeddings.
export const rateLimiter = new RateLimiter(components.rateLimiter, {
  remember: { kind: "fixed window", rate: 200, period: DAY },
  embed: { kind: "fixed window", rate: 500, period: DAY },
  // Dashboard recall playground. Searches are throttled per person; the
  // embedding share is a per-org slice of `embed`, so trying queries can't use
  // up what the team's agents need.
  playground: { kind: "token bucket", rate: 20, period: MINUTE, capacity: 10 },
  playgroundEmbed: { kind: "fixed window", rate: 150, period: DAY },
});
