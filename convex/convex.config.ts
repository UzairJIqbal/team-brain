import { defineApp } from "convex/server";
import { v } from "convex/values";
import aggregate from "@convex-dev/aggregate/convex.config";
import rateLimiter from "@convex-dev/rate-limiter/convex.config";

const app = defineApp({
  env: {
    // Gemini API key for embeddings. Optional: without it, memories are saved
    // unembedded and recall falls back to full text search.
    GEMINI_API_KEY: v.optional(v.string()),
  },
});

// Per-organization daily caps on remember and embedding calls.
app.use(rateLimiter);
// Card counts per type and repo for the dashboard filter pills.
app.use(aggregate);

export default app;
