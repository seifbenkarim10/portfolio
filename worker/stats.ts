// GET /api/stats?days=7: aggregates the visitor events for the private /stats page.
//
// Reads the D1 events table written by worker/track.ts (column meanings are documented there).
// Every query is bound to the start of the period (?1); nothing from the request reaches the SQL text.

import { ensureSchema, RETENTION_DAYS } from "./track";

type Row = Record<string, string | number | null>;

export const MAX_DAYS = RETENTION_DAYS;

const LABELED = "('section_view', 'click', 'filter', 'chat_open', 'chat_suggestion', 'contact_submit', 'chat_question', 'chat_error')";

/** The queries behind the dashboard, by the name the dashboard reads them under. */
export const STATS_QUERIES: Record<string, string> = {
  // Totals per event: how often, by how many visitors, in how many page views.
  events: "SELECT event, COUNT(*) AS n, COUNT(DISTINCT visitor) AS visitors, COUNT(DISTINCT page_view) AS views FROM events WHERE ts > ?1 GROUP BY event",
  // Labels of the events that have one: sections reached, clicks, filters, suggestions.
  labels: `SELECT event, label, COUNT(*) AS n, COUNT(DISTINCT page_view) AS views FROM events WHERE ts > ?1 AND event IN ${LABELED} GROUP BY event, label ORDER BY n DESC LIMIT 300`,
  // Visitors and page views per day (UTC).
  daily: "SELECT (ts / 86400) * 86400 AS day, COUNT(DISTINCT visitor) AS visitors, COUNT(*) AS views FROM events WHERE ts > ?1 AND event = 'page_view' GROUP BY day ORDER BY day",
  sources: "SELECT source AS name, COUNT(*) AS n FROM events WHERE ts > ?1 AND event = 'page_view' GROUP BY name ORDER BY n DESC LIMIT 15",
  countries: "SELECT country AS name, COUNT(*) AS n FROM events WHERE ts > ?1 AND event = 'page_view' GROUP BY name ORDER BY n DESC LIMIT 15",
  devices: "SELECT device AS name, COUNT(*) AS n FROM events WHERE ts > ?1 AND event = 'page_view' GROUP BY name ORDER BY n DESC",
  // Time actually spent on the page (only while visible). A visit can report it in several parts
  // (each time the tab is hidden), so it's summed and divided by the number of page views.
  engaged: "SELECT COALESCE(SUM(value), 0) AS seconds, COUNT(DISTINCT page_view) AS views FROM events WHERE ts > ?1 AND event = 'engaged'",
  scroll: "SELECT value AS depth, COUNT(DISTINCT page_view) AS views FROM events WHERE ts > ?1 AND event = 'scroll_depth' GROUP BY depth ORDER BY depth",
};

export function parseDays(value: string | null): number {
  const n = Math.trunc(Number(value ?? 7));
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), MAX_DAYS) : 7;
}

export async function handleStats(request: Request, env: Env): Promise<Response> {
  const db = (env as { EVENTS_DB?: D1Database }).EVENTS_DB;
  if (!db) {
    return Response.json({ error: "Stats aren't set up: the EVENTS_DB database binding is missing (see README, \"Visitor analytics\")." }, { status: 503 });
  }
  const days = parseDays(new URL(request.url).searchParams.get("days"));
  const since = Math.floor(Date.now() / 1000) - days * 86_400;
  try {
    await ensureSchema(db);
    const names = Object.keys(STATS_QUERIES);
    const results = await db.batch<Row>(names.map((name) => db.prepare(STATS_QUERIES[name]).bind(since)));
    const out: Record<string, unknown> = { days, generatedAt: new Date().toISOString() };
    names.forEach((name, i) => (out[name] = results[i].results ?? []));
    return Response.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("stats failed", err);
    return Response.json({ error: "Couldn't read the analytics database." }, { status: 502 });
  }
}
