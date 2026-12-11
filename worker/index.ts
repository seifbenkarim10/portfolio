// Worker entry: /api/* is handled here; every other path is served from dist/ by the assets binding.

import chunks from "../src/knowledge/chunks.json";
import type { Chunk } from "../src/knowledge/types";
import { ensureIndexed, indexVersion, readState } from "./auto-index";
import { handleChat } from "./chat";
import { embed, reindex } from "./retrieval";
import { handleStats } from "./stats";
import { handleTrack } from "./track";

/** Constant-time comparison so the token can't be guessed byte by byte from response timing. */
function sameSecret(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  if (x.length !== y.length) return false;
  return crypto.subtle.timingSafeEqual(x, y);
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url);
    // After a deploy that changed chunks.json, the first API request re-embeds in the background.
    if (pathname.startsWith("/api/")) ensureIndexed(env, ctx);

    if (pathname === "/api/chat") {
      if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
      return handleChat(request, env, ctx);
    }

    // Public, read-only: whether the vector index matches this deploy's knowledge. The deploy
    // script polls it; calling it also starts the automatic reindex (above) if one is due.
    if (pathname === "/api/status") {
      const [knowledge, state] = await Promise.all([indexVersion(), readState(env).catch(() => null)]);
      return Response.json(
        { knowledge, indexed: state?.version ?? null, upToDate: state?.version === knowledge, indexedAt: state?.indexedAt ?? null },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    // Forces a full re-embed (normally automatic, see worker/auto-index.ts):
    //   curl -X POST https://<site>/api/reindex -H "Authorization: Bearer $INDEX_TOKEN"
    if (pathname === "/api/reindex") {
      if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
      const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
      if (!env.INDEX_TOKEN || !sameSecret(token, env.INDEX_TOKEN)) {
        return Response.json({ error: "Unauthorized." }, { status: 401 });
      }
      const indexed = await reindex(env, chunks as Chunk[]);
      return Response.json({ indexed, note: "Vectorize applies upserts asynchronously; allow a few seconds." });
    }

    // Anonymous visitor analytics, sent by the page (see worker/track.ts).
    if (pathname === "/api/track") {
      if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
      return handleTrack(request, env);
    }

    // Aggregated analytics for the private /stats page; same token as reindex.
    if (pathname === "/api/stats") {
      const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
      if (!env.INDEX_TOKEN || !sameSecret(token, env.INDEX_TOKEN)) {
        return Response.json({ error: "Unauthorized." }, { status: 401 });
      }
      return handleStats(request, env);
    }

    // Retrieval inspector for tuning: which chunks rank for a question, with their similarity scores.
    //   curl "https://<site>/api/debug/retrieve?q=..." -H "Authorization: Bearer $INDEX_TOKEN"
    if (pathname === "/api/debug/retrieve") {
      const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
      if (!env.INDEX_TOKEN || !sameSecret(token, env.INDEX_TOKEN)) {
        return Response.json({ error: "Unauthorized." }, { status: 401 });
      }
      const q = new URL(request.url).searchParams.get("q") ?? "";
      const [vector] = await embed(env, [q]);
      const { matches } = await env.VECTORIZE.query(vector, { topK: 20, returnMetadata: "none" });
      return Response.json(matches.map((m) => ({ id: m.id, score: Number(m.score.toFixed(4)) })));
    }

    if (pathname.startsWith("/api/")) return Response.json({ error: "Not found." }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
