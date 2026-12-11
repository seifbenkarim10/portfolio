// Secrets aren't in wrangler.jsonc, so `wrangler types` can't see them; declared here.
// Set with `npx wrangler secret put <NAME>` (or in .dev.vars locally).
interface Env {
  ANTHROPIC_API_KEY: string;
  INDEX_TOKEN: string;
}
