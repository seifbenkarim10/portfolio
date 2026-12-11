// Keeps the vector index in step with src/knowledge/chunks.json without a manual /api/reindex.
//
// A fingerprint of the chunks (and the embedding model) is stored in KV next to the list of
// indexed ids. On the first API request an isolate handles, it compares that fingerprint with the
// one built into this deploy; if they differ it re-embeds everything, deletes vectors whose chunk
// was removed, and records the new state. This works however the Worker was deployed (CLI or a
// git-connected build), and costs one KV read per isolate when nothing changed.

import chunks from "../src/knowledge/chunks.json";
import type { Chunk } from "../src/knowledge/types";
import { EMBEDDING_MODEL, reindex } from "./retrieval";

const STATE_KEY = "index:state";
const LOCK_KEY = "index:lock";
const LOCK_SECONDS = 120; // KV's minimum TTL is 60 s; a reindex takes a few seconds

export type IndexState = { version: string; ids: string[]; indexedAt: string };

const knowledge = chunks as Chunk[];
let version: Promise<string> | undefined;

/** Fingerprint of what should be in the index. Changes when any chunk or the embedding model does. */
export function indexVersion(): Promise<string> {
  version ??= crypto.subtle
    .digest("SHA-256", new TextEncoder().encode(`${EMBEDDING_MODEL}\n${JSON.stringify(knowledge)}`))
    .then((buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16));
  return version;
}

function kvOf(env: Env): KVNamespace | undefined {
  return (env as Env & { ANSWER_CACHE?: KVNamespace }).ANSWER_CACHE;
}

export async function readState(env: Env): Promise<IndexState | null> {
  return (await kvOf(env)?.get<IndexState>(STATE_KEY, "json")) ?? null;
}

/** Re-embeds when the deployed chunks differ from what was last indexed. Returns true if it reindexed. */
export async function syncIndex(env: Env): Promise<boolean> {
  const kv = kvOf(env);
  if (!kv) return false; // without KV there is nowhere to remember the state: use /api/reindex
  const current = await indexVersion();
  const state = await readState(env);
  if (state?.version === current) return false;

  // Several isolates start at once after a deploy; let only one of them do the work.
  if (await kv.get(LOCK_KEY)) return false;
  await kv.put(LOCK_KEY, current, { expirationTtl: LOCK_SECONDS });
  try {
    await reindex(env, knowledge);
    const ids = knowledge.map((c) => c.id);
    const keep = new Set(ids);
    const removed = (state?.ids ?? []).filter((id) => !keep.has(id));
    if (removed.length) await env.VECTORIZE.deleteByIds(removed);
    await kv.put(STATE_KEY, JSON.stringify({ version: current, ids, indexedAt: new Date().toISOString() } satisfies IndexState));
    console.log(`auto-index: indexed ${ids.length} chunks (${current}), removed ${removed.length}`);
    return true;
  } finally {
    await kv.delete(LOCK_KEY);
  }
}

// One check per isolate (per env object, so tests with fresh envs each get their own).
const checked = new WeakMap<Env, Promise<unknown>>();

/** Runs syncIndex in the background, at most once per isolate; never delays or breaks the request. */
export function ensureIndexed(env: Env, ctx: ExecutionContext): void {
  if (checked.has(env)) return;
  const run = syncIndex(env).catch((err) => {
    console.error("auto-index failed", err);
    checked.delete(env); // try again on a later request
  });
  checked.set(env, run);
  ctx.waitUntil(run);
}
