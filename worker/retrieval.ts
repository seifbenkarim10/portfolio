// Retrieval half of the RAG pipeline: embeddings (Workers AI) + vector search (Vectorize).

import type { Chunk } from "../src/knowledge/types";

export const EMBEDDING_MODEL = "@cf/baai/bge-m3"; // multilingual: questions in French or Arabic still match
export const DIMENSIONS = 1024;
const EMBED_BATCH = 20;

export type Retrieved = Chunk & { score: number };

/** Embeds texts with bge-m3. Fails loudly if the model's output shape ever changes. */
export async function embed(env: Env, texts: string[]): Promise<number[][]> {
  const out = await env.AI.run(EMBEDDING_MODEL, { text: texts, truncate_inputs: true });
  const vectors = "data" in out ? out.data : undefined;
  if (!vectors || vectors.length !== texts.length || vectors[0]?.length !== DIMENSIONS) {
    throw new Error(`Unexpected embedding output from ${EMBEDDING_MODEL}`);
  }
  return vectors;
}

/** Finds the chunks closest in meaning to the query. */
export async function retrieve(env: Env, query: string, topK = 6): Promise<Retrieved[]> {
  const [vector] = await embed(env, [query]);
  const { matches } = await env.VECTORIZE.query(vector, { topK, returnMetadata: "all" });
  return matches
    .filter((m) => m.metadata)
    .map((m) => ({
      id: m.id,
      score: m.score,
      title: String(m.metadata!.title),
      url: String(m.metadata!.url),
      text: String(m.metadata!.text),
    }));
}

/** Embeds every chunk and upserts it into the index. Ids are stable, so re-running updates in place. */
export async function reindex(env: Env, chunks: Chunk[]): Promise<number> {
  let count = 0;
  for (let i = 0; i < chunks.length; i += EMBED_BATCH) {
    const batch = chunks.slice(i, i + EMBED_BATCH);
    // Embed the title with the text so a chunk carries its own context ("Auth Service README: ...").
    const vectors = await embed(env, batch.map((c) => `${c.title}\n${c.text}`));
    await env.VECTORIZE.upsert(
      batch.map((c, j) => ({
        id: c.id,
        values: vectors[j],
        metadata: { title: c.title, url: c.url, text: c.text },
      })),
    );
    count += batch.length;
  }
  return count;
}
