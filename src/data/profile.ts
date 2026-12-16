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
  availability: "Open to new roles and freelance projects",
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
    value: "AI in production",
    label: "Assistant on a telecom platform",
    text: "Part of the team behind an assistant that answers questions about platform data and performs actions through approved APIs, within each user's permissions.",
    href: "/work/roam-smart-rag-chatbot/",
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
    href: "/work/artisan-ecommerce-platform/",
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
  /** Optional screenshot under public/work/projects/ (real captures only). */
  image?: { src: string; alt: string; width: number; height: number };
};

/** How many projects show before the "Show more" button. */
export const PROJECTS_VISIBLE = 4;

/** Smaller projects, listed compactly under the case studies (first ones shown first). */
export const projects: Project[] = [
  {
    title: "E-commerce platform for an artisan brand",
    context: "Freelance client · Live in production",
    kind: "Freelance",
    summary:
      "Online shop in French, English and Arabic for a brand selling handmade bracelets, scents and workshops. I built it and I maintain it.",
    points: [
      "Checkout prices recomputed in the database, so they can't be tampered with from the browser",
      "Admin area protected by password and two-factor codes, enforced down to the database rules",
      "Analytics and server-side ad tracking only with visitor consent",
    ],
    stack: ["React 19", "TanStack Start", "Supabase", "PostgreSQL", "Cloudflare Workers"],
    link: "/work/artisan-ecommerce-platform/",
    image: { src: "/work/boutique/shop-en.webp", alt: "Shop page of the artisan brand site; logo, photos and product names blurred", width: 1920, height: 1200 },
  },
  {
    title: "Online shop for a floral design studio",
    context: "Freelance client · Delivered for review",
    kind: "Freelance",
    summary:
      "New trilingual site for a studio making handmade paper flowers and floral lighting, built on my small-business starter.",
    points: [
      "Shop, cash-on-delivery checkout and secure admin, in French, English and Arabic",
      "12 products migrated from the old site with photos, sizes and colours",
      "UX audit on desktop and phones, then fixes: the home page got 16 % shorter on phones",
    ],
    stack: ["React 19", "TanStack Start", "Supabase", "Tailwind CSS", "Cloudflare Workers"],
    link: "/work/floral-design-shop/",
    image: { src: "/work/floral/shop-en.webp", alt: "Shop page of the floral studio site, logo, photos and product names blurred", width: 1920, height: 1200 },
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
    title: "Jira-style project management app",
    context: "Internal platform · Roam Smart",
    kind: "Professional",
    summary: "In-house project and issue tracker, similar to Jira, used by the company's teams.",
    points: [
      "Developed features across the Next.js frontend and NestJS backend, with MongoDB",
      "Maintained the app in production: bug fixes, improvements and support",
    ],
    stack: ["Next.js", "NestJS", "TypeScript", "MongoDB"],
  },
  {
    title: "Contract management service",
    context: "Roam Smart",
    kind: "Professional",
    summary: "Contract management platform with milestone-based workflows and digital signing.",
    points: ["Node.js and React application with milestone workflows and DocuSign e-signatures"],
    stack: ["Node.js", "React", "MongoDB", "REST APIs", "DocuSign"],
  },
  {
    title: "Telecom document automation",
    context: "Roam Smart",
    kind: "Professional",
    summary:
      "Automatic conversion of the standard documents telecom operators exchange into the XML format the automation pipeline expects.",
    points: [
      "Extracts operator data from several industry-standard document types",
      "Generates the correct XML so downstream automation runs without manual input",
    ],
    stack: ["TypeScript", "MongoDB", "XML", "Document parsing"],
  },
  {
    title: "End-to-end testing proof of concept",
    context: "SaaS platform · Roam Smart",
    kind: "Professional",
    summary: "Proof of concept introducing Playwright to test the company's SaaS platform end to end.",
    points: [
      "Automated key user journeys across the platform's modules in a real browser",
      "Evaluated Playwright as the team's end-to-end testing framework",
    ],
    stack: ["Playwright", "TypeScript"],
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
      "Contributed, as part of a team, to an AI assistant now in production that answers questions about platform data and performs actions through approved REST APIs, within each user's permissions (NestJS, LangChain, LLM APIs, MongoDB, Redis)",
      "Developed backend microservices and REST APIs in NestJS and TypeScript, plus Python scripts for data processing",
      "Developed and maintained the company's internal Jira-style project management app in production (Next.js, NestJS, MongoDB)",
      "Automated the conversion of standard telecom operator documents into the XML required by the automation pipeline",
      "Built a contract management service with milestone workflows and DocuSign e-signatures (Node.js, React)",
      "Built a Playwright proof of concept for end-to-end testing of the company's SaaS platform",
    ],
    stack: ["NestJS", "TypeScript", "MongoDB", "LangChain", "LLM APIs", "Redis", "Kafka", "Next.js"],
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
  { group: "Testing", items: ["Vitest", "Playwright", "Cypress"] },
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
