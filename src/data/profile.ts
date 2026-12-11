// Everything a visitor reads lives in this folder. Edit the text here, not in the components.

export const profile = {
  name: "Seif Ben Karim",
  role: "Software Engineer: Backend, AI & Full-Stack",
  location: "Tunis, Tunisia",
  // Public contact details only. Phone number and date of birth stay off the site on purpose.
  email: "seifbenkarim10@gmail.com",
  linkedin: "https://www.linkedin.com/in/seif-ben-karim-b169a6215",
  github: "https://github.com/seifbenkarim10", // hidden while empty
  availability: "Open to freelance projects",
  headline: "I build backend systems, AI features and websites that hold up in production.",
  intro:
    "Software engineer at a telecom software company in Tunis, working on NestJS microservices, MongoDB performance and RAG-based AI. On the side, I design and ship websites and online shops for small businesses, from first sketch to live deployment.",
};

// Free contact form: create a key at https://web3forms.com (free tier) and set it here.
// The key is public by design. While empty, the contact section shows an email link only.
export const WEB3FORMS_ACCESS_KEY = "";

export const services = [
  {
    title: "Online shops",
    text: "Stores with a product catalog, cart, cash-on-delivery checkout, stock tracking and order emails. Prices and stock are checked on the server, so the checkout can't be tampered with.",
  },
  {
    title: "Showcase & service websites",
    text: "A catalog to browse or a list of services, with an enquiry or quote-request form that lands straight in your inbox.",
  },
  {
    title: "Backend & AI integrations",
    text: "REST APIs, microservices, automation and AI assistants (RAG chatbots, natural-language search) for products that already exist.",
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

export type Project = {
  title: string;
  context: string;
  kind: "Freelance" | "Professional" | "Academic" | "Personal";
  summary: string;
  points: string[];
  stack: string[];
  link?: string;
};

export const projects: Project[] = [
  {
    title: "Trilingual e-commerce boutique",
    context: "Artisan wellness brand, Tunisia · Live in production",
    kind: "Freelance",
    summary:
      "Online store for a brand selling handmade stone bracelets, scents, home creations and workshops.",
    points: [
      "French, English and Arabic storefront with full right-to-left support",
      "Cash-on-delivery checkout: prices, delivery fees and stock computed in the database",
      "Guided quizzes that recommend products to each visitor",
      "Admin back office secured by TOTP two-factor authentication and row-level security",
      "Transactional order emails, consent-gated analytics, Cloudflare edge hosting",
    ],
    stack: ["React 19", "TanStack Start", "TypeScript", "Tailwind", "Supabase", "Cloudflare Workers"],
  },
  {
    title: "Small-business website starter",
    context: "Reusable product for my freelance clients",
    kind: "Freelance",
    summary:
      "One codebase that becomes an online shop, a showcase catalog or a services site, configured per client.",
    points: [
      "Three site types from a single configuration file: shop, showcase, services",
      "Per-client content, theme and section variants without touching the code",
      "Automated tests, type checks and database tests run in CI on every pull request",
      "Bot protection (Turnstile + per-IP rate limiting) on every public form",
    ],
    stack: ["TypeScript", "PostgreSQL", "pgTAP", "Vitest", "GitHub Actions", "Cloudflare"],
  },
  {
    title: "End-to-end testing proof of concept",
    context: "Unified-modules SaaS platform · Roam Smart",
    kind: "Professional",
    summary:
      "Proof of concept introducing Playwright to test the company's SaaS platform end to end.",
    points: [
      "Automated key user journeys across the platform's modules in a real browser",
      "Evaluated Playwright as the team's end-to-end testing framework",
    ],
    stack: ["Playwright", "TypeScript"],
  },
  {
    title: "AI chatbot & natural-language query service",
    context: "Roam Smart",
    kind: "Professional",
    summary:
      "Microservice that answers questions with RAG and turns plain-English requests into database queries.",
    points: [
      "Retrieval-augmented generation with LangChain, the OpenAI API and the Qdrant vector database",
      "Generates MongoDB aggregation pipelines from user prompts with GPT-4o",
      "Event-driven integration with the rest of the platform through Kafka",
    ],
    stack: ["NestJS", "LangChain", "OpenAI GPT-4o", "Qdrant", "MongoDB", "Kafka", "Python"],
  },
  {
    title: "Legacy migration proof of concept",
    context: "Roam Smart",
    kind: "Professional",
    summary:
      "Proof of concept moving a legacy Spring Boot module to NestJS microservices, cutting response time from 15–20 s to 3.5 s.",
    points: [
      "Rewrote a complex Spring Boot module as NestJS microservices with REST APIs",
      "Optimized MongoDB aggregation pipelines: response time down from 15–20 s to 3.5 s",
    ],
    stack: ["Node.js", "NestJS", "Spring Boot", "MongoDB"],
  },
  {
    title: "Jira-style project management app",
    context: "Private internal platform · Roam Smart",
    kind: "Professional",
    summary:
      "In-house project and issue tracker, similar to Jira, used by the company's teams.",
    points: [
      "Developed features across the Next.js frontend and NestJS backend, with MongoDB",
      "Maintained the app in production: bug fixes, improvements and support",
    ],
    stack: ["Next.js", "NestJS", "TypeScript", "MongoDB"],
  },
  {
    title: "IR.21 roaming data automation",
    context: "Roam Smart",
    kind: "Professional",
    summary:
      "Automatic conversion of operators' IR.21 roaming data into the XML format the automation pipeline expects.",
    points: [
      "Extracts operator data from IR.21 documents",
      "Generates the correct XML so downstream automation runs without manual input",
    ],
    stack: ["TypeScript", "MongoDB", "XML", "IR.21"],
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
  {
    title: "Smart contract service",
    context: "Roam Smart",
    kind: "Professional",
    summary: "Contract management platform with milestone-based workflows and digital signing.",
    points: ["Node.js and React application with milestone workflows and DocuSign e-signatures"],
    stack: ["Node.js", "React", "MongoDB", "REST APIs", "DocuSign"],
  },
  {
    title: "Job Platform API",
    context: "Personal microservice · Open source",
    kind: "Personal",
    summary:
      "Job aggregation platform that ingests real listings from several sources and serves them through a fast search API.",
    points: [
      "Pulls jobs from Remotive, Arbeitnow, RemoteOK and We Work Remotely, then normalizes and deduplicates them",
      "Background ingestion through a Bull queue on Redis, with retries and a scheduler",
      "Typo-tolerant full-text search and advanced filters with Meilisearch, plus Redis response caching",
    ],
    stack: ["NestJS", "TypeScript", "MongoDB", "Redis", "Bull", "Meilisearch"],
    link: "https://github.com/seifbenkarim10/Job-Platform-API",
  },
  {
    title: "Job Copilot",
    context: "Personal microservice · Open source",
    kind: "Personal",
    summary:
      "AI layer on top of the job platform: answers natural-language questions about real job listings with RAG.",
    points: [
      "Embeds job listings into Qdrant in batches and retrieves the most relevant ones for each question",
      "Runs a local LLM (Llama 3.2 on Ollama), so no data leaves the machine; swappable for OpenAI or Anthropic",
      "Standalone service with read-only access to the platform's database, so it runs even when the API is down",
    ],
    stack: ["NestJS", "LangChain.js", "Ollama", "Qdrant", "MongoDB"],
    link: "https://github.com/seifbenkarim10/Job-Copilot",
  },
  {
    title: "Auth Service",
    context: "Personal microservice · Open source",
    kind: "Personal",
    summary:
      "Reusable, standalone JWT authentication service that any project can plug into.",
    points: [
      "Registration, login, logout, profile management and refresh-token rotation",
      "Short-lived access tokens; refresh tokens and passwords stored as bcrypt hashes, so logout really revokes access",
      "Other services verify users through a single /auth/validate endpoint: no shared code or database",
    ],
    stack: ["NestJS", "TypeScript", "MongoDB", "Passport.js", "JWT", "bcrypt"],
    link: "https://github.com/seifbenkarim10/auth-service",
  },
];

export const experience = [
  {
    role: "Software Engineer",
    company: "Roam Smart (Roaming Solutions)",
    period: "Sep 2024 – Present",
    place: "Tunis",
    points: [
      "Designed and built an AI chatbot microservice with a RAG architecture (OpenAI API, LangChain, Qdrant)",
      "Developed backend microservices and REST APIs in NestJS and TypeScript, plus Python scripts for data processing",
      "Led a proof of concept migrating a legacy Spring Boot module to NestJS microservices, cutting response time from 15–20 s to 3.5 s",
      "Optimized MongoDB aggregation pipelines to improve query performance and response times",
      "Developed and maintained the company's private Jira-style project management app (Next.js, NestJS, MongoDB)",
      "Automated the conversion of IR.21 operator data into the XML required by the automation pipeline",
      "Built a Playwright proof of concept for end-to-end testing of the company's SaaS platform",
      "Worked in an Agile team: code reviews, sprint planning and technical discussions",
    ],
  },
  {
    role: "Freelance Web Developer",
    company: "Self-employed",
    period: "Ongoing",
    place: "Remote",
    points: [
      "Build and run production websites and online shops for small businesses",
      "Handle the whole project: design, development, security, hosting and maintenance",
    ],
  },
  {
    role: "Software Engineering Intern (final-year project)",
    company: "VERMEG",
    period: "Jan 2024 – Jul 2024",
    place: "Tunis",
    points: [
      "Built an application monitoring agent with Spring Boot, Kafka and Zabbix, with an Angular dashboard",
    ],
  },
];

export const skills = [
  { group: "Backend", items: ["Node.js", "NestJS", "TypeScript", "Python", "Java / Spring Boot", "REST APIs", "Microservices", "Kafka", "Bull queues"] },
  { group: "AI / LLM", items: ["OpenAI API", "LangChain", "RAG", "Prompt engineering", "Qdrant", "Ollama"] },
  { group: "Databases", items: ["MongoDB (advanced aggregations)", "PostgreSQL", "MySQL", "Oracle", "SQL", "Redis", "Meilisearch"] },
  { group: "Frontend", items: ["React", "Next.js", "Angular", "TanStack Start", "Tailwind CSS"] },
  { group: "Testing", items: ["Playwright", "Cypress", "Selenium", "Vitest"] },
  { group: "Tools & cloud", items: ["Docker", "Git / GitHub", "Jenkins", "Cloudflare", "Supabase", "Jira", "Agile / Scrum"] },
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
