// GET /api/stats?days=7: aggregates the visitor events for the private /stats page.
//
// Reads Workers Analytics Engine through its SQL API, which needs two secrets:
//   CF_ACCOUNT_ID   your Cloudflare account id (dashboard sidebar, or `npx wrangler whoami`)
//   CF_API_TOKEN    an API token with the "Account Analytics: Read" permission
// Column meanings are documented at the top of worker/track.ts.
// Counts use SUM(_sample_interval): Analytics Engine may sample at high volume, and this
// weighting keeps totals right. Distinct counts are exact until sampling kicks in.

import { DATASET } from "./track";

type Row = Record<string, string | number>;

export const MAX_DAYS = 90; // Analytics Engine keeps data for 3 months

/** The queries behind the dashboard. `days` is validated to an integer before it gets here. */
export function statsQueries(days: number): Record<string, string> {
  const from = `FROM ${DATASET} WHERE timestamp > NOW() - INTERVAL '${days}' DAY`;
  return {
    // Totals per event: how often, by how many visitors, in how many page views.
    events: `SELECT blob1 AS event, SUM(_sample_interval) AS n, count(DISTINCT blob3) AS visitors, count(DISTINCT blob4) AS views ${from} GROUP BY event`,
    // Labels of the events that have one: sections reached, clicks, filters, suggestions.
    labels: `SELECT blob1 AS event, blob2 AS label, SUM(_sample_interval) AS n, count(DISTINCT blob4) AS views ${from} AND blob1 IN ('section_view', 'click', 'filter', 'chat_open', 'chat_suggestion', 'contact_submit', 'chat_question', 'chat_error') GROUP BY event, label ORDER BY n DESC LIMIT 300`,
    // Visitors and page views per day (UTC).
    daily: `SELECT intDiv(toUInt32(timestamp), 86400) * 86400 AS day, count(DISTINCT blob3) AS visitors, SUM(_sample_interval) AS views ${from} AND blob1 = 'page_view' GROUP BY day ORDER BY day`,
    sources: `SELECT blob7 AS name, SUM(_sample_interval) AS n ${from} AND blob1 = 'page_view' GROUP BY name ORDER BY n DESC LIMIT 15`,
    countries: `SELECT blob5 AS name, SUM(_sample_interval) AS n ${from} AND blob1 = 'page_view' GROUP BY name ORDER BY n DESC LIMIT 15`,
    devices: `SELECT blob6 AS name, SUM(_sample_interval) AS n ${from} AND blob1 = 'page_view' GROUP BY name ORDER BY n DESC`,
    // Time actually spent on the page (only while it was visible). A visit can report it in
    // several parts (each time the tab is hidden), so it's summed per page view.
    engaged: `SELECT SUM(_sample_interval * double1) AS seconds, count(DISTINCT blob4) AS views ${from} AND blob1 = 'engaged'`,
    scroll: `SELECT double1 AS depth, count(DISTINCT blob4) AS views ${from} AND blob1 = 'scroll_depth' GROUP BY depth ORDER BY depth`,
  };
}

export function parseDays(value: string | null): number {
  const n = Math.trunc(Number(value ?? 7));
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), MAX_DAYS) : 7;
}

async function runQuery(env: Env, sql: string): Promise<Row[]> {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.CF_API_TOKEN}` },
    body: `${sql} FORMAT JSON`,
  });
  const text = await res.text();
  if (!res.ok) {
    // A dataset that has never received an event doesn't exist yet: that just means no data.
    if (/unknown table|does not exist|UNKNOWN_TABLE/i.test(text)) return [];
    throw new Error(`Analytics Engine SQL ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = (JSON.parse(text) as { data?: Row[] }).data ?? [];
  // Numbers can come back as strings (64-bit values); normalize the numeric-looking ones.
  return data.map((row) =>
    Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) && k !== "label" && k !== "name" ? Number(v) : v])),
  );
}

export async function handleStats(request: Request, env: Env): Promise<Response> {
  if (!env.CF_ACCOUNT_ID || !env.CF_API_TOKEN) {
    return Response.json(
      { error: "Stats aren't set up: add the CF_ACCOUNT_ID and CF_API_TOKEN secrets (see README, \"Visitor analytics\")." },
      { status: 503 },
    );
  }
  const days = parseDays(new URL(request.url).searchParams.get("days"));
  const queries = statsQueries(days);
  try {
    const names = Object.keys(queries);
    const results = await Promise.all(names.map((name) => runQuery(env, queries[name])));
    const out: Record<string, unknown> = { days, generatedAt: new Date().toISOString() };
    names.forEach((name, i) => (out[name] = results[i]));
    return Response.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("stats failed", err);
    return Response.json({ error: "Couldn't read the analytics. Check the API token's permission." }, { status: 502 });
  }
}
