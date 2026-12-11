// POST /api/track: anonymous, cookieless visitor analytics, stored in Workers Analytics Engine.
//
// The page sends small events (see src/scripts/track.ts); this file validates them and writes one
// data point each. No cookies, no browser storage, no raw IPs: a visitor is a hash of their IP, browser
// and the date (same idea as the chat quota), so visits can't be linked across days. A page view id,
// generated in memory by the page, groups the events of one visit.
//
// Data point layout (the stats queries in worker/stats.ts depend on it):
//   index1   event name
//   blob1    event name          blob5  country (Cloudflare, 2 letters)
//   blob2    label               blob6  device: mobile | tablet | desktop
//   blob3    visitor (daily hash) blob7  source: utm_source, referring site, or "direct"
//   blob4    page view id         blob8  path
//   double1  value (seconds, scroll %, ...)

export const DATASET = "portfolio_events";

/** Events the page may send. Anything else is dropped. */
export const CLIENT_EVENTS = new Set([
  "page_view", // the page was opened
  "section_view", // label: section id, once per page view
  "click", // label: what was clicked, e.g. "hero: Start a project"
  "filter", // label: project filter chosen
  "chat_open", // label: where the chat was opened from
  "chat_suggestion", // label: the suggested question clicked
  "contact_start", // first interaction with the contact form
  "contact_submit", // label: ok | failed
  "scroll_depth", // value: 25 | 50 | 75 | 100
  "engaged", // value: seconds the page was visible, sent when the visitor leaves
]);

/** Events the Worker records itself (from /api/chat), so they can't be faked or blocked. */
export type ServerEvent = "chat_question" | "chat_limit" | "chat_error";

const BOTS = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|curl|wget|python|httpclient|monitor/i;

const MAX_LABEL = 80;

/** Trims, collapses whitespace, removes control characters and bounds the length. */
export function cleanLabel(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_LABEL);
}

export function deviceOf(userAgent: string): "mobile" | "tablet" | "desktop" {
  if (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(userAgent)) return "tablet";
  if (/Mobi|iPhone|iPod|Android/i.test(userAgent)) return "mobile";
  return "desktop";
}

/** Where the visit came from: an explicit utm_source, else the referring site, else "direct". */
export function sourceOf(utm: unknown, referrer: unknown, ownHost: string): string {
  const tag = cleanLabel(utm).toLowerCase();
  if (tag) return tag.slice(0, 40);
  if (typeof referrer !== "string" || !referrer) return "direct";
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    if (!host || host === ownHost.replace(/^www\./, "")) return "direct";
    // Group the many Google / LinkedIn subdomains and country domains under one name.
    if (/(^|\.)google\./.test(host)) return "google";
    if (/(^|\.)linkedin\.com$|^lnkd\.in$/.test(host)) return "linkedin";
    if (/(^|\.)github\.com$/.test(host)) return "github";
    if (/(^|\.)(facebook\.com|fb\.me)$|^l\.facebook\.com$/.test(host)) return "facebook";
    if (/(^|\.)bing\.com$/.test(host)) return "bing";
    return host.slice(0, 60);
  } catch {
    return "direct";
  }
}

/** Daily visitor hash: the same visitor today, unlinkable to yesterday's. Never the raw IP. */
export async function visitorHash(ip: string, userAgent: string): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`visit|${day}|${ip}|${userAgent}`));
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Dataset = { writeDataPoint(point: { indexes?: string[]; blobs?: string[]; doubles?: number[] }): void };

/** The dataset is optional: without the binding, tracking is a no-op (local dev, tests). */
function dataset(env: Env): Dataset | undefined {
  return (env as { EVENTS?: Dataset }).EVENTS;
}

function write(env: Env, event: string, label: string, visitor: string, pageView: string, request: Request, extra: { source?: string; path?: string; value?: number }) {
  const ua = request.headers.get("User-Agent") ?? "";
  const country = String((request as { cf?: { country?: unknown } }).cf?.country ?? "").slice(0, 2);
  dataset(env)?.writeDataPoint({
    indexes: [event],
    blobs: [event, label, visitor, pageView, country, deviceOf(ua), extra.source ?? "", extra.path ?? ""],
    doubles: [extra.value ?? 0],
  });
}

/** Records an event the Worker observed itself, e.g. a chat question. Never throws. */
export async function recordServerEvent(env: Env, request: Request, event: ServerEvent, label = ""): Promise<void> {
  try {
    if (!dataset(env)) return;
    const ua = request.headers.get("User-Agent") ?? "";
    const visitor = await visitorHash(request.headers.get("CF-Connecting-IP") ?? "unknown", ua);
    write(env, event, cleanLabel(label), visitor, "", request, {});
  } catch (err) {
    console.error("analytics write failed", err);
  }
}

export async function handleTrack(request: Request, env: Env): Promise<Response> {
  const none = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

  // Only this site's pages may send events.
  const url = new URL(request.url);
  if (request.headers.get("Origin") !== url.origin) return new Response(null, { status: 403 });

  const ua = request.headers.get("User-Agent") ?? "";
  if (!ua || BOTS.test(ua)) return none; // crawlers and uptime checkers aren't visitors

  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const limiter = (env as { TRACK_LIMITER?: RateLimit }).TRACK_LIMITER;
  if (limiter && !(await limiter.limit({ key: ip })).success) return none;

  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > 2000) return new Response(null, { status: 413 });
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }

  const event = typeof body?.e === "string" ? body.e : "";
  if (!CLIENT_EVENTS.has(event)) return new Response(null, { status: 400 });
  const pageView = typeof body.pv === "string" && /^[a-z0-9-]{8,40}$/i.test(body.pv) ? body.pv : "";
  if (!pageView) return new Response(null, { status: 400 });

  const raw = Number(body.v ?? 0);
  const value = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 86_400) : 0;
  const path = cleanLabel(body.p).slice(0, 60) || "/";

  write(env, event, cleanLabel(body.l), await visitorHash(ip, ua), pageView, request, {
    value,
    path,
    // The source only matters on the page view; other events would just repeat it.
    source: event === "page_view" ? sourceOf(body.utm, body.ref, url.hostname) : "",
  });
  return none;
}
