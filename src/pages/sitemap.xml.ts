// /sitemap.xml, generated at build time from `site` in astro.config.mjs.
// Lists the public pages only: /stats and the 404 page are private and marked noindex.
import type { APIRoute } from "astro";
import { caseStudies } from "../data/case-studies";

const PAGES = ["/", ...caseStudies.map((c) => `/work/${c.slug}/`)];

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error("Set `site` in astro.config.mjs to build the sitemap.");
  const lastmod = new Date().toISOString().slice(0, 10); // the build date
  const urls = PAGES.map((path) => `  <url>\n    <loc>${new URL(path, site).href}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`).join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
};
