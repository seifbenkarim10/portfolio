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

// Fake gpt-oss-120b on Workers AI: streams server-sent events like the real binding.
let aiMode: "openai" | "legacy" | "length" | "fail" = "openai";
let lastAiRequest: any;
function fakeLlmStream(): ReadableStream<Uint8Array> {
  const pieces = ["Seif built ", "**Job Copilot**", ", a RAG service."];
  const lines =
    aiMode === "legacy"
      ? pieces.map((p) => `data: ${JSON.stringify({ response: p })}`)
      : [
          `data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: "The excerpts mention Job Copilot." } }] })}`,
          ...pieces.map((p) => `data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}`),
          `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: aiMode === "length" ? "length" : "stop" }] })}`,
        ];
  const body = [...lines, "data: [DONE]"].join("\n\n") + "\n\n";
  // Split mid-line to check that the parser buffers partial lines.
  const bytes = new TextEncoder().encode(body);
  return new ReadableStream({
    start(c) {
      for (let i = 0; i < bytes.length; i += 37) c.enqueue(bytes.slice(i, i + 37));
      c.close();
    },
  });
}

function makeEnv() {
  const store = new Map<string, { values: number[]; metadata: Record<string, string> }>();
  const limiterCalls: string[] = [];
  return {
    store,
    limiterCalls,
    env: {
      AI: {
        run: async (model: string, input: any) => {
          if (model.startsWith("@cf/baai/")) return { data: input.text.map(fakeEmbed) };
          lastAiRequest = { model, input };
          if (aiMode === "fail") throw new Error("4006: you have used up your daily free allocation");
          return fakeLlmStream();
        },
      },
      VECTORIZE: {
        upsert: async (vs: { id: string; values: number[]; metadata: Record<string, string> }[]) => {
          for (const v of vs) store.set(v.id, v);
          return { mutationId: "m1" };
        },
        deleteByIds: async (ids: string[]) => {
          for (const id of ids) store.delete(id);
          return { mutationId: "m2" };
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
      ASSISTANT_PROVIDER: "claude", // these tests exercise the Claude path; see "gpt-oss-120b" below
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
let mode: "ok" | "refusal" | "error" | "spend-limit" = "ok";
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
      if (mode === "spend-limit") return Response.json({ type: "error", error: { type: "invalid_request_error", message: "You have reached your specified workspace API usage limits." } }, { status: 400 });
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
    expect(b.max_tokens).toBe(1500);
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
      delete: async (k: string) => void kv.delete(k),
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
    expect([...kv.keys()].filter((k) => k.startsWith("answer:")).length).toBe(1);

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
    expect([...kv.keys()].filter((k) => k.startsWith("answer:")).length).toBe(0);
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

describe("daily question quota", () => {
  function withKv() {
    const made = makeEnv();
    const kv = new Map<string, string>();
    (made.env as any).ANSWER_CACHE = {
      get: async (k: string, type?: string) => (kv.has(k) ? (type === "json" ? JSON.parse(kv.get(k)!) : kv.get(k)) : null),
      put: async (k: string, v: string) => void kv.set(k, v),
      delete: async (k: string) => void kv.delete(k),
    };
    return { ...made, kv };
  }
  // Follow-up shape so the answer cache never applies: every question goes to Claude.
  const followUp = (q: string) => [
    { role: "user", content: "hi" },
    { role: "assistant", content: "Hello!" },
    { role: "user", content: q },
  ];

  test("5 questions per visitor per day, then a friendly 429; other visitors unaffected", async () => {
    const { env, kv } = withKv();
    mode = "ok";
    const remaining: (string | null)[] = [];
    for (let i = 1; i <= 5; i++) {
      const r = await ask(env, followUp(`question ${i}`));
      expect(r.res.status).toBe(200);
      remaining.push(r.res.headers.get("X-Questions-Remaining"));
    }
    expect(remaining).toEqual(["4", "3", "2", "1", "0"]);

    const before = apiCalls;
    const sixth = await ask(env, followUp("question 6"));
    expect(sixth.res.status).toBe(429);
    expect(JSON.parse(sixth.text).error).toContain("today's limit of 5 questions");
    expect(sixth.res.headers.get("X-Questions-Remaining")).toBe("0");
    expect(apiCalls).toBe(before); // no Claude call once the quota is used up

    // Raw IPs are never stored.
    expect([...kv.keys()].some((k) => k.includes("1.2.3.4"))).toBe(false);

    const other = await ask(env, followUp("from another visitor"), { "CF-Connecting-IP": "5.6.7.8" });
    expect(other.res.status).toBe(200);
    expect(other.res.headers.get("X-Questions-Remaining")).toBe("4");
  });

  test("cached answers don't use up the quota", async () => {
    const { env } = withKv();
    mode = "ok";
    const first = await ask(env, [{ role: "user", content: "Is Seif available for freelance work?" }]);
    expect(first.res.headers.get("X-Questions-Remaining")).toBe("4");
    for (let i = 0; i < 6; i++) {
      const hit = await ask(env, [{ role: "user", content: "is seif available for freelance work" }]);
      expect(hit.res.status).toBe(200);
      expect(hit.res.headers.get("X-Answer-Cache")).toBe("HIT");
      expect(hit.res.headers.get("X-Questions-Remaining")).toBeNull();
    }
    const next = await ask(env, followUp("another"));
    expect(next.res.headers.get("X-Questions-Remaining")).toBe("3");
  });

  test("reaching the Anthropic spend limit shows a calm message with the email", async () => {
    const { env } = withKv();
    mode = "spend-limit";
    const evs = events((await ask(env, followUp("anything"))).text);
    const err = evs.find((e) => e.event === "error");
    expect(err!.data.message).toContain("resting");
    expect(err!.data.message).toContain("@");
    mode = "ok";
  });
});

describe("gpt-oss-120b on Workers AI", () => {
  function aiEnv() {
    const made = makeEnv();
    delete (made.env as any).ASSISTANT_PROVIDER; // use the default from src/data/assistant.ts
    return made;
  }
  const answerOf = (text: string) => events(text).filter((e) => e.event === "delta").map((e) => e.data.text).join("");

  test("it is the default provider, and streams the answer without the reasoning", async () => {
    const { env } = aiEnv();
    await call(env, "/api/reindex", { method: "POST", headers: { Authorization: "Bearer secret-token" } });
    aiMode = "openai";
    const claudeCalls = apiCalls;
    const { text } = await ask(env, [{ role: "user", content: "Tell me about the Job Copilot RAG project" }]);
    const evs = events(text);
    expect(evs[0].event).toBe("sources");
    expect(answerOf(text)).toBe("Seif built **Job Copilot**, a RAG service.");
    expect(answerOf(text)).not.toContain("excerpts mention");
    expect(evs.at(-1)!.event).toBe("done");
    expect(apiCalls).toBe(claudeCalls); // Anthropic is never called

    expect(lastAiRequest.model).toBe("@cf/openai/gpt-oss-120b");
    expect(lastAiRequest.input.stream).toBe(true);
    expect(lastAiRequest.input.reasoning_effort).toBe("low");
    expect(lastAiRequest.input.max_tokens).toBe(1500);
    const msgs = lastAiRequest.input.messages;
    expect(msgs[0].role).toBe("system");
    expect(msgs[0].content).toContain("portfolio website");
    expect(msgs.at(-1).content).toContain("<context>");
    expect(msgs.at(-1).content).toContain("Job Copilot");
  });

  test("also understands the legacy Workers AI stream format", async () => {
    const { env } = aiEnv();
    aiMode = "legacy";
    expect(answerOf((await ask(env, [{ role: "user", content: "hello" }])).text)).toBe(
      "Seif built **Job Copilot**, a RAG service.",
    );
    aiMode = "openai";
  });

  test("a truncated answer ends with an ellipsis and is not cached", async () => {
    const { env } = aiEnv();
    const kv = new Map<string, string>();
    (env as any).ANSWER_CACHE = {
      get: async (k: string, t?: string) => (kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)!) : kv.get(k)) : null),
      put: async (k: string, v: string) => void kv.set(k, v),
      delete: async (k: string) => void kv.delete(k),
    };
    aiMode = "length";
    const { text } = await ask(env, [{ role: "user", content: "long question" }]);
    expect(answerOf(text).endsWith(" …")).toBe(true);
    expect([...kv.keys()].filter((k) => k.startsWith("answer:")).length).toBe(0);
    aiMode = "openai";
  });

  test("when the daily free allowance is used up, visitors get a calm message", async () => {
    const { env } = aiEnv();
    aiMode = "fail";
    const err = events((await ask(env, [{ role: "user", content: "hi" }])).text).find((e) => e.event === "error");
    expect(err!.data.message).toContain("resting");
    expect(err!.data.message).not.toContain("4006");
    aiMode = "openai";
  });

  test("switching models gives the answer cache a new key space", async () => {
    const { cacheKey } = await import("../worker/answer-cache");
    expect(await cacheKey("@cf/openai/gpt-oss-120b", "Hi")).not.toBe(await cacheKey("claude-opus-5-5", "Hi"));
  });
});

describe("retrieval diversity", () => {
  test("at most 2 sections per README, while site entries each count as their own source", async () => {
    const { diversify } = await import("../worker/retrieval");
    const ranked = [
      { id: "readme-job-copilot-0" }, { id: "readme-job-copilot-1" }, { id: "readme-job-copilot-2" },
      { id: "readme-job-copilot-3" }, { id: "project-ai-chatbot" }, { id: "project-legacy-migration" },
      { id: "project-jira" }, { id: "readme-auth-service-0" }, { id: "skills" },
    ];
    expect(diversify(ranked, 6).map((c) => c.id)).toEqual([
      "readme-job-copilot-0", "readme-job-copilot-1",
      "project-ai-chatbot", "project-legacy-migration", "project-jira", "readme-auth-service-0",
    ]);
  });
});

describe("search query", () => {
  test("drops the owner's name (it dominates embeddings) but keeps everything else", async () => {
    const { retrievalQuery } = await import("../worker/prompt");
    const q = (content: string) => retrievalQuery([{ role: "user", content }]);
    expect(q("What has Seif built with AI?")).toBe("What has built with AI?");
    expect(q("What are Seif’s skills?")).toBe("What are skills?");
    expect(q("Benchmark results?")).toBe("Benchmark results?");
    expect(q("Seif")).toBe("Seif"); // nothing left: fall back to the original
  });
});

describe("automatic reindex", () => {
  function withKv() {
    const made = makeEnv();
    const kv = new Map<string, string>();
    (made.env as any).ANSWER_CACHE = {
      get: async (k: string, type: string) => (kv.has(k) ? (type === "json" ? JSON.parse(kv.get(k)!) : kv.get(k)) : null),
      put: async (k: string, v: string) => void kv.set(k, v),
      delete: async (k: string) => void kv.delete(k),
    };
    let embedCalls = 0;
    const run = (made.env as any).AI.run;
    (made.env as any).AI.run = async (model: string, input: any) => {
      if (model.startsWith("@cf/baai/")) embedCalls++;
      return run(model, input);
    };
    return { ...made, kv, embedCalls: () => embedCalls };
  }
  const status = async (env: Env) => JSON.parse((await call(env, "/api/status")).text);

  test("the first API request after a deploy indexes the knowledge, later ones don't", async () => {
    const { env, store, kv, embedCalls } = withKv();
    const before = await status(env); // also triggers the sync (awaited by call())
    expect(before.upToDate).toBe(false);
    expect(store.size).toBe(chunks.length);
    expect(kv.has("index:lock")).toBe(false);

    const after = await status(env);
    expect(after.upToDate).toBe(true);
    expect(after.indexed).toBe(after.knowledge);

    const calls = embedCalls();
    const { syncIndex } = await import("../worker/auto-index");
    expect(await syncIndex(env)).toBe(false); // fingerprint matches: no embedding
    expect(embedCalls()).toBe(calls);
  });

  test("vectors of removed chunks are deleted", async () => {
    const { env, store, kv } = withKv();
    store.set("project-retired", { values: [1], metadata: {} });
    kv.set("index:state", JSON.stringify({ version: "old", ids: ["project-retired", chunks[0].id], indexedAt: "" }));
    await status(env);
    expect(store.has("project-retired")).toBe(false);
    expect(store.has(chunks[0].id)).toBe(true);
  });

  test("only one isolate reindexes at a time", async () => {
    const { env, store, kv } = withKv();
    kv.set("index:lock", "someone-else");
    const { syncIndex } = await import("../worker/auto-index");
    expect(await syncIndex(env)).toBe(false);
    expect(store.size).toBe(0);
  });

  test("without KV it stays manual and reports not indexed", async () => {
    const { env, store } = makeEnv();
    const s = await status(env);
    expect(s.upToDate).toBe(false);
    expect(store.size).toBe(0);
  });
});

describe("visitor analytics", () => {
  /** D1 on top of an in-memory SQLite database, so the real SQL runs in the tests. */
  function fakeD1() {
    const { Database } = require("bun:sqlite");
    const sql = new Database(":memory:");
    const statement = (query: string, args: unknown[] = []): any => ({
      bind: (...a: unknown[]) => statement(query, a),
      run: async () => (sql.query(query).run(...args), { success: true, results: [] }),
      all: async () => ({ success: true, results: sql.query(query).all(...args) }),
    });
    const db = {
      prepare: (query: string) => statement(query),
      batch: async (stmts: any[]) => {
        const out = [];
        for (const s of stmts) out.push(await s.all());
        return out;
      },
    };
    return { sql, db };
  }
  function withEvents() {
    const made = makeEnv();
    const d1 = fakeD1();
    (made.env as any).EVENTS_DB = d1.db;
    const rows = () => d1.sql.query("SELECT * FROM events ORDER BY id").all() as Record<string, any>[];
    return { ...made, ...d1, rows };
  }
  const browser = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Safari/604.1";
  const send = (env: Env, body: unknown, headers: Record<string, string> = {}) =>
    call(env, "/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://site.test", "CF-Connecting-IP": "9.9.9.9", "User-Agent": browser, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  const pv = "4f1c2b3a-0000-4000-8000-123456789abc";

  test("a page view is stored with source, device and an anonymous visitor hash", async () => {
    const { env, rows } = withEvents();
    const { res } = await send(env, { e: "page_view", pv, p: "/", ref: "https://www.linkedin.com/feed/", utm: "" });
    expect(res.status).toBe(204);
    const all = rows();
    expect(all.length).toBe(1);
    const [r] = all;
    expect(r.event).toBe("page_view");
    expect(r.visitor).toMatch(/^[0-9a-f]{24}$/);
    expect(JSON.stringify(r)).not.toContain("9.9.9.9");
    expect(r.page_view).toBe(pv);
    expect(r.device).toBe("mobile");
    expect(r.source).toBe("linkedin");
    expect(Math.abs(r.ts - Date.now() / 1000)).toBeLessThan(5);
  });

  test("labels are cleaned and values bounded", async () => {
    const { env, rows } = withEvents();
    await send(env, { e: "click", pv, l: "  hero:\n Start   a project " + "x".repeat(200), v: 1e12 });
    const [r] = rows();
    expect(r.label.startsWith("hero: Start a project x")).toBe(true);
    expect(r.label.length).toBe(80);
    expect(r.value).toBe(86_400);
  });

  test("unknown events, missing page view ids, other origins and bots are not stored", async () => {
    const { env, sql } = withEvents();
    expect((await send(env, { e: "purchase", pv })).res.status).toBe(400);
    expect((await send(env, { e: "click", pv: "x" })).res.status).toBe(400);
    expect((await send(env, "not json")).res.status).toBe(400);
    expect((await send(env, { e: "click", pv }, { Origin: "https://evil.test" })).res.status).toBe(403);
    expect((await send(env, { e: "click", pv }, { "User-Agent": "Googlebot/2.1" })).res.status).toBe(204);
    expect((await call(env, "/api/track")).res.status).toBe(405);
    const table = sql.query("SELECT name FROM sqlite_master WHERE name = 'events'").get();
    if (table) expect(sql.query("SELECT COUNT(*) AS n FROM events").get().n).toBe(0);
  });

  test("works without the database binding, and a database error doesn't break the page", async () => {
    const { env } = makeEnv();
    expect((await send(env, { e: "page_view", pv })).res.status).toBe(204);
    (env as any).EVENTS_DB = { prepare: () => { throw new Error("D1 down"); }, batch: async () => { throw new Error("D1 down"); } };
    expect((await send(env, { e: "page_view", pv })).res.status).toBe(204);
  });

  test("chat questions are recorded by the Worker, without the question text", async () => {
    const { env, rows } = withEvents();
    const { res } = await ask(env, [{ role: "user", content: "Tell me about the auth service" }]);
    expect(res.status).toBe(200);
    const q = rows().find((r) => r.event === "chat_question")!;
    expect(q.label).toBe("first · model");
    expect(q.page_view).toBeNull();
    expect(JSON.stringify(rows())).not.toContain("auth service");
  });

  test("source, device and label helpers", async () => {
    const { sourceOf, deviceOf, cleanLabel } = await import("../worker/track");
    expect(sourceOf("Newsletter", "https://google.com", "site.test")).toBe("newsletter");
    expect(sourceOf("", "https://www.google.fr/", "site.test")).toBe("google");
    expect(sourceOf("", "https://site.test/#work", "site.test")).toBe("direct");
    expect(sourceOf("", "not a url", "site.test")).toBe("direct");
    expect(sourceOf("", "https://news.ycombinator.com/item", "site.test")).toBe("news.ycombinator.com");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("desktop");
    expect(deviceOf("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)")).toBe("tablet");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile")).toBe("mobile");
    expect(cleanLabel(42)).toBe("");
  });

  test("stats need the token, then aggregate the stored events", async () => {
    const bare = makeEnv().env;
    expect((await call(bare, "/api/stats")).res.status).toBe(401);
    const auth = { headers: { Authorization: "Bearer secret-token" } };
    expect((await call(bare, "/api/stats", auth)).res.status).toBe(503); // no database binding

    const { env, sql } = withEvents();
    // Empty database: the table is created and every list comes back empty.
    const empty = JSON.parse((await call(env, "/api/stats", auth)).text);
    expect(empty.events).toEqual([]);
    expect(empty.engaged).toEqual([{ seconds: 0, views: 0 }]);

    // Two visits from different visitors, plus one event older than the period.
    const pv2 = "9a9a9a9a-1111-4111-8111-abcdefabcdef";
    await send(env, { e: "page_view", pv, ref: "https://www.google.com/" });
    await send(env, { e: "section_view", pv, l: "work" });
    await send(env, { e: "scroll_depth", pv, v: 50 });
    await send(env, { e: "engaged", pv, v: 30 });
    await send(env, { e: "engaged", pv, v: 10 });
    await send(env, { e: "page_view", pv: pv2 }, { "CF-Connecting-IP": "8.8.8.8" });
    await send(env, { e: "engaged", pv: pv2, v: 20 }, { "CF-Connecting-IP": "8.8.8.8" });
    sql.query("UPDATE events SET ts = ts - 10 * 86400 WHERE id = (SELECT MAX(id) FROM events)").run();

    const { res, text } = await call(env, "/api/stats?days=7", auth);
    expect(res.status).toBe(200);
    const s = JSON.parse(text);
    expect(s.days).toBe(7);
    const pageViews = s.events.find((r: any) => r.event === "page_view");
    expect(pageViews).toEqual({ event: "page_view", n: 2, visitors: 2, views: 2 });
    expect(s.labels).toContainEqual({ event: "section_view", label: "work", n: 1, views: 1 });
    expect(s.engaged).toEqual([{ seconds: 40, views: 1 }]); // the 10-day-old event is outside the period
    expect(s.scroll).toEqual([{ depth: 50, views: 1 }]);
    expect(s.sources).toContainEqual({ name: "google", n: 1 });
    expect(s.sources).toContainEqual({ name: "direct", n: 1 });
    expect(s.devices).toEqual([{ name: "mobile", n: 2 }]);
    expect(s.daily.length).toBe(1);
    expect(s.daily[0].visitors).toBe(2);
  });

  test("days are parsed safely", async () => {
    const { parseDays } = await import("../worker/stats");
    expect(parseDays(null)).toBe(7);
    expect(parseDays("30")).toBe(30);
    expect(parseDays("0")).toBe(1);
    expect(parseDays("500")).toBe(90);
    expect(parseDays("7; DROP TABLE x")).toBe(7);
  });
});
