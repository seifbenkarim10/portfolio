// The /work/<slug> pages. Every statement here must be checkable against the code, the repository
// docs or the owner's own account. Mark anything unfinished in `status`, never in passing.

export type DiagramNode = { label: string; detail?: string };
/** A diagram reads left to right (top to bottom on phones); nodes in one stage sit side by side. */
export type Diagram = { title: string; caption: string; stages: { title: string; nodes: DiagramNode[] }[] };

export type Cover =
  | { type: "image"; src: string; alt: string; width: number; height: number }
  | { type: "bars"; items: { label: string; seconds: number; value: string }[] }
  | { type: "flow"; steps: string[] };

export type Screenshot = { src: string; alt: string; caption: string; width: number; height: number; mobile?: boolean };

export type StatusState = "Done" | "Partial" | "Not yet";

export type CaseStudy = {
  slug: string;
  title: string;
  kind: "Professional" | "Personal" | "Freelance";
  context: string;
  /** One line for cards and search results: the problem and what was built. */
  summary: string;
  description: string; // meta description, ~155 characters
  highlight: { value: string; label: string };
  cover: Cover;
  stack: string[];
  github?: string;
  live?: { href: string; label: string };
  /** Shows an "Ask the assistant" button that opens the chat on the page. */
  tryAssistant?: boolean;
  note?: string; // confidentiality or anonymity notice
  overview: string;
  problem: string[];
  objectives: string[];
  diagrams: Diagram[];
  contribution: string;
  implementation: { title: string; text: string }[];
  ai?: { title: string; text: string }[];
  challenges: { challenge: string; solution: string }[];
  results: string[];
  screenshots?: Screenshot[];
  status: { item: string; state: StatusState; note?: string }[];
};

export const caseStudies: CaseStudy[] = [
  {
    slug: "backend-performance-migration",
    title: "Backend performance migration",
    kind: "Professional",
    context: "Roam Smart · In production",
    summary:
      "A Spring Boot module that collected and transformed data took up to 20 s. Rewritten as a NestJS microservice on MongoDB aggregation pipelines, it answers in about 3.5 s.",
    description:
      "Case study: rewriting a slow Spring Boot data module as a NestJS microservice with MongoDB aggregation pipelines, from up to 20 s to about 3.5 s.",
    highlight: { value: "~3.5 s", label: "down from up to 20 s" },
    cover: {
      type: "bars",
      items: [
        { label: "Before · Spring Boot", seconds: 20, value: "up to 20 s" },
        { label: "After · NestJS + aggregation", seconds: 3.5, value: "~3.5 s" },
      ],
    },
    stack: ["Node.js", "NestJS", "TypeScript", "MongoDB", "Aggregation pipelines", "Spring Boot (legacy)"],
    note: "This is my employer's private code, so this page describes the approach and the result, without code, data or screenshots.",
    overview:
      "At Roam Smart, a telecom roaming software company, one backend module collected data from MongoDB and transformed it into the shape the platform needed. Written in Java with Spring Boot, it took up to 20 seconds to answer, depending on the operation. I rewrote it as a NestJS microservice that does the collection and transformation inside MongoDB with aggregation pipelines. It answered in about 3.5 seconds in my benchmarks, then replaced the old module in production, where it runs faster still.",
    problem: [
      "Depending on the operation, users of the platform waited up to 20 seconds for this module to respond.",
      "In the Spring Boot version, the data was collected and then transformed in application code, so the service did work that the database is built to do next to the data.",
    ],
    objectives: [
      "Cut the module's response time substantially",
      "Return the same results to the rest of the platform",
      "Show, first as a proof of concept, that a NestJS microservice could replace the legacy module",
    ],
    diagrams: [
      {
        title: "Before · up to 20 s",
        caption: "The data was collected, then transformed in Java code inside the service.",
        stages: [
          { title: "Caller", nodes: [{ label: "Platform", detail: "requests an operation" }] },
          { title: "Service", nodes: [{ label: "Spring Boot module", detail: "collects the data, then transforms it in Java" }] },
          { title: "Database", nodes: [{ label: "MongoDB", detail: "returns the data to transform" }] },
        ],
      },
      {
        title: "After · about 3.5 s",
        caption: "The collect-and-transform work runs inside MongoDB as aggregation pipelines.",
        stages: [
          { title: "Caller", nodes: [{ label: "Platform", detail: "requests an operation" }] },
          { title: "Service", nodes: [{ label: "NestJS microservice", detail: "REST API in TypeScript; builds and runs the pipeline" }] },
          { title: "Database", nodes: [{ label: "MongoDB aggregation pipeline", detail: "collects and reshapes the data next to where it is stored" }] },
        ],
      },
    ],
    contribution:
      "I led this work as a proof of concept: I rewrote the module as a NestJS microservice, wrote the aggregation pipelines, and benchmarked the old and new versions on my machine before the new service went to production.",
    implementation: [
      {
        title: "A NestJS microservice",
        text: "The new service is written in TypeScript with NestJS and exposes REST APIs, like the other microservices I build at Roam Smart.",
      },
      {
        title: "Aggregation pipelines do the heavy lifting",
        text: "Collection and transformation moved into MongoDB aggregation pipelines, so MongoDB filters, combines and reshapes the data next to where it is stored, and only the result travels to the service.",
      },
      {
        title: "Measured before and after",
        text: "I timed the same operations on the old and new versions locally: up to 20 seconds before, about 3.5 seconds after.",
      },
    ],
    challenges: [
      {
        challenge: "Logic written as Java code had to become pipeline stages.",
        solution:
          "I expressed the collect-and-transform steps as MongoDB aggregation stages, so they run inside the database instead of in the service.",
      },
      {
        challenge: "The rest of the platform depended on this module.",
        solution:
          "The new service was benchmarked on the same operations locally before it replaced the old module in production.",
      },
    ],
    results: [
      "Response time from up to 20 s to about 3.5 s in local benchmarks",
      "The new microservice replaced the Spring Boot module in production, where it responds faster than in the local benchmarks",
    ],
    status: [
      { item: "Rewrite as a NestJS microservice on aggregation pipelines", state: "Done" },
      { item: "Deployed to production, replacing the old module", state: "Done" },
      {
        item: "Published production timings",
        state: "Not yet",
        note: "The figures above are local benchmarks; production is faster, but I don't have numbers I can publish.",
      },
    ],
  },

  {
    slug: "rag-portfolio-assistant",
    title: "RAG assistant for this portfolio",
    kind: "Personal",
    context: "Personal project · Live on this site",
    summary:
      "Visitors ask about my work in plain language. A Cloudflare Worker retrieves the relevant facts from a vector index and streams a short, grounded answer with its sources.",
    description:
      "Case study: a retrieval-augmented generation (RAG) assistant on Cloudflare Workers, with multilingual embeddings, Vectorize, streaming, rate limits and an answer cache.",
    highlight: { value: "Live", label: "try it on this page" },
    cover: { type: "flow", steps: ["Visitor question", "Guard · limits & quota", "Embed · bge-m3", "Vectorize · best 6 chunks", "LLM · streamed answer + sources"] },
    stack: ["TypeScript", "Cloudflare Workers", "Workers AI", "bge-m3", "Vectorize", "Workers KV", "Server-sent events", "Bun test"],
    github: "https://github.com/seifbenkarim10/portfolio",
    tryAssistant: true,
    overview:
      "The chat on this site answers recruiters' and clients' questions about my work. It is a complete retrieval-augmented generation (RAG) system: a build step turns the site's content and my GitHub READMEs into small chunks, a Cloudflare Worker embeds them into a vector index, and each question retrieves the closest chunks before a language model writes a short answer that streams to the browser together with its sources.",
    problem: [
      "Visitors skim a portfolio in about a minute and often have one specific question (\"Has he used Kafka?\", \"What has he built with AI?\") that the page layout can't anticipate.",
      "The constraints: answers must stick to the facts, because a confident wrong answer in front of a recruiter does real harm; it has to run within Cloudflare's free tier; and it must hold up against abuse.",
    ],
    objectives: [
      "Answers grounded in my own content, with the sources shown",
      "Questions in French or Arabic still find English content",
      "No running cost, with hard limits on usage",
      "The index stays in sync with the site automatically after each deploy",
    ],
    diagrams: [
      {
        title: "Indexing",
        caption: "Runs at build time and on the first request after a deploy whose content changed.",
        stages: [
          { title: "Sources", nodes: [{ label: "Site content", detail: "profile, projects, case studies" }, { label: "GitHub READMEs", detail: "public repositories" }] },
          { title: "Chunking", nodes: [{ label: "build-knowledge.ts", detail: "one chunk per entry; READMEs split by section, ≤ 1,800 characters" }] },
          { title: "Embedding", nodes: [{ label: "Workers AI · bge-m3", detail: "multilingual, 1,024 dimensions, batches of 20" }] },
          { title: "Storage", nodes: [{ label: "Vectorize index", detail: "cosine similarity; text kept as metadata" }] },
        ],
      },
      {
        title: "Answering a question",
        caption: "Every step runs in one Cloudflare Worker; the answer streams as server-sent events.",
        stages: [
          { title: "Guard", nodes: [{ label: "POST /api/chat", detail: "validation, same-origin check, rate limits, daily quota" }] },
          { title: "Cache", nodes: [{ label: "Workers KV", detail: "opening questions answered once, served free for 7 days" }] },
          { title: "Retrieve", nodes: [{ label: "Embed query → Vectorize", detail: "top 12, diversified to 6 (≤ 2 per README)" }] },
          { title: "Generate", nodes: [{ label: "gpt-oss-120b", detail: "system rules + retrieved excerpts; ≤ 1,500 output tokens" }] },
          { title: "Stream", nodes: [{ label: "Browser", detail: "sources first, then the answer as it is written" }] },
        ],
      },
    ],
    contribution: "Solo project: design, implementation, tests and deployment.",
    implementation: [
      {
        title: "Knowledge builder",
        text: "A Bun script reads the site's data and fetches each linked repository's README from the GitHub API, cleans the Markdown (drops images, badges and ASCII diagrams) and writes the chunks to a committed JSON file, so builds never depend on the network.",
      },
      {
        title: "Streaming chat endpoint",
        text: "The Worker validates a bounded conversation (last 6 turns, 600 characters per question), retrieves context, and streams server-sent events: the sources, then pieces of the answer, then a done or error event with a message that is safe to show.",
      },
      {
        title: "Self-updating index",
        text: "The Worker stores a fingerprint of the indexed chunks in KV. On the first request after a deploy with different content, it re-embeds them in the background and deletes vectors of removed chunks; the deploy script waits until the live index matches.",
      },
      {
        title: "Swappable model",
        text: "One interface covers both answering models: the free gpt-oss-120b on Workers AI (the current setting) and Claude, which is implemented and can be switched on with one setting and an API key.",
      },
    ],
    ai: [
      {
        title: "Embedding strategy",
        text: "bge-m3 is multilingual, so a question in French or Arabic matches English content. Each chunk is embedded together with its title (\"Auth Service README: …\") so it carries its own context.",
      },
      {
        title: "Chunking strategy",
        text: "Site entries are already small and self-contained: one chunk per project, job or skills list. READMEs are split on their second-level headings, then paragraphs are packed into chunks of at most 1,800 characters.",
      },
      {
        title: "Retrieval",
        text: "The search query is the visitor's last two questions, so follow-ups keep their context. My name is removed from the query: it appears in every chunk, carries no signal, and was pulling generic profile chunks to the top. The Worker takes the 12 closest chunks and keeps the best 6 with at most 2 from the same README, so one long README can't crowd out everything else.",
      },
      {
        title: "Hallucination mitigation",
        text: "The system prompt requires every fact to come from the retrieved excerpts, tells the model to say it doesn't know and point to my email when the answer isn't there, forbids borrowing a technology from one project to describe another, and treats retrieved text as data rather than instructions. The sources are shown under every answer.",
      },
      {
        title: "Evaluation",
        text: "There is no automated answer-quality evaluation yet. Retrieval is checked by hand through a token-protected debug endpoint that returns what a question retrieves; that is how the name-in-query problem was found and measured.",
      },
      {
        title: "Latency and cost",
        text: "Answers stream, so the first words appear quickly. Output is capped at 1,500 tokens and history at 6 turns. Opening questions are cached in KV and served instantly at no cost, and the cache key includes the content version, so edits never serve stale answers. Each visitor gets 5 questions a day; there are also per-minute limits per visitor and site-wide. Everything fits Cloudflare's free tier: about 80 answers a day.",
      },
    ],
    challenges: [
      {
        challenge: "Questions mentioning my name retrieved my generic profile instead of the relevant projects.",
        solution: "Measured it with the debug endpoint, then stripped the name from the search query only; the model still sees the visitor's exact words.",
      },
      {
        challenge: "One long README could fill every retrieval slot.",
        solution: "Over-fetch, then diversify: at most two chunks per README among the six kept.",
      },
      {
        challenge: "After a deploy, the index could lag behind the new content.",
        solution: "A content fingerprint in KV triggers a background re-index on the first request, and the deploy script waits for it.",
      },
      {
        challenge: "A public chatbot invites abuse and surprise bills.",
        solution: "Per-visitor daily quota (identified by a daily hash of the IP, never stored raw), per-minute limits, a site-wide limit, capped tokens and an answer cache.",
      },
    ],
    results: [
      "Live on this site, answering in English, French and Arabic",
      "Runs at no cost within Cloudflare's free tier",
      "The Worker's 37 automated tests run with mocked Workers AI, Vectorize and KV",
      "The index refreshes itself after every content change",
    ],
    status: [
      { item: "Indexing, retrieval, streaming answers with sources", state: "Done" },
      { item: "Rate limits, daily quota, answer cache, automatic re-index", state: "Done" },
      { item: "Claude as the answering model", state: "Partial", note: "Implemented and tested; switched off because it is paid per token." },
      { item: "Automated evaluation of answer quality", state: "Not yet" },
    ],
  },

  {
    slug: "job-platform-api",
    title: "Job Platform API",
    kind: "Personal",
    context: "Personal project · Open source",
    summary:
      "A NestJS service that ingests remote-job listings from five sources on a Redis-backed queue, normalizes them into one schema and serves them through a cached REST API with Meilisearch search.",
    description:
      "Case study: a NestJS job aggregation API with scheduled, retryable ingestion from five sources, MongoDB, Redis caching and typo-tolerant Meilisearch search.",
    highlight: { value: "5 sources", label: "ingested on a retryable queue" },
    cover: { type: "flow", steps: ["5 job sources", "Bull queue · Redis", "Normalize & upsert", "MongoDB + Meilisearch", "REST API"] },
    stack: ["NestJS", "TypeScript", "MongoDB", "Mongoose", "Redis", "Bull", "Meilisearch", "Docker Compose"],
    github: "https://github.com/seifbenkarim10/Job-Platform-API",
    overview:
      "A NestJS service that collects remote-job listings from five public sources, normalizes them into one schema, stores them in MongoDB and makes them searchable through Meilisearch. It exposes a versioned REST API (/api/v1) for jobs, search, companies and ingestion. The Job Copilot project adds a RAG layer on top of it.",
    problem: [
      "Job listings are spread across job boards, each with its own format, fields and update rhythm, and one of them only offers an RSS feed.",
      "A single API over all of them needs ingestion that keeps going when one source is slow or failing, no duplicates when the same listings are fetched again, and search that tolerates typos.",
    ],
    objectives: [
      "One normalized job schema across all sources",
      "Scheduled ingestion with retries, visible in a dashboard",
      "Re-running ingestion never creates duplicates",
      "Fast full-text search with filters and sorting",
    ],
    diagrams: [
      {
        title: "Ingestion and serving",
        caption: "Scheduled jobs go through a Bull queue on Redis; MongoDB is the source of truth and Meilisearch the search index.",
        stages: [
          {
            title: "Sources",
            nodes: [
              { label: "Remotive · Arbeitnow · RemoteOK · Adzuna", detail: "JSON APIs" },
              { label: "We Work Remotely", detail: "RSS feed" },
            ],
          },
          { title: "Schedule", nodes: [{ label: "Cron + Bull queue", detail: "per source every 2 h (staggered), full run every 6 h; 3 attempts, exponential backoff" }] },
          { title: "Ingest", nodes: [{ label: "Normalizer", detail: "one schema; companies and skills found or created" }, { label: "Upsert", detail: "unique on (externalId, source)" }] },
          { title: "Store", nodes: [{ label: "MongoDB", detail: "source of truth, indexed" }, { label: "Meilisearch", detail: "synced after each source run" }] },
          { title: "Serve", nodes: [{ label: "REST API /api/v1", detail: "jobs, search, companies, ingestion, health; Redis cache" }] },
        ],
      },
    ],
    contribution: "Solo project: architecture, implementation and documentation.",
    implementation: [
      {
        title: "Providers and normalizer",
        text: "One provider per source maps its payload to a shared NormalizedJob shape (title, company, location, remote flag, salary range, skills, apply link, the source's own id). Companies and skills are resolved to their own collections.",
      },
      {
        title: "Queue and scheduling",
        text: "@nestjs/schedule enqueues jobs: each source every two hours at staggered minutes so APIs aren't hit at once, and a full run every six hours. Bull retries failed jobs three times with exponential backoff and keeps a bounded history; Bull Board shows the queue.",
      },
      {
        title: "Idempotent ingestion",
        text: "A unique compound index on (externalId, source) plus an upsert with $setOnInsert means fetching the same listings again creates nothing new. Each source runs inside Promise.allSettled, so one failing source doesn't stop the others.",
      },
      {
        title: "Search and caching",
        text: "Meilisearch is configured with searchable, filterable and sortable attributes and typo-tolerant ranking. Job endpoints are cached in Redis for 10 minutes and search results for 2; the cache is cleared after each ingestion run so fresh data shows up.",
      },
    ],
    challenges: [
      {
        challenge: "Sources fail, rate-limit or change.",
        solution: "Isolated providers, Promise.allSettled per source, queue retries with backoff and staggered schedules.",
      },
      {
        challenge: "The same listings come back on every run.",
        solution: "Upserts keyed on each source's own id, backed by a unique index.",
      },
      {
        challenge: "Cached responses go stale after new listings arrive.",
        solution: "Short cache lifetimes, and a full cache reset at the end of each ingestion run.",
      },
    ],
    results: [
      "End-to-end pipeline from five sources to a searchable API",
      "Runs locally with Docker Compose",
      "Serves as the data source for Job Copilot, the RAG project built on top of it",
    ],
    status: [
      { item: "Ingestion, queue, scheduling, REST API, Meilisearch search, Redis cache", state: "Done" },
      { item: "Deduplication across sources", state: "Not yet", note: "Duplicates are prevented per source; the same job posted on two boards is stored twice." },
      { item: "Automated tests", state: "Not yet", note: "Only the default NestJS test scaffold so far." },
      { item: "Adzuna on the staggered schedule", state: "Partial", note: "Adzuna is fetched only in the 6-hourly full run." },
      { item: "Public deployment", state: "Not yet" },
    ],
  },

  {
    slug: "trilingual-ecommerce-boutique",
    title: "Trilingual e-commerce boutique",
    kind: "Freelance",
    context: "Freelance · Artisan wellness brand · Live in production",
    summary:
      "An online shop in French, English and Arabic for a brand selling handmade bracelets, scents and workshops, with a two-factor admin and prices recomputed in the database.",
    description:
      "Case study: a trilingual (French, English, Arabic) e-commerce site on React, Supabase and Cloudflare Workers, with MFA admin, row-level security and consent-gated analytics.",
    highlight: { value: "3 languages", label: "French · English · Arabic (right to left)" },
    cover: {
      type: "image",
      src: "/work/boutique/home-en.webp",
      alt: "Home page of the boutique in English, with the brand name blurred",
      width: 1440,
      height: 900,
    },
    stack: ["React 19", "TanStack Start", "TypeScript", "Tailwind CSS", "Supabase", "PostgreSQL", "Cloudflare Workers", "Vitest"],
    note: "The client's name is withheld and blurred in the screenshots.",
    overview:
      "An online shop and experience site for an artisan brand that sells handmade stone bracelets, scents, gift boxes and workshops. It is a server-rendered React application running on Cloudflare Workers, with Supabase for the database, sign-in and file storage. I built it and I maintain it.",
    problem: [
      "The brand wanted to sell online in Tunisia and abroad, in French, English and Arabic, with cash on delivery, and to manage its own catalog and pages.",
      "It also wanted to measure its ads, without letting prices be tampered with at checkout and without exposing customer data if an admin password leaked.",
    ],
    objectives: [
      "A storefront in three languages, including right-to-left Arabic",
      "A checkout whose prices can't be manipulated from the browser",
      "An admin area that a stolen password alone can't open",
      "Analytics and ad tracking only with visitor consent",
    ],
    diagrams: [
      {
        title: "Architecture",
        caption: "The browser reads public data directly under row-level security; anything sensitive goes through server functions.",
        stages: [
          { title: "Browser", nodes: [{ label: "React 19 · TanStack Router & Query", detail: "i18n fr / en / ar, cart kept in the browser" }] },
          { title: "Edge", nodes: [{ label: "Cloudflare Worker", detail: "server rendering; CSRF-protected server functions; admin key server-only" }] },
          {
            title: "Data",
            nodes: [
              { label: "Postgres (Supabase)", detail: "22 tables, row-level security, order functions" },
              { label: "Auth + Storage", detail: "password + TOTP for admins; product images" },
            ],
          },
          { title: "Services", nodes: [{ label: "Resend", detail: "order emails" }, { label: "GA4 · Meta Conversions API", detail: "consent-gated" }] },
        ],
      },
    ],
    contribution:
      "I'm the only developer: architecture, frontend, database and security, integrations, deployment on Cloudflare, and ongoing maintenance.",
    implementation: [
      {
        title: "Tamper-proof checkout",
        text: "Orders are validated on the server, then a Postgres function re-reads each product and applies its size price, promotion and material extras; delivery fees are bounded. Prices sent by the browser are never trusted. Orders composed through the stone quiz also check and decrement stock.",
      },
      {
        title: "Admin protected by two-factor sign-in",
        text: "Admins sign in with a password and a TOTP code. Every one of the database's admin access policies requires both the admin role and a two-factor session, and admin server functions verify the token, the session level and the role, failing closed.",
      },
      {
        title: "Three languages, right to left",
        text: "French, English and Arabic dictionaries, a dedicated Arabic typeface, and the page direction switching to right-to-left for Arabic.",
      },
      {
        title: "Privacy-first analytics",
        text: "An in-house consent manager. Google Analytics 4 loads only after consent, records path-only page views and the e-commerce funnel (product view, add to cart, checkout, purchase from the server-confirmed amount).",
      },
      {
        title: "Server-side Meta Conversions API",
        text: "Purchases are reported to Meta from the server, only with marketing consent and after a Meta ad click from the last 7 days; no Meta Pixel in the browser. The access token is encrypted (AES-256-GCM), write-only, and managed by the owner from the admin.",
      },
      {
        title: "Guided shopping and tests",
        text: "A three-question bracelet finder and a personal stone quiz whose calculation runs only on the server and produces expiring priced quotes. The project has a Vitest suite of 67 test files.",
      },
    ],
    challenges: [
      {
        challenge: "A checkout open to anyone invites edited prices.",
        solution: "The database computes every price from its own catalog; the browser only says what was chosen.",
      },
      {
        challenge: "A leaked admin password would expose orders and customers.",
        solution: "Two-factor sessions are required by the database's access rules themselves, not just by the admin screen.",
      },
      {
        challenge: "Ad tracking versus visitor privacy.",
        solution: "Consent first, server-side reporting, and no name, contact details or IP address sent to Meta.",
      },
    ],
    results: [
      "Live in production in three languages",
      "The owner manages products, orders, pages and quizzes from the admin area",
      "220 existing products migrated into automatic product families with zero mismatches",
    ],
    screenshots: [
      { src: "/work/boutique/home-en.webp", alt: "Home page in English, brand name blurred", caption: "Home page, English", width: 1440, height: 900 },
      { src: "/work/boutique/needs-ar.webp", alt: "Shop-by-need page in Arabic with a right-to-left layout", caption: "Shop by need, Arabic (right to left)", width: 1440, height: 900 },
      { src: "/work/boutique/home-mobile.webp", alt: "Home page on a phone", caption: "Home page on a phone", width: 780, height: 1688, mobile: true },
      { src: "/work/boutique/finder-mobile.webp", alt: "Three-question bracelet finder on a phone", caption: "Bracelet finder on a phone", width: 780, height: 1688, mobile: true },
    ],
    status: [
      { item: "Trilingual storefront, checkout, admin with two-factor sign-in", state: "Done" },
      { item: "Consent manager and Google Analytics 4", state: "Done" },
      { item: "Meta Conversions API", state: "Partial", note: "Built and tested; the owner switches it on from the admin." },
      { item: "Online card payment", state: "Not yet", note: "Orders are paid on delivery." },
    ],
  },
];

export const featuredSlugs = ["backend-performance-migration", "rag-portfolio-assistant", "job-platform-api"];
export const featured = featuredSlugs.map((s) => caseStudies.find((c) => c.slug === s)!);
export const freelanceShowcase = caseStudies.find((c) => c.slug === "trilingual-ecommerce-boutique")!;
