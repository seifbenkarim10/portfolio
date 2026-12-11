// Generation half of the RAG pipeline, behind one interface so the answering model is a setting.
// Each provider yields text pieces as they arrive and reports how the answer ended.

import Anthropic from "@anthropic-ai/sdk";
import { MODELS, type Provider } from "../src/data/assistant";
import type { ChatTurn } from "./prompt";

export type StopReason = "end" | "length" | "refusal";

export type Generation = {
  /** Text pieces in order; iterate once. */
  text: AsyncIterable<string>;
  /** Resolves after `text` is fully consumed. */
  stop: () => Promise<StopReason>;
};

/** Raised for failures a visitor should hear about in plain words (quota used up, spend limit...). */
export class AnswerUnavailable extends Error {}

// Answers are a few sentences; this cap only bites if someone tries to force a long one.
// It includes the model's reasoning tokens.
const MAX_OUTPUT_TOKENS = 1500;

export function generate(
  provider: Provider,
  env: Env,
  system: string,
  messages: ChatTurn[],
  signal: AbortSignal,
): Generation {
  return provider === "claude"
    ? generateWithClaude(env, system, messages, signal)
    : generateWithWorkersAI(env, system, messages, signal);
}

// --- Claude (Anthropic API) ------------------------------------------------------------

function generateWithClaude(env: Env, system: string, messages: ChatTurn[], signal: AbortSignal): Generation {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const stream = client.beta.messages.stream(
    {
      model: MODELS.claude.id,
      max_tokens: MAX_OUTPUT_TOKENS,
      // Chat Q&A over provided context: low effort keeps answers fast without losing quality.
      output_config: { effort: "low" },
      // If a safety classifier declines, the API retries on a fallback model within the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages,
    },
    { signal },
  );

  async function* text() {
    try {
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
      }
    } catch (err) {
      // A 400 here almost always means the monthly spend limit was reached (this code builds the request).
      if (err instanceof Anthropic.BadRequestError) throw new AnswerUnavailable("spend limit");
      if (err instanceof Anthropic.RateLimitError) throw new AnswerUnavailable("busy");
      throw err;
    }
  }

  return {
    text: text(),
    stop: async () => {
      const final = await stream.finalMessage();
      return final.stop_reason === "refusal" ? "refusal" : final.stop_reason === "max_tokens" ? "length" : "end";
    },
  };
}

// --- gpt-oss-120b on Workers AI -----------------------------------------------------------

/** One parsed server-sent event from Workers AI's text-generation stream. */
type AiChunk = {
  response?: string; // legacy Workers AI format
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[]; // OpenAI format
};

function generateWithWorkersAI(env: Env, system: string, messages: ChatTurn[], signal: AbortSignal): Generation {
  let stopReason: StopReason = "end";

  async function* text() {
    let stream: ReadableStream<Uint8Array>;
    try {
      stream = (await env.AI.run(MODELS["workers-ai"].id, {
        messages: [{ role: "system", content: system }, ...messages],
        stream: true,
        max_tokens: MAX_OUTPUT_TOKENS,
        // Reasoning can't be turned off on this model; low keeps answers fast and within the token cap.
        reasoning_effort: "low",
      })) as unknown as ReadableStream<Uint8Array>;
    } catch (err) {
      // On the free plan, requests fail once the daily allowance is used up (resets 00:00 UTC).
      console.error("workers ai request failed", err);
      throw new AnswerUnavailable("workers ai unavailable");
    }

    const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
    signal.addEventListener("abort", () => reader.cancel().catch(() => {}), { once: true });
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let newline: number;
      while ((newline = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") return;
        let chunk: AiChunk;
        try {
          chunk = JSON.parse(data);
        } catch {
          continue; // ignore keep-alives or anything that isn't JSON
        }
        const choice = chunk.choices?.[0];
        if (choice?.finish_reason === "length") stopReason = "length";
        // Reasoning arrives in separate fields (reasoning / reasoning_content) and is never shown.
        const piece = choice?.delta?.content ?? chunk.response;
        if (piece) yield piece;
      }
    }
  }

  return { text: text(), stop: async () => stopReason };
}
