// Secrets aren't in wrangler.jsonc, so `wrangler types` can't see them; declared here.
// Set with `npx wrangler secret put <NAME>` (or in .dev.vars locally).
interface Env {
  ANTHROPIC_API_KEY: string;
  INDEX_TOKEN: string;
  // Visitor analytics dashboard (/stats): reads Analytics Engine through its SQL API.
  CF_ACCOUNT_ID: string;
  CF_API_TOKEN: string;
}
