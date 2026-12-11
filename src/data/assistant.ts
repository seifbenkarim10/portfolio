// Which model writes the AI assistant's answers. Change this one word and redeploy to switch.
//
//   "workers-ai": OpenAI's open-weight gpt-oss-120b on Cloudflare Workers AI. Free up to the daily
//                 allowance (about 80 questions a day), no extra account needed.
//   "claude":     Claude Opus 5.5 through the Anthropic API. Best answers; paid (about $0.02 a
//                 question). Needs the ANTHROPIC_API_KEY secret: npx wrangler secret put ANTHROPIC_API_KEY
//
// Retrieval (embeddings + vector search), the answer cache and all limits are the same for both.
export type Provider = "workers-ai" | "claude";

export const ASSISTANT_PROVIDER: Provider = "workers-ai";

export const MODELS = {
  "workers-ai": { id: "@cf/openai/gpt-oss-120b", label: "gpt-oss-120b, an open-weight OpenAI model" },
  claude: { id: "claude-opus-5-5", label: "Claude" },
} as const satisfies Record<Provider, { id: string; label: string }>;
