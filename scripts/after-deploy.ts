// Runs after `wrangler deploy`: waits until the live Worker reports a vector index that matches
// this build's knowledge. Polling /api/status is also what starts the automatic reindex
// (worker/auto-index.ts), so the index is fresh before the first visitor asks anything.

import config from "../astro.config.mjs";
import { indexVersion } from "../worker/auto-index";

const site = config.site?.replace(/\/$/, "");
if (!site) throw new Error("Set `site` in astro.config.mjs");

const expected = await indexVersion();
const deadline = Date.now() + 120_000;
let last = "";

while (Date.now() < deadline) {
  try {
    const res = await fetch(`${site}/api/status`, { headers: { "Cache-Control": "no-cache" } });
    const status = (await res.json()) as { knowledge: string; indexed: string | null; upToDate: boolean };
    if (status.knowledge === expected && status.upToDate) {
      console.log(`Knowledge index is up to date (${expected}).`);
      process.exit(0);
    }
    last = status.knowledge !== expected ? "the new version is still rolling out" : "reindexing";
  } catch (err) {
    last = `status check failed: ${(err as Error).message}`;
  }
  console.log(`Waiting: ${last}…`);
  await new Promise((r) => setTimeout(r, 4000));
}

console.error(`The index wasn't confirmed within 2 minutes (${last}). It will still update on the next visit;`);
console.error(`check ${site}/api/status, or force it with POST /api/reindex.`);
process.exit(1);
