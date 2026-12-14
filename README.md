# Portfolio

Personal site: freelance services and professional career on one page, with an AI assistant that
answers visitors' questions using retrieval-augmented generation (RAG). Static Astro site served
by a Cloudflare Worker, which also runs the assistant's API.

## Run it

```sh
bun install
bun run dev       # http://localhost:4321 (site only; the chat shows "unavailable")
bun run build     # static site in dist/
bun run test      # Worker tests (no Cloudflare account needed)
bun run typecheck # type-check the Worker
```

Astro 7 requires Node >= 22.23, so the scripts run Astro on Bun (`bun --bun`).

## Edit content

All text lives in `src/data/`:
- `profile.ts`: profile, impact figures, services, projects, experience, skills
- `case-studies.ts`: the `/work/<slug>` pages (overview, architecture diagrams, implementation,
  challenges, results, screenshots, and a "what's done and what isn't" status list)

Colors are the CSS variables at the top of `src/styles/global.css`. Architecture diagrams are plain
data rendered by `src/components/Diagram.astro` (no diagram library).

Files in `public/`:
- `photo.webp` (or `.jpg` / `.png`): square portrait, shown in the hero and on the social card
- `cv.pdf` and `og.png`: generated, see below. The "Download CV" buttons appear when `cv.pdf` exists.
- `work/boutique/*.webp`: client screenshots, brand name blurred
- `work/projects/`: optional screenshots for the "More projects" cards; set `image` on the project in `profile.ts`
  (real captures only). The first `PROJECTS_VISIBLE` projects show before the "Show more" button.

After editing the data, regenerate what depends on it:

```sh
bun run knowledge   # the assistant's knowledge (see "Update the knowledge" below)
bun run assets      # public/cv.pdf (one-page, ATS-friendly) and public/og.png (1200×630 social card)
```

`bun run assets` uses a locally installed Chrome or Edge in headless mode (set `CHROME_PATH` if it
isn't found). Check the CV's page count after big edits: it is laid out to fit one A4 page.

## AI assistant (RAG)

```
            build time                                   each question
src/data/profile.ts ─┐                     visitor ──► /api/chat (Worker)
GitHub READMEs ──────┴► chunks.json                       │ rate limits (per visitor + site-wide)
                           │ /api/reindex                 │ embed question ── Workers AI bge-m3
                           ▼                              │ top-6 similar chunks ── Vectorize
             Workers AI bge-m3 embeddings                 │ gpt-oss-120b (Workers AI) answers
                           ▼                              ▼
                Vectorize index ◄──────────── streamed answer + sources (server-sent events)
```

| Part | Where |
| --- | --- |
| Knowledge builder (site data + README chunking) | `scripts/build-knowledge.ts` → `src/knowledge/chunks.json` |
| Embeddings, vector search, indexing | `worker/retrieval.ts` |
| System prompt and context assembly | `worker/prompt.ts` |
| Chat endpoint: validation, rate limits, streaming | `worker/chat.ts` |
| Answering model (Workers AI or Claude), one interface | `worker/generate.ts`, `src/data/assistant.ts` |
| Per-visitor daily question quota | `worker/quota.ts` |
| Answer cache for repeated opening questions | `worker/answer-cache.ts` |
| Automatic reindex when the knowledge changes | `worker/auto-index.ts`, `scripts/after-deploy.ts` |
| Routing, status, reindex and retrieval-debug endpoints | `worker/index.ts` |
| Chat widget (UI, streaming, safe Markdown) | `src/components/ChatWidget.astro` |
| End-to-end tests with mocked services | `tests/worker.test.ts` |

Embeddings use `bge-m3`, which is multilingual, so questions in French or Arabic still find English
content. The owner's name is removed from the search query: it appears in nearly every question
and otherwise pulls the generic profile chunks to the top. Results are diversified so one long
README can't fill all the slots (at most 2 chunks per source).

### Answering model

Answers come from `gpt-oss-120b`, an open-weight OpenAI model run by Cloudflare Workers AI. It
costs nothing within the free allowance of 10,000 neurons per day, which is about 80 questions,
and resets at 00:00 UTC. Once it's used up, the chat asks visitors to come back later or email you.

To switch to Claude (better answers, paid per token), set `ASSISTANT_PROVIDER = "claude"` in
`src/data/assistant.ts`, add the key with `npx wrangler secret put ANTHROPIC_API_KEY`, and
redeploy. If Claude's safety filter declines an answer, the API retries on a fallback model in
the same call (`fallbacks: "default"`). Set a monthly spend limit for the key's workspace in the
Claude Console: that is the hard cap on your bill.

To see what retrieval returns for a question:

```sh
curl -G https://<your-site>/api/debug/retrieve --data-urlencode "q=What has he built with AI?" \
  -H "Authorization: Bearer <INDEX_TOKEN>"
```

### Cost and abuse protection

- Embeddings, answers, Vectorize and KV all fit in Cloudflare's free tier.
- **Answer cache:** the first question of a conversation (often one of the suggested questions) is
  answered once, stored in Workers KV for 7 days, and served free and instantly to the
  next visitor who asks it, whatever the case, spacing or punctuation. Follow-up questions always go to the model.
  Editing the site's content changes the cache key, so visitors never get answers from old content.
  The response header `X-Answer-Cache` shows `HIT`, `MISS` or `BYPASS`.
- **Per visitor:** 5 questions per day (`DAILY_QUESTIONS` in `worker/quota.ts`; cached answers
  don't count; resets at 00:00 UTC) and at most 6 per minute. Visitors are identified by a daily hash
  of their IP address; raw IPs are never stored. The chat shows how many questions are left.
- **Per answer:** at most 1,500 output tokens and the last 6 conversation turns (`worker/chat.ts`),
  which keeps each question small (with Claude: at most about $0.06, usually under $0.02).
- **Site-wide:** 40 questions per minute (`ratelimits` in `wrangler.jsonc`). Requests from other
  websites are refused.
- When the free allowance (or, with Claude, the spend limit) runs out, the chat tells visitors to
  email you instead.

## Deploy (Cloudflare Workers, free plan)

One-time setup:

```sh
npx wrangler login
npx wrangler vectorize create portfolio-knowledge --dimensions=1024 --metric=cosine
npx wrangler secret put INDEX_TOKEN         # any long random string; protects /api/reindex
npx wrangler kv namespace create ANSWER_CACHE --binding ANSWER_CACHE --update-config   # answer cache
```

The last command adds the KV namespace to `wrangler.jsonc`. Without it the assistant still works, just uncached.

Then deploy:

```sh
bun run deploy
```

The vector index fills itself: see "Update the knowledge" below.

Update `site` in `astro.config.mjs` and `SITE` in `scripts/build-knowledge.ts` to the final
address. `site` also sets the addresses in `/sitemap.xml` and `/robots.txt`, which are generated at
build time (`src/pages/sitemap.xml.ts`, `src/pages/robots.txt.ts`); add new public pages to `PAGES`
in the sitemap file. Unknown paths show `src/pages/404.astro`. A custom domain can be added later in the Cloudflare dashboard (Worker → Settings → Domains).

To deploy on every push instead, connect the GitHub repo in the Cloudflare dashboard
(Workers & Pages → the Worker → Settings → Build) with the deploy command `bun run deploy`.

### Update the knowledge

```sh
bun run knowledge   # rebuilds src/knowledge/chunks.json from profile.ts and the GitHub READMEs
bun run deploy      # deploys, then waits until the live index matches
```

Reindexing is automatic. The Worker stores a fingerprint of the indexed chunks in KV; on the first
API request after a deploy whose chunks differ, it re-embeds them in the background and deletes
vectors of removed chunks. `bun run deploy` triggers that check itself and waits for it, so the
index is fresh before the first visitor arrives. Git-connected builds that only run
`wrangler deploy` get the same update on the first visit.

`GET /api/status` shows whether the index matches the deployed knowledge. To force a full
re-embed: `curl -X POST https://<your-site>/api/reindex -H "Authorization: Bearer <INDEX_TOKEN>"`.

### Try the assistant locally

Put the secrets in a `.dev.vars` file (git-ignored):

```
INDEX_TOKEN=...
# ANTHROPIC_API_KEY=...   only when ASSISTANT_PROVIDER is "claude"
```

Then `bun run dev:worker` serves the built site and the API at http://localhost:8787, using the real
Workers AI and Vectorize index on your Cloudflare account.

## Contact form (free)

Create a free access key at https://web3forms.com and put it in `WEB3FORMS_ACCESS_KEY` in
`src/data/profile.ts`. While empty, the contact section shows email and LinkedIn only.

## Visitor analytics (free, no cookies)

The site records what visitors do on the page and shows it on a private dashboard at `/stats`.

What is recorded:
- page views, with where the visit came from (`utm_source`, referring site, or direct), country and device
- which sections people actually reach, and how far they scroll (25 / 50 / 75 / 100 %)
- clicks on links and buttons, labeled by where they are (`hero: Start a project`, `project Job Copilot: GitHub`)
- project filters, the AI assistant (opened, suggestions clicked, questions, limit reached, errors)
- the contact form: started vs. sent
- time on the page while the tab is visible

How it stays private: no cookies and nothing stored in visitors' browsers. A visitor is a daily
hash of their IP address and browser, so visits can't be linked across days and raw IPs are never
stored. Questions typed into the assistant are not recorded. Visitors with Global Privacy Control
or Do Not Track enabled send nothing, and crawlers are ignored. That's why there's no consent banner.

| Part | Where |
| --- | --- |
| Events sent from the page | `src/scripts/track.ts` (used by `index.astro` and `ChatWidget.astro`) |
| Validation and storage in Cloudflare D1 | `worker/track.ts` (`POST /api/track`) |
| Chat events, recorded server-side | `worker/chat.ts` |
| Queries for the dashboard | `worker/stats.ts` (`GET /api/stats`) |
| Dashboard | `src/pages/stats.astro` |

Events are kept for 90 days, then deleted automatically. The free D1 plan (100,000 writes a day)
is far more than a portfolio needs.

Setup: none beyond the D1 database in `wrangler.jsonc` (`EVENTS_DB`, created once with
`npx wrangler d1 create portfolio-analytics --binding EVENTS_DB --update-config`). The Worker
creates its table on first use. Open `https://<your-site>/stats` and sign in with your
`INDEX_TOKEN`. Tick "Don't count my own visits from this browser" on each browser you use, so
your visits don't skew the numbers.

To look at the raw events:

```sh
npx wrangler d1 execute portfolio-analytics --remote --command "SELECT * FROM events ORDER BY id DESC LIMIT 20"
```

Nothing is sent from `localhost`. To see where visitors come from when you share a link, add
`?utm_source=...` to it, for example `https://<your-site>/?utm_source=cv`.
