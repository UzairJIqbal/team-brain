/// <reference types="vite/client" />
import aggregate from "@convex-dev/aggregate/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { hashKey } from "./lib/keys";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

function setup() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  aggregate.register(t);
  const orgA = t.withIdentity({ subject: "user_a", o: { id: "org_a", rol: "admin" } });
  const orgB = t.withIdentity({ subject: "user_b", o: { id: "org_b", rol: "admin" } });
  return { t, orgA, orgB };
}

type Setup = ReturnType<typeof setup>;

async function newKey(as: Setup["orgA"], label = "Claude Code on test") {
  return await as.action(api.agentKeys.create, { label });
}

const memory = {
  type: "failed_approach" as const,
  title: "pnpm dlx breaks the codegen step",
  body: "Running codegen through pnpm dlx resolves a different version. Use the local binary.",
  repo: "acme/web",
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("org helper", () => {
  test("rejects callers with no identity or no active org", async () => {
    const { t } = setup();
    await expect(t.query(api.agentKeys.list, {})).rejects.toThrow(/Not signed in/);
    await expect(
      t.withIdentity({ subject: "user_c" }).query(api.agentKeys.list, {}),
    ).rejects.toThrow(/No active organization/);
  });
});

describe("agent keys", () => {
  test("create returns the raw key once and stores only its hash", async () => {
    const { t, orgA } = setup();
    const { keyId, rawKey, keyPrefix } = await newKey(orgA);
    expect(rawKey).toMatch(/^tb_live_[A-Za-z0-9_-]{43}$/);
    expect(rawKey.startsWith(keyPrefix)).toBe(true);

    const stored = await t.run((ctx) => ctx.db.get(keyId));
    expect(stored?.keyHash).toBe(await hashKey(rawKey));
    expect(JSON.stringify(stored)).not.toContain(rawKey);
    expect(stored?.orgId).toBe("org_a");
    expect(stored?.createdBy).toBe("user_a");

    const listed = await orgA.query(api.agentKeys.list, {});
    expect(listed).toHaveLength(1);
    expect(listed[0]).not.toHaveProperty("keyHash");
  });

  test("rejects an empty label", async () => {
    const { orgA } = setup();
    await expect(newKey(orgA, "  ")).rejects.toThrow(/Label must be/);
  });

  test("another org can't list or revoke the key", async () => {
    const { orgA, orgB } = setup();
    const { keyId } = await newKey(orgA);
    expect(await orgB.query(api.agentKeys.list, {})).toEqual([]);
    await expect(orgB.mutation(api.agentKeys.revoke, { keyId })).rejects.toThrow(/Key not found/);
  });

  test("a revoked or unknown key is refused and touches no data", async () => {
    const { t, orgA } = setup();
    const { keyId, rawKey } = await newKey(orgA);
    await orgA.mutation(api.agentKeys.revoke, { keyId });

    await expect(t.action(api.mcp.remember, { apiKey: rawKey, ...memory })).rejects.toThrow(
      /Invalid or revoked agent key/,
    );
    await expect(t.action(api.mcp.recall, { apiKey: rawKey, query: "codegen" })).rejects.toThrow(
      /Invalid or revoked agent key/,
    );
    await expect(
      t.action(api.mcp.remember, { apiKey: "tb_not-a-real-key", ...memory }),
    ).rejects.toThrow(/Invalid or revoked agent key/);

    const memories = await t.run((ctx) => ctx.db.query("memories").collect());
    expect(memories).toEqual([]);
    const key = await t.run((ctx) => ctx.db.get(keyId));
    expect(key?.lastUsedAt).toBeUndefined();
  });
});

describe("remember", () => {
  test("saves a memory with provenance and marks the key used", async () => {
    const { t, orgA } = setup();
    const { keyId, rawKey } = await newKey(orgA, "Codex on CI");
    const { id } = await t.action(api.mcp.remember, {
      apiKey: rawKey,
      ...memory,
      files: ["package.json", "package.json"],
      commitSha: "abc123",
      sessionId: "s-1",
      tags: ["tooling"],
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const saved = await orgA.query(api.memories.get, { id });
    expect(saved).toMatchObject({
      type: "failed_approach",
      repo: "acme/web",
      files: ["package.json"],
      commitSha: "abc123",
      sessionId: "s-1",
      agentKeyId: keyId,
      agentLabel: "Codex on CI",
      hasEmbedding: false,
    });
    expect(saved).not.toHaveProperty("embedding");
    const key = await t.run((ctx) => ctx.db.get(keyId));
    expect(key?.lastUsedAt).toBeTypeOf("number");
  });

  test("validates input caps with a fixable message", async () => {
    const { t, orgA } = setup();
    const { rawKey } = await newKey(orgA);
    await expect(
      t.action(api.mcp.remember, { apiKey: rawKey, ...memory, body: "x".repeat(4001) }),
    ).rejects.toThrow(/body is too long: max 4000/);
    await expect(
      t.action(api.mcp.remember, { apiKey: rawKey, ...memory, title: "   " }),
    ).rejects.toThrow(/title is required/);
    await expect(
      t.action(api.mcp.remember, {
        apiKey: rawKey,
        ...memory,
        tags: Array.from({ length: 21 }, (_, i) => `t${i}`),
      }),
    ).rejects.toThrow(/Too many tags/);
  });

  test("enforces the per-org daily cap", async () => {
    const { t, orgA, orgB } = setup();
    const { rawKey } = await newKey(orgA);
    const { rawKey: keyB } = await newKey(orgB);
    for (let i = 0; i < 200; i++) {
      await t.action(api.mcp.remember, { apiKey: rawKey, ...memory, title: `m${i}` });
    }
    await expect(t.action(api.mcp.remember, { apiKey: rawKey, ...memory })).rejects.toThrow(
      /Daily memory limit reached/,
    );
    // Another org has its own cap.
    await expect(t.action(api.mcp.remember, { apiKey: keyB, ...memory })).resolves.toBeDefined();
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  });
});

describe("recall, listDecisions and supersede", () => {
  async function seed(s: Setup) {
    const { t, orgA, orgB } = s;
    const { rawKey: keyA } = await newKey(orgA);
    const { rawKey: keyB } = await newKey(orgB);
    const { id: failedA } = await t.action(api.mcp.remember, { apiKey: keyA, ...memory });
    const { id: decisionA } = await t.action(api.mcp.remember, {
      apiKey: keyA,
      type: "decision",
      title: "Use the local codegen binary",
      body: "We call codegen through pnpm exec so the lockfile version runs.",
      repo: "acme/web",
    });
    const { id: secretB } = await t.action(api.mcp.remember, {
      apiKey: keyB,
      type: "decision",
      title: "Org B codegen secret plan",
      body: "Org B private decision about codegen.",
      repo: "acme/web",
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    return { keyA, keyB, failedA, decisionA, secretB };
  }

  test("recall returns only the caller's org, trimmed and with provenance", async () => {
    const s = setup();
    const { keyA, keyB, secretB } = await seed(s);

    const itemsA = await s.t.action(api.mcp.recall, { apiKey: keyA, query: "codegen" });
    expect(itemsA.length).toBe(2);
    expect(itemsA.map((i) => i.id)).not.toContain(secretB);
    expect(itemsA[0].provenance.agent).toBe("Claude Code on test");
    expect(itemsA[0]).not.toHaveProperty("embedding");

    const itemsB = await s.t.action(api.mcp.recall, { apiKey: keyB, query: "codegen" });
    expect(itemsB.map((i) => i.id)).toEqual([secretB]);
  });

  test("recall filters by repo and type, and validates limit", async () => {
    const s = setup();
    const { keyA, decisionA } = await seed(s);
    const decisions = await s.t.action(api.mcp.recall, {
      apiKey: keyA,
      query: "codegen",
      types: ["decision"],
    });
    expect(decisions.map((i) => i.id)).toEqual([decisionA]);
    const otherRepo = await s.t.action(api.mcp.recall, {
      apiKey: keyA,
      query: "codegen",
      repo: "acme/api",
    });
    expect(otherRepo).toEqual([]);
    await expect(
      s.t.action(api.mcp.recall, { apiKey: keyA, query: "codegen", limit: 21 }),
    ).rejects.toThrow(/limit must be/);
  });

  test("listDecisions returns active decisions for the caller's org only", async () => {
    const s = setup();
    const { keyA, keyB, decisionA, secretB } = await seed(s);
    const a = await s.t.action(api.mcp.listDecisions, { apiKey: keyA, repo: "acme/web" });
    expect(a.items.map((i) => i.id)).toEqual([decisionA]);
    const b = await s.t.action(api.mcp.listDecisions, { apiKey: keyB });
    expect(b.items.map((i) => i.id)).toEqual([secretB]);
  });

  test("supersede hides the old memory from recall and listDecisions", async () => {
    const s = setup();
    const { keyA, decisionA } = await seed(s);
    const { id: newId } = await s.t.action(api.mcp.supersede, {
      apiKey: keyA,
      oldId: decisionA,
      type: "decision",
      title: "Use the codegen script in package.json",
      body: "pnpm codegen now wraps the local binary.",
    });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);

    const old = await s.orgA.query(api.memories.get, { id: decisionA });
    expect(old?.supersededBy).toBe(newId);
    const replacement = await s.orgA.query(api.memories.get, { id: newId });
    expect(replacement?.repo).toBe("acme/web");

    const recalled = await s.t.action(api.mcp.recall, { apiKey: keyA, query: "codegen" });
    expect(recalled.map((i) => i.id)).not.toContain(decisionA);
    const listed = await s.t.action(api.mcp.listDecisions, { apiKey: keyA, repo: "acme/web" });
    expect(listed.items.map((i) => i.id)).toEqual([newId]);

    await expect(
      s.t.action(api.mcp.supersede, { apiKey: keyA, oldId: decisionA, ...memory }),
    ).rejects.toThrow(/already replaced/);
  });

  test("supersede refuses another org's memory and malformed ids", async () => {
    const s = setup();
    const { keyB, decisionA } = await seed(s);
    await expect(
      s.t.action(api.mcp.supersede, { apiKey: keyB, oldId: decisionA, ...memory }),
    ).rejects.toThrow(/No memory with id/);
    await expect(
      s.t.action(api.mcp.supersede, { apiKey: keyB, oldId: "nope", ...memory }),
    ).rejects.toThrow(/No memory with id/);
    const untouched = await s.orgA.query(api.memories.get, { id: decisionA });
    expect(untouched?.supersededBy).toBeUndefined();
  });
});

describe("dashboard memories", () => {
  async function seedOne(s: Setup) {
    const { rawKey } = await newKey(s.orgA);
    const { id } = await s.t.action(api.mcp.remember, { apiKey: rawKey, ...memory });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    return { rawKey, id };
  }

  test("org B can't list, get or delete org A's memories", async () => {
    const s = setup();
    const { id } = await seedOne(s);
    const page = { numItems: 10, cursor: null };

    expect((await s.orgA.query(api.memories.list, { paginationOpts: page })).page).toHaveLength(1);
    expect((await s.orgB.query(api.memories.list, { paginationOpts: page })).page).toEqual([]);
    expect(await s.orgB.query(api.memories.get, { id })).toBeNull();
    await expect(s.orgB.mutation(api.memories.remove, { id })).rejects.toThrow(/Memory not found/);
    expect(await s.orgA.query(api.memories.get, { id })).not.toBeNull();
  });

  test("list filters by repo and type", async () => {
    const s = setup();
    await seedOne(s);
    const page = { numItems: 10, cursor: null };
    const byRepo = await s.orgA.query(api.memories.list, { paginationOpts: page, repo: "acme/api" });
    expect(byRepo.page).toEqual([]);
    const byType = await s.orgA.query(api.memories.list, { paginationOpts: page, type: "gotcha" });
    expect(byType.page).toEqual([]);
  });

  test("deleting a replacement reactivates the memory it replaced", async () => {
    const s = setup();
    const { rawKey, id } = await seedOne(s);
    const { id: newId } = await s.t.action(api.mcp.supersede, {
      apiKey: rawKey,
      oldId: id,
      ...memory,
      title: "Replacement",
    });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    await s.orgA.mutation(api.memories.remove, { id: newId });
    expect(await s.orgA.query(api.memories.get, { id: newId })).toBeNull();
    const old = await s.orgA.query(api.memories.get, { id });
    expect(old?.supersededBy).toBeUndefined();
  });

  test("deleting the middle of a chain links the oldest card to the newest", async () => {
    const s = setup();
    const { rawKey, id: a } = await seedOne(s);
    const { id: b } = await s.t.action(api.mcp.supersede, { apiKey: rawKey, oldId: a, ...memory, title: "B" });
    const { id: c } = await s.t.action(api.mcp.supersede, { apiKey: rawKey, oldId: b, ...memory, title: "C" });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    await s.orgA.mutation(api.memories.remove, { id: b });
    expect((await s.orgA.query(api.memories.get, { id: a }))?.supersededBy).toBe(c);
    expect((await s.orgA.query(api.memories.counts, {})).all).toBe(1);
  });
});

describe("dashboard counts, detail and edits", () => {
  const page = { numItems: 10, cursor: null };

  async function seed(s: Setup) {
    const { rawKey, keyId } = await newKey(s.orgA);
    const { id: failed } = await s.t.action(api.mcp.remember, { apiKey: rawKey, ...memory });
    const { id: decision } = await s.t.action(api.mcp.remember, {
      apiKey: rawKey,
      type: "decision",
      title: "Zod at the edge, validators inside",
      body: "Two layers on purpose: clear errors for agents, hard guarantees in the backend.",
      repo: "acme/api",
    });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    return { rawKey, keyId, failed, decision };
  }

  test("counts follow insert, supersede, type edits and delete, per repo and per org", async () => {
    const s = setup();
    const { rawKey, failed, decision } = await seed(s);
    const zero = { all: 0, decision: 0, failed_approach: 0, convention: 0, gotcha: 0 };

    expect(await s.orgA.query(api.memories.counts, {})).toEqual({
      ...zero,
      all: 2,
      decision: 1,
      failed_approach: 1,
    });
    expect(await s.orgA.query(api.memories.counts, { repo: "acme/api" })).toEqual({
      ...zero,
      all: 1,
      decision: 1,
    });
    expect(await s.orgB.query(api.memories.counts, {})).toEqual(zero);

    // Supersede: the old card stops counting, the new one counts.
    const { id: replacement } = await s.t.action(api.mcp.supersede, {
      apiKey: rawKey,
      oldId: decision,
      type: "convention",
      title: "Validate twice",
      body: "Zod in the route, Convex validators in functions.",
    });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await s.orgA.query(api.memories.counts, {})).toEqual({
      ...zero,
      all: 2,
      convention: 1,
      failed_approach: 1,
    });

    // Edit that changes the type.
    await s.orgA.mutation(api.memories.update, {
      id: failed,
      type: "gotcha",
      title: memory.title,
      body: memory.body,
    });
    expect(await s.orgA.query(api.memories.counts, {})).toEqual({
      ...zero,
      all: 2,
      convention: 1,
      gotcha: 1,
    });

    // Deleting the replacement brings the decision back.
    await s.orgA.mutation(api.memories.remove, { id: replacement });
    expect(await s.orgA.query(api.memories.counts, {})).toEqual({
      ...zero,
      all: 2,
      decision: 1,
      gotcha: 1,
    });
  });

  test("list hides superseded cards and filters by agent and search", async () => {
    const s = setup();
    const { rawKey, keyId, failed, decision } = await seed(s);
    const other = await newKey(s.orgA, "Codex on CI runner");
    const { id: codexCard } = await s.t.action(api.mcp.remember, {
      apiKey: other.rawKey,
      type: "gotcha",
      title: "Preview URLs need a Clerk origin",
      body: "Sign-in loops on preview deploys until the wildcard origin is added.",
    });
    await s.t.action(api.mcp.supersede, {
      apiKey: rawKey,
      oldId: failed,
      ...memory,
      title: "Run codegen with pnpm exec",
    });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);

    const all = await s.orgA.query(api.memories.list, { paginationOpts: page });
    expect(all.page.map((m) => m._id)).not.toContain(failed);
    expect(all.page).toHaveLength(3);

    const byAgent = await s.orgA.query(api.memories.list, {
      paginationOpts: page,
      agentKeyId: other.keyId,
    });
    expect(byAgent.page.map((m) => m._id)).toEqual([codexCard]);
    const mine = await s.orgA.query(api.memories.list, { paginationOpts: page, agentKeyId: keyId });
    expect(mine.page).toHaveLength(2);

    const found = await s.orgA.query(api.memories.list, { paginationOpts: page, search: "Zod" });
    expect(found.page.map((m) => m._id)).toEqual([decision]);
    // Both the old card and its replacement mention dlx; only the active one shows.
    const dlx = await s.orgA.query(api.memories.list, { paginationOpts: page, search: "dlx" });
    expect(dlx.page).toHaveLength(1);
    expect(dlx.page[0]._id).not.toBe(failed);
    const fromB = await s.orgB.query(api.memories.list, { paginationOpts: page, search: "Zod" });
    expect(fromB.page).toEqual([]);
  });

  test("detail shows replaced cards, the replacement and recalls; org B gets null", async () => {
    const s = setup();
    const { rawKey, decision } = await seed(s);
    const { id: replacement } = await s.t.action(api.mcp.supersede, {
      apiKey: rawKey,
      oldId: decision,
      type: "decision",
      title: "Zod at the route edge, Convex validators inside functions",
      body: "Agents get readable errors from Zod; Convex validators still check every argument.",
    });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    await s.t.action(api.mcp.recall, { apiKey: rawKey, query: "Zod validators" });
    await s.t.action(api.mcp.listDecisions, { apiKey: rawKey });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);

    const d = await s.orgA.query(api.memories.detail, { id: replacement });
    expect(d?.replaced.map((m) => m._id)).toEqual([decision]);
    expect(d?.replacedBy).toBeUndefined();
    expect(d?.recalls.count).toBe(2);
    expect(d?.recalls.capped).toBe(false);
    expect(d?.recalls.latest.map((r) => r.query).sort()).toEqual(["Zod validators", "list_decisions"]);
    expect(d?.recalls.latest[0].agentLabel).toBe("Claude Code on test");
    expect(d?.recalls.latest[0]).not.toHaveProperty("agentKeyId");

    const old = await s.orgA.query(api.memories.detail, { id: decision });
    expect(old?.replacedBy).toEqual({ _id: replacement, title: d?.memory.title });

    expect(await s.orgB.query(api.memories.detail, { id: replacement })).toBeNull();
    expect(await s.orgB.query(api.memories.detail, { id: decision })).toBeNull();
    expect(await s.orgA.query(api.memories.detail, { id: "not-an-id" })).toBeNull();
  });

  test("recall events are written only when something came back, and deleted with the card", async () => {
    const s = setup();
    const { rawKey, failed } = await seed(s);
    await s.t.action(api.mcp.recall, { apiKey: rawKey, query: "nothing matches xyzzy" });
    await s.t.action(api.mcp.recall, { apiKey: rawKey, query: "codegen" });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);

    const events = await s.t.run((ctx) => ctx.db.query("recallEvents").collect());
    expect(events.map((e) => e.memoryId)).toEqual([failed]);
    expect(events[0].orgId).toBe("org_a");

    await s.orgA.mutation(api.memories.remove, { id: failed });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await s.t.run((ctx) => ctx.db.query("recallEvents").collect())).toEqual([]);
  });

  test("update validates, rebuilds search text, clears the embedding and stays in the org", async () => {
    const s = setup();
    const { failed } = await seed(s);
    await s.t.run((ctx) => ctx.db.patch(failed, { embedding: new Array(768).fill(0) }));

    await expect(
      s.orgA.mutation(api.memories.update, { id: failed, type: "gotcha", title: " ", body: "x" }),
    ).rejects.toThrow(/title is required/);
    await expect(
      s.orgA.mutation(api.memories.update, {
        id: failed,
        type: "gotcha",
        title: "t",
        body: "x".repeat(4001),
      }),
    ).rejects.toThrow(/body is too long/);
    await expect(
      s.orgB.mutation(api.memories.update, { id: failed, type: "gotcha", title: "t", body: "b" }),
    ).rejects.toThrow(/Memory not found/);

    await s.orgA.mutation(api.memories.update, {
      id: failed,
      type: "gotcha",
      title: "  Codegen needs the local binary ",
      body: "Use pnpm exec.",
    });
    const stored = await s.t.run((ctx) => ctx.db.get(failed));
    expect(stored?.title).toBe("Codegen needs the local binary");
    expect(stored?.searchText).toBe("Codegen needs the local binary\n\nUse pnpm exec.");
    expect(stored?.embedding).toBeUndefined();
    expect(stored?.agentLabel).toBe("Claude Code on test");
    expect(stored?.repo).toBe("acme/web");
  });

  test("an embedding made from text that has since been edited is dropped", async () => {
    const s = setup();
    const { failed } = await seed(s);
    const before = await s.t.query(internal.memories.getForEmbedding, { memoryId: failed });
    await s.orgA.mutation(api.memories.update, {
      id: failed,
      type: "gotcha",
      title: "Edited",
      body: "New body.",
    });
    const vector = new Array(768).fill(0.1);
    await s.t.mutation(internal.memories.setEmbedding, {
      memoryId: failed,
      embedding: vector,
      text: before!.text,
    });
    expect((await s.t.run((ctx) => ctx.db.get(failed)))?.embedding).toBeUndefined();
    await s.t.mutation(internal.memories.setEmbedding, {
      memoryId: failed,
      embedding: vector,
      text: "Edited\n\nNew body.",
    });
    expect((await s.t.run((ctx) => ctx.db.get(failed)))?.embedding).toEqual(vector);
  });
});

describe("onboarding", () => {
  test("status moves key → connect → done, and back to key on revoke", async () => {
    const s = setup();
    expect(await s.orgA.query(api.onboarding.status, {})).toEqual({
      step: "key",
      isAdmin: true,
      key: null,
    });

    const { keyId, keyPrefix } = await newKey(s.orgA, "Claude Code on my Mac");
    expect(await s.orgA.query(api.onboarding.status, {})).toEqual({
      step: "connect",
      isAdmin: true,
      key: { _id: keyId, label: "Claude Code on my Mac", keyPrefix },
    });
    await s.orgA.mutation(api.agentKeys.revoke, { keyId });
    expect((await s.orgA.query(api.onboarding.status, {})).step).toBe("key");

    const second = await newKey(s.orgA);
    await s.t.action(api.mcp.recall, { apiKey: second.rawKey, query: "auth" });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await s.orgA.query(api.onboarding.status, {})).step).toBe("done");
    // Org B is untouched by org A's progress.
    expect((await s.orgB.query(api.onboarding.status, {})).step).toBe("key");
  });

  test("first recall with no memories still connects, and is never overwritten", async () => {
    const s = setup();
    const { keyId, rawKey } = await newKey(s.orgA, "Codex on CI");
    expect(await s.orgA.query(api.agentKeys.connection, { keyId })).toEqual({
      label: "Codex on CI",
      revoked: false,
      firstCall: null,
    });

    await s.t.action(api.mcp.recall, { apiKey: rawKey, query: "auth" });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    await s.t.action(api.mcp.remember, { apiKey: rawKey, ...memory });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);

    const { firstCall } = await s.orgA.query(api.agentKeys.connection, { keyId });
    expect(firstCall).toMatchObject({ tool: "recall", resultCount: 0 });
  });

  test("first call through remember records one result", async () => {
    const s = setup();
    const { keyId, rawKey } = await newKey(s.orgA);
    await s.t.action(api.mcp.remember, { apiKey: rawKey, ...memory });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    const { firstCall } = await s.orgA.query(api.agentKeys.connection, { keyId });
    expect(firstCall).toMatchObject({ tool: "remember", resultCount: 1 });
  });

  test("first list_decisions counts what it returned", async () => {
    const s = setup();
    const writer = await newKey(s.orgA);
    await s.t.action(api.mcp.remember, {
      apiKey: writer.rawKey,
      type: "decision",
      title: "Use pnpm",
      body: "We use pnpm everywhere.",
      repo: "acme/web",
    });
    const reader = await newKey(s.orgA);
    await s.t.action(api.mcp.listDecisions, { apiKey: reader.rawKey, repo: "acme/web" });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    const { firstCall } = await s.orgA.query(api.agentKeys.connection, { keyId: reader.keyId });
    expect(firstCall).toMatchObject({ tool: "list_decisions", resultCount: 1 });
  });

  test("a failed call records nothing", async () => {
    const s = setup();
    const { keyId, rawKey } = await newKey(s.orgA);
    await s.orgA.mutation(api.agentKeys.revoke, { keyId });
    await expect(s.t.action(api.mcp.recall, { apiKey: rawKey, query: "auth" })).rejects.toThrow(
      /Invalid or revoked/,
    );
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await s.orgA.query(api.agentKeys.connection, { keyId })).toEqual({
      label: "Claude Code on test",
      revoked: true,
      firstCall: null,
    });
  });

  test("members can watch onboarding but not manage keys", async () => {
    const s = setup();
    const member = s.t.withIdentity({ subject: "user_m", o: { id: "org_a", rol: "member" } });
    const { keyId } = await newKey(s.orgA);

    await expect(member.action(api.agentKeys.create, { label: "Mine" })).rejects.toThrow(
      /Only team admins/,
    );
    await expect(member.mutation(api.agentKeys.revoke, { keyId })).rejects.toThrow(/Only team admins/);
    await expect(
      member.mutation(api.agentKeys.setSavedWhere, { keyId, savedWhere: "Notes app" }),
    ).rejects.toThrow(/Only team admins/);

    expect(await member.query(api.agentKeys.list, {})).toHaveLength(1);
    expect((await member.query(api.agentKeys.connection, { keyId })).firstCall).toBeNull();
    expect(await member.query(api.onboarding.status, {})).toMatchObject({
      step: "connect",
      isAdmin: false,
    });
    // The prefixed role form counts as admin too.
    const prefixed = s.t.withIdentity({ subject: "user_p", o: { id: "org_a", rol: "org:admin" } });
    expect((await prefixed.query(api.onboarding.status, {})).isAdmin).toBe(true);
  });

  test("another team can't see a key's connection", async () => {
    const s = setup();
    const { keyId } = await newKey(s.orgA);
    await expect(s.orgB.query(api.agentKeys.connection, { keyId })).rejects.toThrow(/Key not found/);
    await expect(
      s.orgB.mutation(api.agentKeys.setSavedWhere, { keyId, savedWhere: "x" }),
    ).rejects.toThrow(/Key not found/);
  });

  test("saved-where note is trimmed, cleared when empty, and capped", async () => {
    const s = setup();
    const { keyId } = await s.orgA.action(api.agentKeys.create, {
      label: "Claude Code",
      savedWhere: "  1Password  ",
    });
    expect((await s.orgA.query(api.agentKeys.list, {}))[0].savedWhere).toBe("1Password");

    await s.orgA.mutation(api.agentKeys.setSavedWhere, { keyId, savedWhere: "Team vault" });
    expect((await s.orgA.query(api.agentKeys.list, {}))[0].savedWhere).toBe("Team vault");

    await s.orgA.mutation(api.agentKeys.setSavedWhere, { keyId, savedWhere: "   " });
    expect((await s.orgA.query(api.agentKeys.list, {}))[0].savedWhere).toBeUndefined();

    await expect(
      s.orgA.mutation(api.agentKeys.setSavedWhere, { keyId, savedWhere: "x".repeat(101) }),
    ).rejects.toThrow(/at most 100/);
  });
});

describe("onboarding", () => {
  test("status moves key → connect → done, and back to key on revoke", async () => {
    const s = setup();
    expect(await s.orgA.query(api.onboarding.status, {})).toEqual({
      step: "key",
      isAdmin: true,
      key: null,
    });

    const { keyId, keyPrefix } = await newKey(s.orgA, "Claude Code on my Mac");
    expect(await s.orgA.query(api.onboarding.status, {})).toEqual({
      step: "connect",
      isAdmin: true,
      key: { _id: keyId, label: "Claude Code on my Mac", keyPrefix },
    });
    await s.orgA.mutation(api.agentKeys.revoke, { keyId });
    expect((await s.orgA.query(api.onboarding.status, {})).step).toBe("key");

    const second = await newKey(s.orgA);
    await s.t.action(api.mcp.recall, { apiKey: second.rawKey, query: "auth" });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await s.orgA.query(api.onboarding.status, {})).step).toBe("done");
    // Org B is untouched by org A's progress.
    expect((await s.orgB.query(api.onboarding.status, {})).step).toBe("key");
  });

  test("first recall with no memories still connects, and is never overwritten", async () => {
    const s = setup();
    const { keyId, rawKey } = await newKey(s.orgA, "Codex on CI");
    expect(await s.orgA.query(api.agentKeys.connection, { keyId })).toEqual({
      label: "Codex on CI",
      revoked: false,
      firstCall: null,
    });

    await s.t.action(api.mcp.recall, { apiKey: rawKey, query: "auth" });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    await s.t.action(api.mcp.remember, { apiKey: rawKey, ...memory });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);

    const { firstCall } = await s.orgA.query(api.agentKeys.connection, { keyId });
    expect(firstCall).toMatchObject({ tool: "recall", resultCount: 0 });
  });

  test("first call through remember records one result", async () => {
    const s = setup();
    const { keyId, rawKey } = await newKey(s.orgA);
    await s.t.action(api.mcp.remember, { apiKey: rawKey, ...memory });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    const { firstCall } = await s.orgA.query(api.agentKeys.connection, { keyId });
    expect(firstCall).toMatchObject({ tool: "remember", resultCount: 1 });
  });

  test("first list_decisions counts what it returned", async () => {
    const s = setup();
    const writer = await newKey(s.orgA);
    await s.t.action(api.mcp.remember, {
      apiKey: writer.rawKey,
      type: "decision",
      title: "Use pnpm",
      body: "We use pnpm everywhere.",
      repo: "acme/web",
    });
    const reader = await newKey(s.orgA);
    await s.t.action(api.mcp.listDecisions, { apiKey: reader.rawKey, repo: "acme/web" });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    const { firstCall } = await s.orgA.query(api.agentKeys.connection, { keyId: reader.keyId });
    expect(firstCall).toMatchObject({ tool: "list_decisions", resultCount: 1 });
  });

  test("a failed call records nothing", async () => {
    const s = setup();
    const { keyId, rawKey } = await newKey(s.orgA);
    await s.orgA.mutation(api.agentKeys.revoke, { keyId });
    await expect(s.t.action(api.mcp.recall, { apiKey: rawKey, query: "auth" })).rejects.toThrow(
      /Invalid or revoked/,
    );
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await s.orgA.query(api.agentKeys.connection, { keyId })).toEqual({
      label: "Claude Code on test",
      revoked: true,
      firstCall: null,
    });
  });

  test("members can watch onboarding but not manage keys", async () => {
    const s = setup();
    const member = s.t.withIdentity({ subject: "user_m", o: { id: "org_a", rol: "member" } });
    const { keyId } = await newKey(s.orgA);

    await expect(member.action(api.agentKeys.create, { label: "Mine" })).rejects.toThrow(
      /Only team admins/,
    );
    await expect(member.mutation(api.agentKeys.revoke, { keyId })).rejects.toThrow(/Only team admins/);
    await expect(
      member.mutation(api.agentKeys.setSavedWhere, { keyId, savedWhere: "Notes app" }),
    ).rejects.toThrow(/Only team admins/);

    expect(await member.query(api.agentKeys.list, {})).toHaveLength(1);
    expect((await member.query(api.agentKeys.connection, { keyId })).firstCall).toBeNull();
    expect(await member.query(api.onboarding.status, {})).toMatchObject({
      step: "connect",
      isAdmin: false,
    });
    // The prefixed role form counts as admin too.
    const prefixed = s.t.withIdentity({ subject: "user_p", o: { id: "org_a", rol: "org:admin" } });
    expect((await prefixed.query(api.onboarding.status, {})).isAdmin).toBe(true);
  });

  test("another team can't see a key's connection", async () => {
    const s = setup();
    const { keyId } = await newKey(s.orgA);
    await expect(s.orgB.query(api.agentKeys.connection, { keyId })).rejects.toThrow(/Key not found/);
    await expect(
      s.orgB.mutation(api.agentKeys.setSavedWhere, { keyId, savedWhere: "x" }),
    ).rejects.toThrow(/Key not found/);
  });

  test("saved-where note is trimmed, cleared when empty, and capped", async () => {
    const s = setup();
    const { keyId } = await s.orgA.action(api.agentKeys.create, {
      label: "Claude Code",
      savedWhere: "  1Password  ",
    });
    expect((await s.orgA.query(api.agentKeys.list, {}))[0].savedWhere).toBe("1Password");

    await s.orgA.mutation(api.agentKeys.setSavedWhere, { keyId, savedWhere: "Team vault" });
    expect((await s.orgA.query(api.agentKeys.list, {}))[0].savedWhere).toBe("Team vault");

    await s.orgA.mutation(api.agentKeys.setSavedWhere, { keyId, savedWhere: "   " });
    expect((await s.orgA.query(api.agentKeys.list, {}))[0].savedWhere).toBeUndefined();

    await expect(
      s.orgA.mutation(api.agentKeys.setSavedWhere, { keyId, savedWhere: "x".repeat(101) }),
    ).rejects.toThrow(/at most 100/);
  });
});
