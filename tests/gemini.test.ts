import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server/app";
import { loadEnv, type Env } from "../server/env";
import { configuredProviders, geminiSchema } from "../server/ai/providers";
import type { DB } from "../server/db";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "toefl-gemini-"));
const base = loadEnv();
const env: Env = {
  ...base,
  dataDir: tmp,
  llm: { ...base.llm, provider: "anthropic", apiKey: "", gemini: { apiKey: "test-gemini-key", model: "gemini-3.8-flash" } },
  stt: { ...base.stt, provider: "none" },
  tts: { ...base.tts, provider: "none" },
};

const evaluation = {
  task: "write_an_email",
  rubric_score_0_5: 4,
  confidence_0_1: 0.7,
  criterion_scores: { communicative_purpose: 4, elaboration: 4, syntax_vocabulary: 4, social_conventions: 5, language_control: 3 },
  missing_requirements: [],
  errors: [],
  highest_impact_fix: "Answer every requirement.",
  target_rewrite: "Dear Coordinator, …",
  rewrite_notes: [],
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const answer = (text: string, finishReason = "STOP") => reply(200, { candidates: [{ content: { parts: [{ text: "thinking", thought: true }, { text }] }, finishReason }] });
const fetchMock = vi.fn<typeof fetch>();

let app: FastifyInstance;
let db: DB;
const post = (url: string, payload: object = {}) => app.inject({ method: "POST", url, payload });

async function evaluate(payload: object = {}) {
  const s = (await post("/api/sessions", { userId: "Mathias", exerciseId: "w_email_001", mode: "practice" })).json();
  const id = (await post(`/api/sessions/${s.session.id}/submit`, { response: { text: "Dear Coordinator, I can not attend." }, elapsedMs: 300000 })).json().attempt.id as string;
  return (await post(`/api/attempts/${id}/evaluate`, payload)).json();
}

beforeAll(async () => {
  vi.stubGlobal("fetch", fetchMock);
  ({ app, db } = await buildApp({ env, dbFile: path.join(tmp, "g.db"), serveStatic: false }));
});
beforeEach(() => fetchMock.mockReset());
afterAll(async () => {
  vi.unstubAllGlobals();
  await app.close();
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("Gemini corrections", () => {
  it("is used when it is the only service with a key, and scores the attempt", async () => {
    fetchMock.mockResolvedValueOnce(answer(JSON.stringify(evaluation)));
    const r = await evaluate();
    expect(r.status).toBe("ok");
    expect(r.attempt.raw_score).toBe(4);
    expect(r.review.evaluations[0]).toMatchObject({ provider: "gemini", model: "gemini-3.8-flash" });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent");
    expect((init!.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-gemini-key");
    const format = JSON.parse(init!.body as string).generationConfig.responseFormat.text;
    expect(format.schema.properties.task.enum).toEqual(["write_an_email"]);
  });

  it("retries a short usage limit", async () => {
    fetchMock.mockResolvedValueOnce(reply(429, { error: { details: [{ retryDelay: "0.01s" }] } })).mockResolvedValueOnce(answer(JSON.stringify(evaluation)));
    expect((await evaluate()).status).toBe("ok");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reports a long usage limit, a refused key and a cut answer without inventing a score", async () => {
    fetchMock.mockResolvedValueOnce(reply(429, { error: { details: [{ retryDelay: "3600s" }] } }));
    const limited = await evaluate();
    expect(limited.message).toContain("usage limit");
    fetchMock.mockResolvedValueOnce(reply(400, { error: { message: "API key not valid." } }));
    expect((await evaluate()).message).toContain("API key not valid");
    fetchMock.mockResolvedValueOnce(answer("{", "MAX_TOKENS"));
    const cut = await evaluate();
    expect(cut.evaluations[0].status).toBe("provider_error");
    for (const r of [limited, cut]) expect(r.attempt.raw_score).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not call another service when the requested one has no key", async () => {
    const r = await evaluate({ provider: "anthropic" });
    expect(r).toMatchObject({ status: "unavailable", message: "Claude has no API key in .env." });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("choice of the service", () => {
  it("follows the profile's choice, else the default of .env, and never exposes a key", async () => {
    const both = await buildApp({ env: { ...env, llm: { ...env.llm, apiKey: "test-claude-key" } }, dbFile: path.join(tmp, "both.db"), serveStatic: false });
    const users = async () => (await both.app.inject("/api/users")).json() as Array<{ id: string; ai_provider: string }>;
    expect((await users()).every((u) => u.ai_provider === "anthropic")).toBe(true);
    await both.app.inject({ method: "PATCH", url: "/api/users/Mathias", payload: { ai_provider: "gemini" } });
    expect(Object.fromEntries((await users()).map((u) => [u.id, u.ai_provider]))).toEqual({ Mathias: "gemini", Virgile: "anthropic" });
    const config = (await both.app.inject("/api/config")).body;
    expect(JSON.parse(config).providers.llm.options.map((o: { id: string }) => o.id)).toEqual(["anthropic", "gemini"]);
    expect(config).not.toMatch(/test-(claude|gemini)-key/);
    await both.app.close();
    both.db.close();
  });

  it("LLM_PROVIDER=none switches every service off", () => {
    expect(configuredProviders({ ...env, llm: { ...env.llm, provider: "none" } })).toEqual([]);
  });

  it("writes constants as one-value enums and keeps the rest of the schema", () => {
    expect(geminiSchema({ properties: { a: { type: "string", const: "x" }, b: { anyOf: [{ type: "integer" }, { type: "null" }] } } })).toEqual({
      properties: { a: { type: "string", enum: ["x"] }, b: { anyOf: [{ type: "integer" }, { type: "null" }] } },
    });
  });
});
