// POST /api/chat: validate -> rate-limit -> cache / quota -> retrieve -> stream the answer as server-sent events.
//
// Events sent to the browser:
//   sources  [{ title, url }]   the excerpts the answer is grounded in
//   delta    { text }           a piece of the answer
//   done     {}                 the answer is complete
//   error    { message }        something went wrong; message is safe to show

import { ASSISTANT_PROVIDER, MODELS, type Provider } from "../src/data/assistant";
import { profile } from "../src/data/profile";
import { cacheKey, getCached, putCached } from "./answer-cache";
import { AnswerUnavailable, generate } from "./generate";
import { SYSTEM_PROMPT, buildMessages, retrievalQuery, type ChatTurn } from "./prompt";
import { DAILY_QUESTIONS, takeQuestion } from "./quota";
import { retrieve } from "./retrieval";
import { recordServerEvent } from "./track";

const FIRST_NAME = profile.name.split(" ")[0];

const MAX_TURNS = 6; // conversation turns sent to the model (user + assistant): bounds input tokens
const MAX_QUESTION_CHARS = 600;
const MAX_ANSWER_CHARS = 3000;

const json = (status: number, message: string, headers?: HeadersInit) =>
  Response.json({ error: message }, { status, headers });

/** Accepts only a well-formed, bounded conversation that ends with the visitor's question. */
export function parseHistory(body: unknown): ChatTurn[] | string {
  const messages = (body as { messages?: unknown })?.messages;
  if (!Array.isArray(messages) || messages.length === 0) return "Send a question.";
  const turns = messages.slice(-MAX_TURNS);
  for (const t of turns) {
    if (
      !t ||
      (t.role !== "user" && t.role !== "assistant") ||
      typeof t.content !== "string" ||
      !t.content.trim()
    ) {
      return "Malformed conversation.";
    }
    const limit = t.role === "user" ? MAX_QUESTION_CHARS : MAX_ANSWER_CHARS;
    if (t.content.length > limit) return `Messages are limited to ${MAX_QUESTION_CHARS} characters.`;
  }
  // Models need the conversation to start with the user; drop a leading assistant greeting.
  while (turns.length && turns[0].role !== "user") turns.shift();
  if (!turns.length || turns[turns.length - 1].role !== "user") return "The last message must be a question.";
  return turns.map((t) => ({ role: t.role, content: t.content.trim() }));
}

export async function handleChat(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  // Browsers always send Origin on POST; refuse calls made from other websites.
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json(403, "Forbidden.");

  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const [visitor, global] = await Promise.all([
    env.VISITOR_LIMITER.limit({ key: ip }),
    env.GLOBAL_LIMITER.limit({ key: "all" }),
  ]);
  if (!visitor.success || !global.success) {
    return json(429, "Too many questions in a short time. Please wait a minute and try again.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, "Invalid JSON.");
  }
  const history = parseHistory(body);
  if (typeof history === "string") return json(400, history);

  // src/data/assistant.ts picks the model; an ASSISTANT_PROVIDER variable can override it (used by tests).
  const provider: Provider = (env as { ASSISTANT_PROVIDER?: Provider }).ASSISTANT_PROVIDER ?? ASSISTANT_PROVIDER;
  const modelId = MODELS[provider].id;

  // The KV namespace holds both the answer cache and the daily quotas (different key prefixes).
  // It's optional: without the binding, the chat works uncached and without daily quotas.
  // Opening questions are often the same ones, so a stored answer is served when there is one;
  // follow-ups depend on the conversation, so they always go to the model.
  const kv = (env as { ANSWER_CACHE?: KVNamespace }).ANSWER_CACHE;
  const cache = history.length === 1 ? kv : undefined;
  const key = cache ? await cacheKey(modelId, history[0].content) : "";
  const hit = cache ? await getCached(cache, key) : null;

  // Cached answers cost nothing, so only questions that reach the model count against the daily quota.
  const quota = !hit && kv ? await takeQuestion(kv, ip) : null;
  if (quota && !quota.allowed) {
    ctx.waitUntil(recordServerEvent(env, request, "chat_limit"));
    return json(
      429,
      `You've reached today's limit of ${DAILY_QUESTIONS} questions. For anything else, email ${FIRST_NAME} at ${profile.email}: happy to talk!`,
      { "X-Questions-Remaining": "0" },
    );
  }

  const { readable, writable } = new TransformStream<Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const send = (event: string, data: unknown) =>
    writer.write(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));

  // Analytics: which kind of question (opening or follow-up) and whether it came from the cache.
  // The question text itself is never recorded.
  const kind = `${history.length === 1 ? "first" : "follow-up"} · ${hit ? "cached" : "model"}`;
  ctx.waitUntil(recordServerEvent(env, request, "chat_question", kind));

  ctx.waitUntil(
    (async () => {
      try {
        if (hit) {
          await send("sources", hit.sources);
          await send("delta", { text: hit.answer });
          await send("done", {});
          return;
        }

        const context = await retrieve(env, retrievalQuery(history));
        const sources = [...new Map(context.map((c) => [c.url, { title: c.title, url: c.url }])).values()];
        await send("sources", sources);

        const answer = generate(provider, env, SYSTEM_PROMPT, buildMessages(history, context), request.signal);
        let text = "";
        for await (const piece of answer.text) {
          text += piece;
          await send("delta", { text: piece });
        }
        const stop = await answer.stop();
        if (!text.trim() && stop === "end") throw new Error("empty answer");

        // Store only complete, normal answers; never refusals or truncated ones.
        if (cache && stop === "end") await putCached(cache, key, { answer: text, sources });
        if (stop === "refusal") {
          await send("delta", {
            text: `\n\nI can't help with that one. For anything about ${FIRST_NAME}'s work, just ask, or reach out directly.`,
          });
        } else if (stop === "length") {
          await send("delta", { text: " …" });
        }
        await send("done", {});
      } catch (err) {
        if (request.signal.aborted) return; // the visitor closed the chat; nothing to report
        console.error("chat failed", err);
        await recordServerEvent(env, request, "chat_error", err instanceof AnswerUnavailable ? err.message : "error");
        const message =
          err instanceof AnswerUnavailable
            ? err.message === "busy"
              ? "The assistant is busy right now. Please try again in a minute."
              : `The assistant is resting for now. Please try again later, or email ${FIRST_NAME} directly at ${profile.email}.`
            : `Sorry, something went wrong. Please try again, or email ${FIRST_NAME} at ${profile.email}.`;
        await send("error", { message }).catch(() => {});
      } finally {
        await writer.close().catch(() => {});
      }
    })(),
  );

  const headers = new Headers({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Answer-Cache": cache ? (hit ? "HIT" : "MISS") : "BYPASS",
    "X-Content-Type-Options": "nosniff",
  });
  // Only when the count is known: a cached answer doesn't read the visitor's counter.
  if (quota) headers.set("X-Questions-Remaining", String(quota.remaining));
  return new Response(readable, { headers });
}
