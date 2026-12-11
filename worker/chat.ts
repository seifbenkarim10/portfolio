// POST /api/chat: validate -> rate-limit -> retrieve -> stream Claude's answer as server-sent events.
//
// Events sent to the browser:
//   sources  [{ title, url }]   the excerpts the answer is grounded in
//   delta    { text }           a piece of the answer
//   done     {}                 the answer is complete
//   error    { message }        something went wrong; message is safe to show

import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT, buildMessages, retrievalQuery, type ChatTurn } from "./prompt";
import { retrieve } from "./retrieval";
import { cacheKey, getCached, putCached } from "./answer-cache";
import { profile } from "../src/data/profile";

const FIRST_NAME = profile.name.split(" ")[0];

const MODEL = "claude-opus-5-5";
const MAX_TURNS = 10; // conversation turns kept (user + assistant)
const MAX_QUESTION_CHARS = 600;
const MAX_ANSWER_CHARS = 4000;

const json = (status: number, message: string) => Response.json({ error: message }, { status });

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
  // The API needs the conversation to start with the user; drop a leading assistant greeting.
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

  // Opening questions are often the same ones (the suggested questions, "is Seif available?"):
  // serve a stored answer when there is one. Follow-ups depend on the conversation, so they always go to Claude.
  // ANSWER_CACHE is optional: without the KV binding, the chat simply works uncached.
  const kv = (env as { ANSWER_CACHE?: KVNamespace }).ANSWER_CACHE;
  const cache = history.length === 1 ? kv : undefined;
  const key = cache ? await cacheKey(MODEL, history[0].content) : "";
  const hit = cache ? await getCached(cache, key) : null;

  const { readable, writable } = new TransformStream<Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const send = (event: string, data: unknown) =>
    writer.write(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));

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

        const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
        const stream = client.beta.messages.stream(
          {
            model: MODEL,
            // Answers are a few sentences; this bounds cost if someone tries to force a long one.
            max_tokens: 4000,
            // Chat Q&A over provided context: low effort keeps answers fast without losing quality.
            output_config: { effort: "low" },
            // If a safety classifier declines, the API retries on a fallback model within the same call.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            system: SYSTEM_PROMPT,
            messages: buildMessages(history, context),
          },
          { signal: request.signal },
        );

        let answer = "";
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            answer += event.delta.text;
            await send("delta", { text: event.delta.text });
          }
        }
        const final = await stream.finalMessage();
        // Store only complete, normal answers; never refusals or truncated ones.
        if (cache && final.stop_reason === "end_turn" && answer.trim()) {
          await putCached(cache, key, { answer, sources });
        }
        if (final.stop_reason === "refusal") {
          await send("delta", {
            text: `\n\nI can't help with that one. For anything about ${FIRST_NAME}'s work, just ask, or reach out directly.`,
          });
        } else if (final.stop_reason === "max_tokens") {
          await send("delta", { text: " …" });
        }
        await send("done", {});
      } catch (err) {
        if (request.signal.aborted) return; // the visitor closed the chat; nothing to report
        console.error("chat failed", err);
        const message =
          err instanceof Anthropic.RateLimitError
            ? "The assistant is busy right now. Please try again in a minute."
            : `Sorry, something went wrong. Please try again, or email ${FIRST_NAME} at ${profile.email}.`;
        await send("error", { message }).catch(() => {});
      } finally {
        await writer.close().catch(() => {});
      }
    })(),
  );

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Answer-Cache": cache ? (hit ? "HIT" : "MISS") : "BYPASS",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
