// End-to-end test of the Worker's RAG pipeline without Cloudflare or Anthropic credentials:
// fake embeddings + in-memory vector index + a local mock of the Anthropic Messages API.
//   bun test

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import chunks from "../src/knowledge/chunks.json";
import { parseHistory } from "../worker/chat";

// --- Fakes -----------------------------------------------------------------------

/** Bag-of-words hashing into 1024 dims: crude, but similar texts get similar vectors. */
function fakeEmbed(text: string): number[] {
  const v = new Array(1024).fill(0);
  for (const w of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    let h = 0;
    for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    v[h % 1024] += 1;
  }
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

function makeEnv() {
  const store = new Map<string, { values: number[]; metadata: Record<string, string> }>();
  const limiterCalls: string[] = [];
  return {
    store,
    limiterCalls,
    env: {
      AI: { run: async (_model: string, { text }: { text: string[] }) => ({ data: text.map(fakeEmbed) }) },
      VECTORIZE: {
        upsert: async (vs: { id: string; values: number[]; metadata: Record<string, string> }[]) => {
          for (const v of vs) store.set(v.id, v);
          return { mutationId: "m1" };
        },
        query: async (q: number[], { topK }: { topK: number }) => ({
          matches: [...store.entries()]
            .map(([id, v]) => ({ id, metadata: v.metadata, score: v.values.reduce((s, x, i) => s + x * q[i], 0) }))
            .sort((a, b) => b.score - a.score)
            .slice(0, topK),
        }),
      },
      VISITOR_LIMITER: { limit: async ({ key }: { key: string }) => (limiterCalls.push(key), { success: limiterCalls.length <= 50 }) },
      GLOBAL_LIMITER: { limit: async () => ({ success: true }) },
      ASSETS: { fetch: async () => new Response("static") },
      ANTHROPIC_API_KEY: "test-key",
      INDEX_TOKEN: "secret-token",
    } as unknown as Env,
  };
}

function makeCtx() {
  const pending: Promise<unknown>[] = [];
  return { ctx: { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {} } as unknown as ExecutionContext, pending };
}

// --- Mock Anthropic API ----------------------------------------------------------

let server: ReturnType<typeof Bun.serve>;
let lastRequest: any;
let mode: "ok" | "refusal" | "error" = "ok";
let apiCalls = 0;

const sse = (events: [string, unknown][]) =>
  events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join("");

beforeAll(async () => {
  // Bun has no crypto.subtle.timingSafeEqual (a Workers extension); polyfill for the test.
  (crypto.subtle as any).timingSafeEqual ??= (a: Uint8Array, b: Uint8Array) => a.every((x, i) => x === b[i]);
  server = Bun.serve({
    port: 0,
    async fetch(req) {
      apiCalls++;
      lastRequest = { url: req.url, headers: Object.fromEntries(req.headers), body: await req.json() };
      if (mode === "error") return Response.json({ type: "error", error: { type: "api_error", message: "boom" } }, { status: 500 });
      const stop = mode === "refusal" ? "refusal" : "end_turn";
      const text = mode === "refusal" ? "" : "Seif built **Job Copilot**, a RAG service.";
      const body = sse([
        ["message_start", { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } }],
        ["content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }],
        ...(text ? text.match(/.{1,12}/g)!.map((t) => ["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }] as [string, unknown]) : []),
        ["content_block_stop", { type: "content_block_stop", index: 0 }],
        ["message_delta", { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 12 } }],
        ["message_stop", { type: "message_stop" }],
      ]);
      return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
    },
  });
  process.env.ANTHROPIC_BASE_URL = `http://localhost:${server.port}`;
});
afterAll(() => server.stop(true));

const worker = (await import("../worker/index")).default;

async function call(env: Env, path: string, init: RequestInit = {}) {
  const { ctx, pending } = makeCtx();
  const res = await worker.fetch(new Request(`https://site.test${path}`, init) as any, env, ctx);
  const text = await res.text();
  await Promise.all(pending);
  return { res, text };
}

function events(text: string) {
  return text
    .trim()
    .split("\n\n")
    .filter(Boolean)
    .map((block) => ({
      event: block.match(/^event: (.*)$/m)![1],
      data: JSON.parse(block.match(/^data: (.*)$/m)![1]),
    }));
}

const ask = (env: Env, messages: unknown, headers: Record<string, string> = {}) =>
  call(env, "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://site.test", "CF-Connecting-IP": "1.2.3.4", ...headers },
    body: JSON.stringify({ messages }),
  });

// --- Tests -------------------------------------------------------------------------

describe("knowledge base", () => {
  test("chunks are unique, small enough for Vectorize metadata, and cover the GitHub repos", () => {
    const ids = new Set(chunks.map((c) => c.id));
    expect(ids.size).toBe(chunks.length);
    for (const c of chunks) {
      expect(c.id.length).toBeLessThanOrEqual(64);
      expect(new TextEncoder().encode(JSON.stringify(c)).length).toBeLessThan(10_000);
    }
    for (const repo of ["job-platform-api", "job-copilot", "auth-service"]) {
      expect(chunks.some((c) => c.id.startsWith(`readme-${repo}`))).toBe(true);
    }
  });
});

describe("parseHistory", () => {
  test("rejects empty, malformed and oversized input", () => {
    expect(typeof parseHistory({})).toBe("string");
    expect(typeof parseHistory({ messages: [{ role: "system", content: "x" }] })).toBe("string");
    expect(typeof parseHistory({ messages: [{ role: "user", content: "x".repeat(601) }] })).toBe("string");
    expect(typeof parseHistory({ messages: [{ role: "user", content: "hi" }, { role: "assistant", content: "yo" }] })).toBe("string");
  });
  test("keeps the last turns and drops a leading assistant turn", () => {
    const turns = Array.from({ length: 15 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `t${i}` }));
    const out = parseHistory({ messages: turns }) as { role: string }[];
    expect(Array.isArray(out)).toBe(true);
    expect(out[0].role).toBe("user");
    expect(out.length).toBeLessThanOrEqual(10);
  });
});

describe("worker", () => {
  const { env, store } = makeEnv();

  test("reindex requires the token, then embeds every chunk", async () => {
    const denied = await call(env, "/api/reindex", { method: "POST", headers: { Authorization: "Bearer nope" } });
    expect(denied.res.status).toBe(401);
    const ok = await call(env, "/api/reindex", { method: "POST", headers: { Authorization: "Bearer secret-token" } });
    expect(ok.res.status).toBe(200);
    expect(JSON.parse(ok.text).indexed).toBe(chunks.length);
    expect(store.size).toBe(chunks.length);
  });

  test("chat streams sources, then the answer, then done", async () => {
    mode = "ok";
    const { res, text } = await ask(env, [{ role: "user", content: "Tell me about the Job Copilot RAG project" }]);
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");
    const evs = events(text);
    expect(evs[0].event).toBe("sources");
    expect(evs[0].data.some((s: { url: string }) => s.url.includes("Job-Copilot"))).toBe(true);
    expect(evs.filter((e) => e.event === "delta").map((e) => e.data.text).join("")).toBe(
      "Seif built **Job Copilot**, a RAG service.",
    );
    expect(evs.at(-1)!.event).toBe("done");
  });

  test("the request to Claude has the right model, settings and retrieved context", () => {
    const b = lastRequest.body;
    expect(new URL(lastRequest.url).pathname).toBe("/v1/messages");
    expect(lastRequest.headers["anthropic-beta"]).toContain("server-side-fallback-2026-07-01");
    expect(lastRequest.headers["authorization"]).toBe("Bearer test-key"); // SDK 1.x sends the key as a bearer token
    expect(b.model).toBe("claude-opus-5-5");
    expect(b.stream).toBe(true);
    expect(b.fallbacks).toBe("default");
    expect(b.output_config).toEqual({ effort: "low" });
    expect(b.thinking).toBeUndefined();
    expect(b.system).toContain("portfolio website");
    const last = b.messages.at(-1);
    expect(last.role).toBe("user");
    expect(last.content).toContain("<context>");
    expect(last.content).toContain("Job Copilot");
    expect(last.content).toContain("Visitor's question: Tell me about the Job Copilot RAG project");
  });

  test("a refusal still ends with a polite message and done", async () => {
    mode = "refusal";
    const evs = events((await ask(env, [{ role: "user", content: "something odd" }])).text);
    expect(evs.some((e) => e.event === "delta" && e.data.text.includes("can't help"))).toBe(true);
    expect(evs.at(-1)!.event).toBe("done");
  });

  test("an API failure sends a safe error event", async () => {
    mode = "error";
    const evs = events((await ask(env, [{ role: "user", content: "hello" }])).text);
    const err = evs.find((e) => e.event === "error");
    expect(err).toBeDefined();
    expect(err!.data.message).not.toContain("boom");
  }, 20_000);

  test("rejects other origins, bad input and GET", async () => {
    mode = "ok";
    expect((await ask(env, [{ role: "user", content: "hi" }], { Origin: "https://evil.test" })).res.status).toBe(403);
    expect((await ask(env, [])).res.status).toBe(400);
    expect((await call(env, "/api/chat")).res.status).toBe(405);
  });

  test("rate limit returns 429", async () => {
    const { env: limited } = makeEnv();
    (limited as any).VISITOR_LIMITER = { limit: async () => ({ success: false }) };
    expect((await ask(limited, [{ role: "user", content: "hi" }])).res.status).toBe(429);
  });

  test("non-API paths go to static assets", async () => {
    expect((await call(env, "/")).text).toBe("static");
    expect((await call(env, "/api/unknown")).res.status).toBe(404);
  });
});

describe("answer cache", () => {
  function withKv() {
    const made = makeEnv();
    const kv = new Map<string, string>();
    (made.env as any).ANSWER_CACHE = {
      get: async (k: string, type: string) => (kv.has(k) ? (type === "json" ? JSON.parse(kv.get(k)!) : kv.get(k)) : null),
      put: async (k: string, v: string) => void kv.set(k, v),
    };
    return { ...made, kv };
  }
  const answerOf = (text: string) => events(text).filter((e) => e.event === "delta").map((e) => e.data.text).join("");

  test("an opening question is answered once, then served from the cache", async () => {
    const { env, store, kv } = withKv();
    await call(env, "/api/reindex", { method: "POST", headers: { Authorization: "Bearer secret-token" } });
    expect(store.size).toBe(chunks.length);
    mode = "ok";
    const before = apiCalls;

    const first = await ask(env, [{ role: "user", content: "What has Seif built with AI?" }]);
    expect(first.res.headers.get("X-Answer-Cache")).toBe("MISS");
    expect(apiCalls).toBe(before + 1);
    expect(kv.size).toBe(1);

    // Same question, different case, spacing and punctuation: no Claude call.
    const second = await ask(env, [{ role: "user", content: "  what has SEIF built with AI ?? " }]);
    expect(second.res.headers.get("X-Answer-Cache")).toBe("HIT");
    expect(apiCalls).toBe(before + 1);
    expect(answerOf(second.text)).toBe(answerOf(first.text));
    expect(events(second.text)[0].event).toBe("sources");
    expect(events(second.text).at(-1)!.event).toBe("done");
  });

  test("follow-up questions always go to Claude", async () => {
    const { env } = withKv();
    mode = "ok";
    const before = apiCalls;
    const res = await ask(env, [
      { role: "user", content: "What has Seif built with AI?" },
      { role: "assistant", content: "Job Copilot." },
      { role: "user", content: "Which database does it use?" },
    ]);
    expect(res.res.headers.get("X-Answer-Cache")).toBe("BYPASS");
    expect(apiCalls).toBe(before + 1);
  });

  test("refusals are never cached", async () => {
    const { env, kv } = withKv();
    mode = "refusal";
    await ask(env, [{ role: "user", content: "odd question" }]);
    expect(kv.size).toBe(0);
    mode = "ok";
  });

  test("a stale entry from older knowledge is not served", async () => {
    const { env, kv } = withKv();
    kv.set("answer:0000000000000000:whatever", JSON.stringify({ answer: "old", sources: [] }));
    mode = "ok";
    const res = await ask(env, [{ role: "user", content: "Is Seif available for freelance work?" }]);
    expect(res.res.headers.get("X-Answer-Cache")).toBe("MISS");
    expect(answerOf(res.text)).not.toBe("old");
  });
});
