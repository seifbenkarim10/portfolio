// POST /api/track: anonymous, cookieless visitor analytics, stored in Cloudflare D1.
//
// The page sends small events (see src/scripts/track.ts); this file validates them and stores one
// row each. No cookies, no browser storage, no raw IPs: a visitor is a hash of their IP, browser
// and the date (same idea as the chat quota), so visits can't be linked across days. A page view id,
// generated in memory by the page, groups the events of one visit. Rows older than RETENTION_DAYS
// are deleted automatically. The stats queries in worker/stats.ts read the same table.

export const RETENTION_DAYS = 90;

/** Created on first use, so a fresh database needs no migration step. */
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    ts INTEGER NOT NULL,            -- unix time, seconds
    event TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    visitor TEXT NOT NULL,          -- daily anonymous hash
    page_view TEXT,                 -- groups the events of one visit; NULL for server events
    country TEXT NOT NULL DEFAULT '',
    device TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '', -- only on page_view
    path TEXT NOT NULL DEFAULT '',
    value REAL NOT NULL DEFAULT 0   -- seconds, scroll %, ...
  )`,
  "CREATE INDEX IF NOT EXISTS events_event_ts ON events (event, ts)",
  "CREATE INDEX IF NOT EXISTS events_ts ON events (ts)",
];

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

/** The database is optional: without the binding, tracking is a no-op (local dev, tests). */
function database(env: Env): D1Database | undefined {
  return (env as { EVENTS_DB?: D1Database }).EVENTS_DB;
}

// Once per isolate: create the table if needed. Retried on the next event if it fails.
const ready = new WeakMap<D1Database, Promise<unknown>>();
export function ensureSchema(db: D1Database): Promise<unknown> {
  let p = ready.get(db);
  if (!p) {
    p = db.batch(SCHEMA.map((sql) => db.prepare(sql))).catch((err) => {
      ready.delete(db);
      throw err;
    });
    ready.set(db, p);
  }
  return p;
}

async function write(env: Env, event: string, label: string, visitor: string, pageView: string, request: Request, extra: { source?: string; path?: string; value?: number }) {
  const db = database(env);
  if (!db) return;
  await ensureSchema(db);
  const ua = request.headers.get("User-Agent") ?? "";
  const country = String((request as { cf?: { country?: unknown } }).cf?.country ?? "").slice(0, 2);
  const now = Math.floor(Date.now() / 1000);
  const insert = db
    .prepare("INSERT INTO events (ts, event, label, visitor, page_view, country, device, source, path, value) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)")
    .bind(now, event, label, visitor, pageView || null, country, deviceOf(ua), extra.source ?? "", extra.path ?? "", extra.value ?? 0);
  // About one write in 200 also removes expired rows, so old data never piles up.
  if (Math.random() < 0.005) {
    await db.batch([insert, db.prepare("DELETE FROM events WHERE ts < ?1").bind(now - RETENTION_DAYS * 86_400)]);
  } else {
    await insert.run();
  }
}

/** Records an event the Worker observed itself, e.g. a chat question. Never throws. */
export async function recordServerEvent(env: Env, request: Request, event: ServerEvent, label = ""): Promise<void> {
  try {
    if (!database(env)) return;
    const ua = request.headers.get("User-Agent") ?? "";
    const visitor = await visitorHash(request.headers.get("CF-Connecting-IP") ?? "unknown", ua);
    await write(env, event, cleanLabel(label), visitor, "", request, {});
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

  try {
    await write(env, event, cleanLabel(body.l), await visitorHash(ip, ua), pageView, request, {
      value,
      path,
      // The source only matters on the page view; other events would just repeat it.
      source: event === "page_view" ? sourceOf(body.utm, body.ref, url.hostname) : "",
    });
  } catch (err) {
    console.error("analytics write failed", err); // never break the page over analytics
  }
  return none;
}
