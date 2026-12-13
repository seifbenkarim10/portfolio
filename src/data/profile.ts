// Everything a visitor reads lives in this folder. Edit the text here, not in the components.
// Case studies (the /work/... pages) are in case-studies.ts.
// After editing, run `bun run knowledge` (the AI assistant's knowledge) and `bun run assets` (CV PDF + social card).

export const profile = {
  name: "Seif Ben Karim",
  role: "Backend Engineer · Node.js, NestJS, MongoDB & AI/LLM",
  location: "Tunis, Tunisia",
  // Public contact details only. Phone number and date of birth stay off the site on purpose.
  email: "seifbenkarim10@gmail.com",
  linkedin: "https://www.linkedin.com/in/seif-ben-karim-b169a6215",
  github: "https://github.com/seifbenkarim10", // hidden while empty
  availability: "Open to remote backend roles and freelance projects",
  headline: "Backend Engineer building scalable systems and AI-powered applications.",
  stackLine: ["Node.js", "NestJS", "MongoDB", "AI / RAG"],
  intro:
    "I build scalable backend systems, optimize data-intensive applications, and integrate AI capabilities into modern software. Today I work on NestJS microservices, MongoDB performance and RAG at Roam Smart, a telecom software company in Tunis. I also build full-stack products with React when a project needs one.",
};

// Free contact form: create a key at https://web3forms.com (free tier) and set it here.
// The key is public by design. While empty, the contact section shows email and links only.
export const WEB3FORMS_ACCESS_KEY = "";

/** Headline results on the home page. Every figure must be backed by a case study. */
export const impact = [
  {
    value: "20 s → 3.5 s",
    label: "Backend response time",
    text: "Up to 20 s before, about 3.5 s after: a Spring Boot data module rewritten as a NestJS service on MongoDB aggregation pipelines, now in production.",
    href: "/work/backend-performance-migration/",
  },
  {
    value: "Live RAG",
    label: "AI assistant on this site",
    text: "Multilingual retrieval over my projects, streamed answers, rate limits and an answer cache. You can try it.",
    href: "/work/rag-portfolio-assistant/",
  },
  {
    value: "5 sources",
    label: "Job ingestion pipeline",
    text: "Listings pulled on a Redis-backed queue with retries, stored in MongoDB and searchable in Meilisearch.",
    href: "/work/job-platform-api/",
  },
  {
    value: "3 languages",
    label: "E-commerce in production",
    text: "A French, English and Arabic shop with a two-factor admin and prices recomputed in the database.",
    href: "/work/trilingual-ecommerce-boutique/",
  },
];

// --- Freelance -------------------------------------------------------------------

/** Written for business owners: plain words, no jargon. */
export const services = [
  {
    title: "Business websites",
    text: "A fast, mobile-friendly site that explains what you do and turns visitors into enquiries, with a contact or quote form that lands in your inbox.",
  },
  {
    title: "Online shops",
    text: "Product catalog, cart, cash-on-delivery checkout, order emails and an admin area for products and orders. Prices are recalculated on the server, so they can't be tampered with.",
  },
  {
    title: "Custom backends & APIs",
    text: "The server side of your product: APIs, databases, background jobs and connections to the tools you already use, built to stay fast as your data grows.",
  },
  {
    title: "AI assistants & chatbots",
    text: "A chatbot that answers from your own documents or product data, shows where each answer comes from and keeps usage costs under control, like the assistant on this site.",
  },
  {
    title: "Website care & maintenance",
    text: "Ongoing updates, fixes and small changes after launch, so your site keeps working, stays secure and someone answers when you need help.",
  },
  {
    title: "Analytics & ad tracking",
    text: "Google Analytics and Meta (Facebook / Instagram) conversion tracking set up correctly and only with visitor consent, so you can see which ads bring sales.",
  },
];

export const included = [
  "French, English and Arabic, with right-to-left layout",
  "Mobile-first, fast pages",
  "Admin back office with two-factor sign-in",
  "Forms protected against bots and spam",
  "Analytics only with visitor consent",
  "Hosting on Cloudflare's global network",
];

export const workSteps = [
  { title: "Tell me what you need", text: "A short message or call about your business, your goals and your deadline." },
  { title: "Proposal", text: "A written proposal with the scope, the timeline and the price, before any work starts." },
  { title: "Build", text: "Regular previews you can click through, so there are no surprises at the end." },
  { title: "Launch & care", text: "I put the site live, show you how to manage it, and stay available for maintenance." },
];

// --- Projects --------------------------------------------------------------------

export type Project = {
  title: string;
  context: string;
  kind: "Freelance" | "Professional" | "Academic" | "Personal";
  summary: string;
  points: string[];
  stack: string[];
  link?: string;
};

/** Smaller projects, listed compactly under the case studies. */
export const projects: Project[] = [
  {
    title: "Job Copilot",
    context: "Personal microservice · Open source",
    kind: "Personal",
    summary:
      "RAG layer on top of the Job Platform API: answers natural-language questions about real job listings.",
    points: [
      "Embeds job listings into Qdrant in batches with a local embedding model (nomic-embed-text on Ollama)",
      "Retrieves the closest listings and answers with Llama 3.2, grounded in the retrieved jobs only",
      "Standalone service with read-only access to the platform's database, so it runs even when the API is down",
    ],
    stack: ["NestJS", "LangChain.js", "Ollama", "Qdrant", "MongoDB"],
    link: "https://github.com/seifbenkarim10/Job-Copilot",
  },
  {
    title: "Auth Service",
    context: "Personal microservice · Open source",
    kind: "Personal",
    summary: "Reusable, standalone JWT authentication service that any project can plug into.",
    points: [
      "Registration, login, logout, profile management and refresh-token rotation",
      "Short-lived access tokens; refresh tokens and passwords stored as bcrypt hashes, so logout really revokes access",
      "Other services verify users through a single /auth/validate endpoint: no shared code or database",
    ],
    stack: ["NestJS", "TypeScript", "MongoDB", "Passport.js", "JWT"],
    link: "https://github.com/seifbenkarim10/auth-service",
  },
  {
    title: "Small-business website starter",
    context: "Reusable base for my freelance projects · Tested locally",
    kind: "Freelance",
    summary:
      "One codebase that becomes an online shop, a showcase catalog or a services site, configured per client.",
    points: [
      "Three site types from a single configuration value: shop, showcase, services",
      "Unit, type and database tests (pgTAP) run in CI on every pull request",
      "Bot protection (Turnstile + per-IP rate limiting) on every public form",
    ],
    stack: ["TypeScript", "TanStack Start", "PostgreSQL", "pgTAP", "Vitest", "GitHub Actions"],
  },
  {
    title: "Application monitoring agent",
    context: "VERMEG · Final-year engineering project",
    kind: "Academic",
    summary: "Service that watches application logs, CPU and memory, and raises alerts in real time.",
    points: [
      "Spring Boot monitoring service with real-time alerting through Zabbix and Kafka",
      "Angular dashboard for live system visualization; services containerized with Docker",
    ],
    stack: ["Spring Boot", "Kafka", "Zabbix", "Angular", "Docker"],
  },
];

// --- Career ----------------------------------------------------------------------

export const experience = [
  {
    role: "Software Engineer",
    company: "Roam Smart (Roaming Solutions)",
    period: "Sep 2024 – Present",
    place: "Tunis",
    points: [
      "Rewrote a slow Spring Boot data collection and transformation module as a NestJS microservice built on MongoDB aggregation pipelines: response time down from up to 20 s to about 3.5 s in benchmarks, and faster still in production, where it replaced the old service",
      "Designed and built an AI chatbot microservice with a RAG architecture (LangChain, OpenAI API, Qdrant), including generation of MongoDB aggregation queries from plain-English requests",
      "Developed backend microservices and REST APIs in NestJS and TypeScript, plus Python scripts for data processing",
      "Developed and maintained the company's internal Jira-style project management app in production (Next.js, NestJS, MongoDB)",
      "Automated the conversion of operators' IR.21 roaming data into the XML required by the automation pipeline",
      "Built a contract management service with milestone workflows and DocuSign e-signatures (Node.js, React)",
      "Built a Playwright proof of concept for end-to-end testing of the company's SaaS platform",
    ],
    stack: ["NestJS", "TypeScript", "MongoDB", "LangChain", "OpenAI API", "Qdrant", "Kafka", "Next.js"],
  },
  {
    role: "Freelance Full-Stack Developer",
    company: "Self-employed",
    period: "2026 – Present",
    place: "Remote",
    points: [
      "Built and run a trilingual e-commerce site in production for an artisan wellness brand: two-factor admin, row-level security, server-side pricing, consent-gated analytics",
      "Built a reusable starter that turns into a shop, showcase or services site per client",
    ],
    stack: ["React", "TypeScript", "Supabase", "PostgreSQL", "Cloudflare Workers"],
  },
  {
    role: "Software Engineering Intern (final-year project)",
    company: "VERMEG",
    period: "Jan 2024 – Jul 2024",
    place: "Tunis",
    points: [
      "Built an application monitoring agent with Spring Boot, Kafka and Zabbix, with an Angular dashboard",
    ],
    stack: ["Spring Boot", "Kafka", "Angular", "Docker"],
  },
];

/** Only what a project or job on this site demonstrates. No skill scores. */
export const skills = [
  { group: "Backend", items: ["Node.js", "NestJS", "TypeScript", "REST APIs", "Microservices", "Bull queues", "Java / Spring Boot", "Python (scripts)"] },
  { group: "Databases & search", items: ["MongoDB", "Aggregation pipelines", "PostgreSQL", "Row-level security", "Redis", "Meilisearch"] },
  { group: "AI engineering", items: ["RAG", "LangChain", "OpenAI API", "Embeddings & vector search", "Qdrant", "Ollama", "Cloudflare Vectorize"] },
  { group: "Frontend", items: ["React", "Next.js", "Angular", "TanStack Start", "Tailwind CSS"] },
  { group: "Infrastructure", items: ["Docker", "Kafka", "Cloudflare Workers", "Supabase", "GitHub Actions"] },
  { group: "Testing", items: ["Vitest", "Bun test", "Playwright", "pgTAP"] },
];

export const education = [
  { title: "Engineering Degree, Software Engineering", school: "ESPRIT", period: "2019 – 2024" },
  { title: "Baccalauréat", school: "Lycée Carthage Byrsa", period: "2019" },
];

export const languages = [
  { name: "Arabic", level: "Native" },
  { name: "French", level: "Fluent" },
  { name: "English", level: "Proficient" },
];
