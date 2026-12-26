import Anthropic from "@anthropic-ai/sdk";
import type { DB } from "../db";
import type { Env } from "../env";
import { AI_PROVIDERS, AI_PROVIDER_LABEL, type AiProvider } from "../../shared/aiProviders";

export interface LlmCaller {
  (args: { system: string; user: string; schema: Record<string, unknown> }): Promise<string>;
}

export class ProviderUnavailable extends Error {}

export const providerModel = (env: Env, p: AiProvider): string => (p === "gemini" ? env.llm.gemini.model : env.llm.model);

/** Services with a key in .env. `LLM_PROVIDER=none` switches all of them off. */
export function configuredProviders(env: Env): AiProvider[] {
  if (env.llm.provider === "none") return [];
  return AI_PROVIDERS.filter((p) => !!(p === "gemini" ? env.llm.gemini.apiKey : env.llm.apiKey));
}

/** Service used for a profile: its own choice, else the default of .env, else the only one that has a key. */
export function activeProvider(db: DB, env: Env, userId: string): AiProvider | null {
  const available = configuredProviders(env);
  const chosen = (db.prepare("SELECT ai_provider p FROM users WHERE id = ?").get(userId) as { p: string | null } | undefined)?.p;
  return available.find((p) => p === chosen) ?? available.find((p) => p === env.llm.provider) ?? available[0] ?? null;
}

export function providerCaller(env: Env, provider: AiProvider | null): LlmCaller {
  if (!provider) throw new ProviderUnavailable("No AI service configured (set GEMINI_API_KEY or ANTHROPIC_API_KEY in .env).");
  if (!configuredProviders(env).includes(provider)) throw new ProviderUnavailable(`${AI_PROVIDER_LABEL[provider]} has no API key in .env.`);
  return provider === "gemini" ? geminiCaller(env) : anthropicCaller(env);
}

function anthropicCaller(env: Env): LlmCaller {
  const client = new Anthropic({ apiKey: env.llm.apiKey, timeout: env.llm.timeoutMs, maxRetries: 2 });
  return async ({ system, user, schema }) => {
    const res = await client.beta.messages.create({
      model: env.llm.model,
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content: user }],
      output_config: { effort: env.llm.effort, format: { type: "json_schema", schema } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    if (res.stop_reason === "refusal") throw new Error("The model declined to evaluate this response.");
    if (res.stop_reason === "max_tokens") throw new Error("Evaluation output was truncated (max_tokens).");
    return res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  };
}

/** Gemini ignores `const`, so a fixed value is written as a one-value enum. */
export function geminiSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(geminiSchema);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(Object.entries(node).map(([k, v]) => (k === "const" ? ["enum", [v]] : [k, geminiSchema(v)])));
}

interface GeminiReply {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> }; finishReason?: string }>;
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; details?: Array<{ retryDelay?: string }> };
}

const GEMINI_ATTEMPTS = 3;
/** A longer wait means the daily quota is used up: the learner is told instead of waiting. */
const GEMINI_MAX_WAIT_MS = 30_000;

function geminiCaller(env: Env): LlmCaller {
  const { apiKey, model } = env.llm.gemini;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  return async ({ system, user, schema }) => {
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: {
        maxOutputTokens: 16000,
        thinkingConfig: { thinkingLevel: env.llm.effort },
        responseFormat: { text: { mimeType: "APPLICATION_JSON", schema: geminiSchema(schema) } },
      },
    });
    for (let attempt = 1; ; attempt++) {
      // The key travels in a header, never in the URL, so it cannot end up in an error message.
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body,
        signal: AbortSignal.timeout(env.llm.timeoutMs),
      });
      const reply = (await res.json().catch(() => ({}))) as GeminiReply;
      if (!res.ok) {
        const delay = reply.error?.details?.find((d) => d.retryDelay)?.retryDelay;
        const wait = delay ? parseFloat(delay) * 1000 : 1000 * 2 ** attempt;
        if ((res.status === 429 || res.status === 503) && attempt < GEMINI_ATTEMPTS && wait <= GEMINI_MAX_WAIT_MS) {
          await new Promise((r) => setTimeout(r, wait));
          continue;
        }
        if (res.status === 429) throw new Error("Gemini usage limit reached. Wait a little and try again, or use another AI service.");
        throw new Error(`Gemini API ${res.status}: ${reply.error?.message ?? res.statusText}`);
      }
      if (reply.promptFeedback?.blockReason) throw new Error("Gemini declined to evaluate this response.");
      const candidate = reply.candidates?.[0];
      if (candidate?.finishReason === "MAX_TOKENS") throw new Error("Evaluation output was truncated (max_tokens).");
      if (candidate?.finishReason !== "STOP") throw new Error(`Gemini returned no evaluation (${candidate?.finishReason ?? "empty reply"}).`);
      return (candidate.content?.parts ?? []).map((p) => (p.thought ? "" : (p.text ?? ""))).join("");
    }
  };
}
