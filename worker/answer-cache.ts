// Answer cache: the first question of a conversation ("Is Seif available?", the suggested questions...)
// is answered once by Claude, then served from Workers KV for free until the knowledge changes.
//
// Only opening questions are cached: a follow-up depends on the conversation before it.
// The key includes a fingerprint of the model, system prompt and knowledge base, so editing the site
// and redeploying makes every old entry unreachable (they expire on their own).

import chunks from "../src/knowledge/chunks.json";
import { SYSTEM_PROMPT } from "./prompt";

const TTL_SECONDS = 7 * 24 * 60 * 60;

export type CachedAnswer = { answer: string; sources: { title: string; url: string }[] };

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** "  Is Seif AVAILABLE for freelance work?? " and "is seif available for freelance work" share an entry. */
export function normalizeQuestion(q: string): string {
  return q
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[\s?!.。؟]+$/u, "")
    .trim();
}

const versions = new Map<string, Promise<string>>();
/** Changes whenever the model, the prompt or the knowledge base changes. Computed once per model. */
export function knowledgeVersion(model: string): Promise<string> {
  let version = versions.get(model);
  if (!version) {
    version = sha256(`${model}\n${SYSTEM_PROMPT}\n${JSON.stringify(chunks)}`).then((h) => h.slice(0, 16));
    versions.set(model, version);
  }
  return version;
}

export async function cacheKey(model: string, question: string): Promise<string> {
  return `answer:${await knowledgeVersion(model)}:${(await sha256(normalizeQuestion(question))).slice(0, 32)}`;
}

export async function getCached(kv: KVNamespace, key: string): Promise<CachedAnswer | null> {
  try {
    return await kv.get<CachedAnswer>(key, "json");
  } catch {
    return null; // a cache failure must never break the chat
  }
}

export async function putCached(kv: KVNamespace, key: string, value: CachedAnswer): Promise<void> {
  try {
    await kv.put(key, JSON.stringify(value), { expirationTtl: TTL_SECONDS });
  } catch (err) {
    console.error("answer cache write failed", err);
  }
}
