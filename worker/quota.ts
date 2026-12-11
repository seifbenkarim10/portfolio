// Daily question quota per visitor, stored in Workers KV.
//
// A visitor is identified by a hash of their IP address and the date, so raw IPs are never stored
// and yesterday's counters can't be linked to today's. Counters expire on their own after two days.
// KV is eventually consistent: a visitor firing several questions in the same second could slip one
// past the limit. That's acceptable here; the per-minute rate limits and the Anthropic spend limit
// are the hard backstops.

export const DAILY_QUESTIONS = 5;

export type Quota = { allowed: boolean; remaining: number };

async function visitorKey(ip: string): Promise<string> {
  const day = new Date().toISOString().slice(0, 10); // UTC date: the quota resets at 00:00 UTC
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${day}|${ip}`));
  const hash = [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `quota:${day}:${hash}`;
}

/** Counts one question against the visitor's daily quota, unless it's already used up. */
export async function takeQuestion(kv: KVNamespace, ip: string): Promise<Quota> {
  try {
    const key = await visitorKey(ip);
    const used = Number((await kv.get(key)) ?? 0);
    if (used >= DAILY_QUESTIONS) return { allowed: false, remaining: 0 };
    await kv.put(key, String(used + 1), { expirationTtl: 2 * 24 * 60 * 60 });
    return { allowed: true, remaining: DAILY_QUESTIONS - used - 1 };
  } catch (err) {
    // If KV fails, keep the chat working; the other limits still apply.
    console.error("quota check failed", err);
    return { allowed: true, remaining: DAILY_QUESTIONS };
  }
}
