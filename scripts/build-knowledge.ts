// Builds the chatbot's knowledge base: the site's own data plus the README of every
// project that links to a GitHub repository, split into small, self-contained chunks.
//
//   bun run knowledge
//
// Writes src/knowledge/chunks.json (committed, so builds don't depend on the network).
// After changing it, deploy and call POST /api/reindex to refresh the vector index.

import { writeFileSync, mkdirSync } from "node:fs";
import {
  profile,
  services,
  included,
  projects,
  experience,
  skills,
  education,
  languages,
} from "../src/data/profile";
import type { Chunk } from "../src/knowledge/types";

const SITE = "https://seif-portfolio.seifbenkarim10.workers.dev";
const MAX_CHARS = 1800;
const chunks: Chunk[] = [];

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

function add(id: string, title: string, url: string, text: string) {
  chunks.push({ id, title, url, text: text.trim() });
}

// --- Site content -------------------------------------------------------------

add(
  "profile",
  `About ${profile.name}`,
  `${SITE}/#top`,
  `${profile.name} is a ${profile.role}, based in ${profile.location}. ${profile.availability}.
${profile.headline}
${profile.intro}
Contact: email ${profile.email}; LinkedIn ${profile.linkedin}${profile.github ? `; GitHub ${profile.github}` : ""}.`,
);

add(
  "services",
  "Freelance services",
  `${SITE}/#services`,
  `Freelance services offered by ${profile.name}, for small businesses:
${services.map((s) => `- ${s.title}: ${s.text}`).join("\n")}
Included in every website:
${included.map((i) => `- ${i}`).join("\n")}`,
);

for (const p of projects) {
  add(
    `project-${slug(p.title)}`,
    `Project: ${p.title}`,
    p.link ?? `${SITE}/#work`,
    `Project "${p.title}" (${p.kind} project; ${p.context}).
${p.summary}
${p.points.map((pt) => `- ${pt}`).join("\n")}
Tech stack: ${p.stack.join(", ")}.${p.link ? `\nSource code: ${p.link}` : ""}`,
  );
}

for (const j of experience) {
  add(
    `experience-${slug(j.company)}-${slug(j.role)}`,
    `Experience: ${j.role} at ${j.company}`,
    `${SITE}/#career`,
    `${j.role} at ${j.company}, ${j.place}, ${j.period}.
${j.points.map((pt) => `- ${pt}`).join("\n")}`,
  );
}

add(
  "skills",
  "Skills",
  `${SITE}/#skills`,
  `Technical skills of ${profile.name}:
${skills.map((g) => `- ${g.group}: ${g.items.join(", ")}`).join("\n")}`,
);

add(
  "education-languages",
  "Education and languages",
  `${SITE}/#career`,
  `Education:
${education.map((e) => `- ${e.title}, ${e.school} (${e.period})`).join("\n")}
Spoken languages:
${languages.map((l) => `- ${l.name}: ${l.level}`).join("\n")}`,
);

// --- GitHub READMEs -----------------------------------------------------------

/** Drop code blocks that are mostly box-drawing diagrams, images and badges. */
function cleanMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, (block) =>
      /[┌┐└┘│─▼▲]/.test(block) ? "" : block.length > 900 ? "" : block,
    )
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Split on second-level headings, then pack paragraphs up to MAX_CHARS. */
function splitReadme(md: string): { heading: string; body: string }[] {
  const sections = md.split(/^## +/m);
  const out: { heading: string; body: string }[] = [];
  sections.forEach((section, i) => {
    const [first, ...rest] = section.split("\n");
    const heading = i === 0 ? "Overview" : first.replace(/[#*`]/g, "").trim();
    const body = (i === 0 ? section.replace(/^# .*$/m, "") : rest.join("\n")).trim();
    if (body.length < 80) return;
    let current = "";
    for (const para of body.split(/\n\n+/)) {
      if (current && current.length + para.length > MAX_CHARS) {
        out.push({ heading, body: current });
        current = "";
      }
      current += (current ? "\n\n" : "") + para.slice(0, MAX_CHARS);
    }
    if (current) out.push({ heading, body: current });
  });
  return out;
}

const repos = projects.filter((p) => p.link?.startsWith("https://github.com/"));
for (const p of repos) {
  const [, owner, repo] = new URL(p.link!).pathname.split("/");
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, {
    headers: { Accept: "application/vnd.github.raw", "User-Agent": "portfolio-knowledge-builder" },
  });
  if (!res.ok) throw new Error(`README of ${owner}/${repo}: HTTP ${res.status}`);
  const parts = splitReadme(cleanMarkdown(await res.text()));
  parts.forEach((part, i) =>
    add(
      `readme-${slug(repo)}-${i}`,
      `${p.title} README: ${part.heading}`,
      p.link!,
      `From the README of ${p.title} (${profile.name}'s personal open-source project, ${p.link}), section "${part.heading}":\n${part.body}`,
    ),
  );
  console.log(`${repo}: ${parts.length} chunks`);
}

// Vectorize ids are limited to 64 bytes; keep them short and unique.
const seen = new Set<string>();
for (const c of chunks) {
  c.id = c.id.slice(0, 64);
  if (seen.has(c.id)) throw new Error(`Duplicate chunk id ${c.id}`);
  seen.add(c.id);
}

mkdirSync("src/knowledge", { recursive: true });
writeFileSync("src/knowledge/chunks.json", JSON.stringify(chunks, null, 2) + "\n");
console.log(`Wrote ${chunks.length} chunks to src/knowledge/chunks.json`);
