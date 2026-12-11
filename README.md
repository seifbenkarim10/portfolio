# Portfolio

Personal site: freelance services and professional career on one page, with an AI assistant that
answers visitors' questions using retrieval-augmented generation (RAG). Static Astro site served
by a Cloudflare Worker, which also runs the assistant's API.

## Run it

```sh
bun install
bun run dev       # http://localhost:4321 (site only; the chat shows "unavailable")
bun run build     # static site in dist/
bun run test      # Worker tests (no Cloudflare or Anthropic account needed)
bun run typecheck # type-check the Worker
```

Astro 7 requires Node >= 22.23, so the scripts run Astro on Bun (`bun --bun`).

## Edit content

All text lives in `src/data/profile.ts` (profile, services, projects, experience, skills).
Colors are the CSS variables at the top of `src/styles/global.css`.

Optional files in `public/`, picked up on the next build:
- `photo.webp` (or `.jpg` / `.png`): square portrait, shown in the hero and used as the social preview image
- `cv.pdf`: adds a "Download CV" button. Use a version without phone number and date of birth.

After editing `profile.ts`, refresh the assistant's knowledge too: see "Update the knowledge" below.

## AI assistant (RAG)

```
            build time                                   each question
src/data/profile.ts ─┐                     visitor ──► /api/chat (Worker)
GitHub READMEs ──────┴► chunks.json                       │ rate limits (per visitor + site-wide)
                           │ /api/reindex                 │ embed question ── Workers AI bge-m3
                           ▼                              │ top-6 similar chunks ── Vectorize
             Workers AI bge-m3 embeddings                 │ Claude Opus 5.5 answers from the chunks
                           ▼                              ▼
                Vectorize index ◄──────────── streamed answer + sources (server-sent events)
```

| Part | Where |
| --- | --- |
| Knowledge builder (site data + README chunking) | `scripts/build-knowledge.ts` → `src/knowledge/chunks.json` |
| Embeddings, vector search, indexing | `worker/retrieval.ts` |
| System prompt and context assembly | `worker/prompt.ts` |
| Chat endpoint: validation, rate limits, streaming | `worker/chat.ts` |
| Answer cache for repeated opening questions | `worker/answer-cache.ts` |
| Routing, protected reindex endpoint | `worker/index.ts` |
| Chat widget (UI, streaming, safe Markdown) | `src/components/ChatWidget.astro` |
| End-to-end tests with mocked services | `tests/worker.test.ts` |

Embeddings use `bge-m3`, which is multilingual, so questions in French or Arabic still find English
content. If Claude's safety filter declines an answer, the API retries on a fallback model in the
same call (`fallbacks: "default"`).

### Cost and abuse protection

- Embeddings, Vectorize and KV fit in Cloudflare's free tier.
- **Answer cache:** the first question of a conversation (often one of the suggested questions) is
  answered by Claude once, stored in Workers KV for 7 days, and served free and instantly to the
  next visitor who asks it, whatever the case, spacing or punctuation. Follow-up questions always go to Claude.
  Editing the site's content changes the cache key, so visitors never get answers from old content.
  The response header `X-Answer-Cache` shows `HIT`, `MISS` or `BYPASS`.
- Claude Opus 5.5 costs $4 / $20 per million input/output tokens: roughly $0.01–0.02 per question.
- Each visitor gets 6 questions per minute and the whole site 40 per minute (`ratelimits` in
  `wrangler.jsonc`). Requests from other websites are refused.
- **Set a monthly spend limit** for the API key's workspace in the Anthropic Console
  (Settings → Limits). That is the hard cap on your bill.

## Deploy (Cloudflare Workers, free plan)

One-time setup:

```sh
npx wrangler login
npx wrangler vectorize create portfolio-knowledge --dimensions=1024 --metric=cosine
npx wrangler secret put ANTHROPIC_API_KEY   # from https://console.anthropic.com → API keys
npx wrangler secret put INDEX_TOKEN         # any long random string; protects /api/reindex
npx wrangler kv namespace create ANSWER_CACHE --binding ANSWER_CACHE --update-config   # answer cache
```

The last command adds the KV namespace to `wrangler.jsonc`. Without it the assistant still works, just uncached.

Deploy, then fill the vector index:

```sh
bun run deploy
curl -X POST https://seif-portfolio.<your-subdomain>.workers.dev/api/reindex \
  -H "Authorization: Bearer <INDEX_TOKEN>"
```

Update `site` in `astro.config.mjs` and `SITE` in `scripts/build-knowledge.ts` to the final
address. A custom domain can be added later in the Cloudflare dashboard (Worker → Settings → Domains).

To deploy on every push instead, connect the GitHub repo in the Cloudflare dashboard
(Workers & Pages → the Worker → Settings → Build) with the deploy command `bun run deploy`.

### Update the knowledge

```sh
bun run knowledge   # rebuilds src/knowledge/chunks.json from profile.ts and the GitHub READMEs
bun run deploy
curl -X POST https://<your-site>/api/reindex -H "Authorization: Bearer <INDEX_TOKEN>"
```

Chunk ids are stable, so reindexing updates in place. If you remove a project, delete its old
vectors with `npx wrangler vectorize delete-vectors portfolio-knowledge --ids <id>`.

### Try the assistant locally

Put the two secrets in a `.dev.vars` file (git-ignored):

```
ANTHROPIC_API_KEY=...
INDEX_TOKEN=...
```

Then `bun run dev:worker` serves the built site and the API at http://localhost:8787, using the real
Workers AI and Vectorize index on your Cloudflare account.

## Contact form (free)

Create a free access key at https://web3forms.com and put it in `WEB3FORMS_ACCESS_KEY` in
`src/data/profile.ts`. While empty, the contact section shows email and LinkedIn only.
