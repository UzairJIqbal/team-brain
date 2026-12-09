import { v } from "convex/values";
import { internal } from "./_generated/api";
import { env, internalAction } from "./_generated/server";
import { EMBEDDING_DIMENSIONS } from "./schema";

const MODEL = "gemini-embedding-001";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:embedContent`;
const BACKFILL_BATCH = 50;

export type EmbedTask = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

export function embeddingsEnabled(): boolean {
  return Boolean(env.GEMINI_API_KEY);
}

// Returns a unit-length vector, or null on any failure (logged, never thrown),
// so callers can fall back to full text search.
export async function embedText(text: string, taskType: EmbedTask): Promise<number[] | null> {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("GEMINI_API_KEY is not set; skipping embedding");
    return null;
  }
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        content: { parts: [{ text }] },
        taskType,
        outputDimensionality: EMBEDDING_DIMENSIONS,
      }),
    });
    if (!res.ok) {
      console.error(`Gemini embedding failed: HTTP ${res.status}`);
      return null;
    }
    const values = parseEmbedding(await res.json());
    if (values === null) {
      console.error("Gemini embedding response had an unexpected shape");
      return null;
    }
    return normalize(values);
  } catch (error) {
    console.error("Gemini embedding request errored", error);
    return null;
  }
}

// Expected: { embedding: { values: number[] } }.
function parseEmbedding(json: unknown): number[] | null {
  if (typeof json !== "object" || json === null) return null;
  const embedding = (json as { embedding?: unknown }).embedding;
  if (typeof embedding !== "object" || embedding === null) return null;
  const values = (embedding as { values?: unknown }).values;
  if (
    !Array.isArray(values) ||
    values.length !== EMBEDDING_DIMENSIONS ||
    !values.every((x) => typeof x === "number" && Number.isFinite(x))
  ) {
    return null;
  }
  return values as number[];
}

// gemini-embedding-001 is only pre-normalized at 3072 dimensions.
function normalize(values: number[]): number[] {
  const norm = Math.sqrt(values.reduce((sum, x) => sum + x * x, 0));
  return norm === 0 ? values : values.map((x) => x / norm);
}

// Scheduled by the memory insert. The cap was already consumed there.
export const embedMemory = internalAction({
  args: { memoryId: v.id("memories") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const memory = await ctx.runQuery(internal.memories.getForEmbedding, {
      memoryId: args.memoryId,
    });
    if (memory === null || memory.hasEmbedding) return null;
    const embedding = await embedText(memory.text, "RETRIEVAL_DOCUMENT");
    if (embedding !== null) {
      await ctx.runMutation(internal.memories.setEmbedding, {
        memoryId: args.memoryId,
        embedding,
        text: memory.text,
      });
    }
    return null;
  },
});

// Run by hand (`npx convex run embeddings:backfillEmbeddings`) to embed
// memories whose embedding failed or was capped. Respects the daily cap.
export const backfillEmbeddings = internalAction({
  args: {},
  returns: v.object({ embedded: v.number(), skipped: v.number() }),
  handler: async (ctx) => {
    if (!embeddingsEnabled()) {
      console.warn("GEMINI_API_KEY is not set; nothing to backfill");
      return { embedded: 0, skipped: 0 };
    }
    const missing = await ctx.runQuery(internal.memories.missingEmbeddings, {
      limit: BACKFILL_BATCH,
    });
    let embedded = 0;
    let skipped = 0;
    for (const { memoryId, orgId } of missing) {
      // Re-check first: the scheduled embedding may have landed meanwhile.
      const memory = await ctx.runQuery(internal.memories.getForEmbedding, { memoryId });
      const allowed =
        memory !== null &&
        !memory.hasEmbedding &&
        (await ctx.runMutation(internal.memories.consumeEmbed, { orgId }));
      const embedding = allowed ? await embedText(memory.text, "RETRIEVAL_DOCUMENT") : null;
      if (embedding === null || memory === null) {
        skipped++;
        continue;
      }
      await ctx.runMutation(internal.memories.setEmbedding, { memoryId, embedding, text: memory.text });
      embedded++;
    }
    return { embedded, skipped };
  },
});
