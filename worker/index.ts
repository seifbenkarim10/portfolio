// Worker entry: /api/* is handled here; every other path is served from dist/ by the assets binding.

import chunks from "../src/knowledge/chunks.json";
import type { Chunk } from "../src/knowledge/types";
import { handleChat } from "./chat";
import { reindex } from "./retrieval";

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

    if (pathname === "/api/chat") {
      if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
      return handleChat(request, env, ctx);
    }

    // Re-embeds the knowledge base. Run after each deploy that changes src/knowledge/chunks.json:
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

    if (pathname.startsWith("/api/")) return Response.json({ error: "Not found." }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
