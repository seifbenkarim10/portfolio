// Renders two files from the site's data with a locally installed Chrome or Edge (headless):
//   public/cv.pdf  ATS-friendly CV: one column, real text, standard headings, no tables or images
//   public/og.png  1200×630 social preview card (LinkedIn, Slack, X...)
//
//   bun run assets            (set CHROME_PATH if the browser isn't found)
//
// Run it after editing src/data/profile.ts or case-studies.ts, then rebuild. Both outputs are committed.

import { existsSync, mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { profile, experience, skills, education, languages } from "../src/data/profile";
import { caseStudies } from "../src/data/case-studies";

const SITE = "www.seifbenkarim.com";

function findBrowser(): string {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  const found = candidates.find((p) => p && existsSync(p));
  if (!found) throw new Error("No Chrome or Edge found. Set CHROME_PATH to the browser executable.");
  return found;
}

// ASCII punctuation in the CV: some ATS parsers mangle en dashes and middle dots.
const esc = (s: string) =>
  s
    .replace(/[–—]/g, "-")
    .replace(/ · /g, ", ")
    .replace(/→/g, "to")
    .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const bare = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

// --- CV ---------------------------------------------------------------------------

// Written for the CV (third person, results first); details are on the case-study pages.
const byslug = (slug: string) => caseStudies.find((c) => c.slug === slug)!;
const cvProjects = [
  {
    title: "RAG assistant, portfolio website (live)",
    text: "Built a retrieval-augmented generation assistant on Cloudflare Workers: multilingual embeddings (bge-m3), Vectorize search with per-source diversification, streamed answers with sources, rate limits, daily quotas and a KV answer cache; 37 automated tests.",
    stack: byslug("rag-portfolio-assistant").stack,
    link: `${SITE}/work/rag-portfolio-assistant/`,
  },
  {
    title: "Job Platform API (open source)",
    text: "NestJS service ingesting job listings from five sources through a Bull/Redis queue with retries and staggered schedules; deduplicated upserts into MongoDB; typo-tolerant Meilisearch search and Redis response caching.",
    stack: byslug("job-platform-api").stack,
    link: bare(byslug("job-platform-api").github!),
  },
  {
    title: "Job Copilot (open source)",
    text: "RAG microservice that answers natural-language questions about real job listings: LangChain.js, Qdrant vector search and a local Llama 3.2 model on Ollama, with read-only access to the platform's database.",
    stack: ["NestJS", "LangChain.js", "Qdrant", "Ollama", "MongoDB"],
    link: "github.com/seifbenkarim10/Job-Copilot",
  },
];

const cvHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${esc(profile.name)} - Backend Engineer - CV</title>
<style>
  @page { size: A4; margin: 9mm 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Calibri, Carlito, Arial, Helvetica, sans-serif; font-size: 9.6pt; line-height: 1.26; color: #111; }
  h1 { font-size: 20pt; margin: 0; letter-spacing: 0.2pt; }
  .title { font-size: 11.5pt; font-weight: bold; margin: 1pt 0 3pt; }
  .contact { margin: 0; }
  h2 { font-size: 11pt; text-transform: uppercase; letter-spacing: 0.6pt; margin: 8pt 0 3pt; padding-bottom: 1.5pt; border-bottom: 0.8pt solid #333; }
  p { margin: 0; }
  ul { margin: 2pt 0 0; padding-left: 13pt; }
  li { margin: 0 0 1.5pt; }
  .entry { margin-top: 4pt; break-inside: avoid; }
  .entry-head { font-weight: bold; }
  .meta { font-style: italic; font-weight: normal; }
  .skills p { margin-bottom: 1.5pt; }
  a { color: inherit; text-decoration: none; }
</style></head>
<body>
  <h1>${esc(profile.name)}</h1>
  <p class="title">Backend Engineer | Node.js, NestJS, MongoDB, AI/LLM</p>
  <p class="contact">${esc(profile.location)} | ${esc(profile.email)} | ${bare(profile.linkedin)} | ${bare(profile.github)} | ${SITE}</p>

  <h2>Summary</h2>
  <p>Backend engineer with over two years of professional experience building NestJS microservices, MongoDB data processing and AI features in TypeScript, and contributed to an AI assistant now in production. Cut a legacy module's response time from up to 20 s to about 3.5 s by rewriting it as a NestJS microservice built on MongoDB aggregation pipelines, now in production. Also builds full-stack products with React and Next.js, and runs a production e-commerce site for a freelance client. Open to software engineering roles (backend, full-stack or AI) and to freelance projects.</p>

  <h2>Skills</h2>
  <div class="skills">
    ${skills.map((g) => `<p><strong>${esc(g.group)}:</strong> ${g.items.map(esc).join(", ")}</p>`).join("\n    ")}
    <p><strong>Languages:</strong> ${languages.map((l) => `${esc(l.name)} (${esc(l.level)})`).join(", ")}</p>
  </div>

  <h2>Experience</h2>
  ${experience
    .map(
      (j) => `<div class="entry">
    <p class="entry-head">${esc(j.role)}, ${esc(j.company)} <span class="meta">| ${esc(j.place)} | ${esc(j.period)}</span></p>
    <ul>${j.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
  </div>`,
    )
    .join("\n  ")}

  <h2>Projects</h2>
  ${cvProjects
    .map(
      (p) => `<div class="entry">
    <p class="entry-head">${esc(p.title)}</p>
    <ul><li>${esc(p.text)}</li><li>Technologies: ${p.stack.map(esc).join(", ")}. ${esc(p.link)}</li></ul>
  </div>`,
    )
    .join("\n  ")}

  <h2>Education</h2>
  <div class="entry">
    <p class="entry-head">${esc(education[0].title)}, ${esc(education[0].school)} <span class="meta">| Tunis | ${esc(education[0].period)}</span></p>
  </div>
</body></html>`;

// --- Social card ------------------------------------------------------------------

const photoPath = resolve("public/photo.webp");
const photo = existsSync(photoPath) ? `data:image/webp;base64,${readFileSync(photoPath).toString("base64")}` : "";

const ogHtml = `<!doctype html>
<html><head><meta charset="utf-8"><style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body { font-family: "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif; color: #f5f5f4; background:
    radial-gradient(700px 420px at 92% 8%, rgba(45, 212, 191, 0.28), transparent 70%),
    radial-gradient(520px 360px at 0% 100%, rgba(19, 78, 74, 0.7), transparent 70%), #0c0a09; }
  .grid { position: absolute; inset: 0; background-image: linear-gradient(#292524 1px, transparent 1px), linear-gradient(90deg, #292524 1px, transparent 1px);
    background-size: 48px 48px; opacity: 0.5; -webkit-mask-image: radial-gradient(ellipse at 75% 30%, #000 10%, transparent 65%); }
  .wrap { position: relative; display: flex; align-items: center; gap: 64px; height: 100%; padding: 0 80px; box-sizing: border-box; }
  .copy { flex: 1; }
  .name { font-size: 30px; font-weight: 650; color: #2dd4bf; margin: 0 0 18px; }
  h1 { font-size: 58px; line-height: 1.08; letter-spacing: -1.5px; margin: 0; font-weight: 750; }
  ul { display: flex; flex-wrap: wrap; gap: 12px; list-style: none; padding: 0; margin: 34px 0 0; }
  li { font-family: Consolas, "Cascadia Code", monospace; font-size: 22px; padding: 7px 18px; border-radius: 999px; border: 1.5px solid #134e4a; background: rgba(19, 78, 74, 0.45); }
  .url { margin-top: 34px; font-size: 22px; color: #a8a29e; }
  img { width: 250px; height: 250px; border-radius: 32px; object-fit: cover; border: 6px solid #1c1917; box-shadow: 18px 16px 0 #2dd4bf; }
</style></head><body><div class="grid"></div>
  <div class="wrap">
    <div class="copy">
      <p class="name">${esc(profile.name)}</p>
      <h1>${esc(profile.headline).replace(/(\S+-\S+)/g, '<span style="white-space:nowrap">$1</span>')}</h1>
      <ul>${profile.stackLine.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      <p class="url">${SITE}</p>
    </div>
    ${photo ? `<img src="${photo}" alt="">` : ""}
  </div>
</body></html>`;

// --- Render -----------------------------------------------------------------------

// CV_HTML=path/to/cv.html also saves the CV's HTML, to check its layout in a browser.
if (process.env.CV_HTML) writeFileSync(process.env.CV_HTML, cvHtml);

const browser = findBrowser();
const dir = mkdtempSync(join(tmpdir(), "portfolio-assets-"));
const run = (args: string[]) => {
  const r = Bun.spawnSync([browser, "--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${join(dir, "profile")}`, ...args]);
  if (r.exitCode !== 0) throw new Error(`Browser failed (${r.exitCode}): ${r.stderr.toString()}`);
};

try {
  writeFileSync(join(dir, "cv.html"), cvHtml);
  writeFileSync(join(dir, "og.html"), ogHtml);
  run(["--no-pdf-header-footer", `--print-to-pdf=${resolve("public/cv.pdf")}`, pathToFileURL(join(dir, "cv.html")).href]);
  run(["--hide-scrollbars", "--window-size=1200,630", `--screenshot=${resolve("public/og.png")}`, pathToFileURL(join(dir, "og.html")).href]);
  console.log("Wrote public/cv.pdf and public/og.png");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
