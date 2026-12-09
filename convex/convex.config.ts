import { defineApp } from "convex/server";
import { v } from "convex/values";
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

export default app;
