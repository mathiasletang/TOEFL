/** AI services that can correct Writing, Interview and vocabulary answers. */
export const AI_PROVIDERS = ["anthropic", "gemini"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const AI_PROVIDER_LABEL: Record<AiProvider, string> = { anthropic: "Claude", gemini: "Gemini" };
