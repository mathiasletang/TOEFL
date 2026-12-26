import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server/app";
import { loadEnv, type Env } from "../server/env";
import type { DB } from "../server/db";
import { readContent } from "../server/content";
import { validateExercises } from "../shared/validate";
import { scoreExercise } from "../shared/scoring";
import { toPublic } from "../shared/publicView";
import { CONFIG } from "../shared/config";
import { GRAMMAR_TRAP_TYPES, TRAP_LABELS, basDistractor, isHard, trapsOf, type Exercise } from "../shared/schema";

type Build = Extract<Exercise, { task_type: "build_a_sentence" }>;
const OPTS = { repeatProxy: CONFIG.internal.listen_repeat_proxy };
const bank = readContent().exercises;
const builds = bank.filter((e): e is Build => e.task_type === "build_a_sentence");
const hard = builds.filter(isHard);
const plain = builds.filter((e) => !isHard(e));
const clone = (e: Build) => structuredClone(e);
const messages = (ex: unknown) => validateExercises([{ data: ex }]).errors.map((e) => e.message).join("\n");

describe("hard Build a Sentence bank", () => {
  it("has 80 hard items, C1-C2 or C2, at least 25 of them C2, spread over every pattern", () => {
    expect(hard).toHaveLength(80);
    for (const e of hard) expect(["C1-C2", "C2"]).toContain(e.difficulty);
    expect(hard.filter((e) => e.difficulty === "C2").length).toBeGreaterThanOrEqual(25);
    const perPattern = new Map<string, number>();
    for (const e of hard) perPattern.set(e.pattern!, (perPattern.get(e.pattern!) ?? 0) + 1);
    expect(perPattern.size).toBe(9);
    for (const [p, n] of perPattern) expect(n, p).toBeGreaterThanOrEqual(8), expect(n, p).toBeLessThanOrEqual(10);
  });

  it("gives every item 5 to 7 slots, two annotated distractors on different grammar traps and a one-sentence rule", () => {
    for (const e of hard) {
      expect(e.answer.length, e.id).toBeGreaterThanOrEqual(5);
      expect(e.answer.length, e.id).toBeLessThanOrEqual(7);
      const ds = e.distractors.map(basDistractor);
      expect(ds, e.id).toHaveLength(2);
      for (const d of ds) {
        expect(GRAMMAR_TRAP_TYPES, e.id).toContain(d.trap);
        expect(d.why?.length, e.id).toBeGreaterThan(10);
        expect(e.answer, e.id).not.toContain(d.text);
      }
      expect(ds[0]!.trap, e.id).not.toBe(ds[1]!.trap);
      expect((e.explanation.trim().match(/[.!?](\s|$)/g) ?? []).length, e.id).toBe(1);
      // Alternatives are reorderings of the same chunks.
      for (const alt of e.alternatives) expect([...alt].sort(), e.id).toEqual([...e.answer].sort());
    }
    // Every grammar trap of the internal taxonomy is used.
    const used = new Set(hard.flatMap((e) => [...trapsOf(e)]));
    for (const t of GRAMMAR_TRAP_TYPES) expect(used, t).toContain(t);
  });

  it("keeps the original string distractors valid", () => {
    expect(plain.length).toBeGreaterThan(0);
    expect(plain.some((e) => e.distractors.some((d) => typeof d === "string"))).toBe(true);
    for (const e of plain) expect(messages(e), e.id).toBe("");
  });
});

describe("validator for hard Build a Sentence", () => {
  const item = () => clone(hard[0]!);

  it("requires a trap and a why on every distractor of a hard item", () => {
    expect(messages(item())).toBe("");
    const asString = item();
    asString.distractors[0] = basDistractor(asString.distractors[0]!).text;
    expect(messages(asString)).toMatch(/needs a trap and a why for every distractor/);
    const noWhy = item();
    noWhy.distractors[1] = { text: basDistractor(noWhy.distractors[1]!).text, trap: basDistractor(noWhy.distractors[1]!).trap };
    expect(messages(noWhy)).toMatch(/needs a trap and a why for every distractor/);
    const none = item();
    none.distractors = [];
    expect(messages(none)).toMatch(/at least one distractor/);
  });

  it("rejects the same trap twice, a distractor equal to a chunk, a multi-sentence rule and a reading trap", () => {
    const twice = item();
    const [a, b] = twice.distractors.map(basDistractor);
    twice.distractors = [a!, { ...b!, trap: a!.trap }];
    expect(messages(twice)).toMatch(/trap/);
    const chunk = item();
    chunk.distractors[0] = { ...basDistractor(chunk.distractors[0]!), text: chunk.answer[0]! };
    expect(messages(chunk)).not.toBe("");
    const long = item();
    long.explanation = "First rule. Second rule.";
    expect(messages(long)).toMatch(/one sentence/);
    const mcqTrap = item() as unknown as { distractors: Array<{ text: string; trap: string; why: string }> };
    mcqTrap.distractors[0]!.trap = "word_echo";
    expect(messages(mcqTrap)).not.toBe("");
  });
});

describe("scoring and public view", () => {
  it("records the trap of the distractor placed and the traps offered", () => {
    const e = hard.find((x) => x.alternatives.length === 0)!;
    const ds = e.distractors.map(basDistractor);
    const wrong = [...e.answer];
    wrong[1] = ds[1]!.text;
    const r = scoreExercise(e, { order: wrong }, OPTS).items[0]!;
    expect(r).toMatchObject({ correct: false, trap: ds[1]!.trap });
    expect(r.traps).toEqual(ds.map((d) => d.trap));
    const right = scoreExercise(e, { order: e.answer }, OPTS).items[0]!;
    expect(right).toMatchObject({ correct: true, trap: null });
    // A wrong order without any distractor is an error, but not a trap.
    const swapped = [e.answer[1]!, e.answer[0]!, ...e.answer.slice(2)];
    expect(scoreExercise(e, { order: swapped }, OPTS).items[0]!.trap).toBeNull();
    // Accepted alternatives are scored as correct.
    const alt = hard.find((x) => x.alternatives.length > 0)!;
    expect(scoreExercise(alt, { order: alt.alternatives[0] }, OPTS).items[0]!.correct).toBe(true);
    // String distractors produce no trap fields.
    const p = plain.find((x) => x.distractors.length > 0)!;
    expect(scoreExercise(p, { order: [basDistractor(p.distractors[0]!).text] }, OPTS).items[0]!.traps).toBeUndefined();
  });

  it("sends the distractor texts among the chunks, never the trap or why", () => {
    for (const e of hard.slice(0, 10)) {
      const pub = toPublic(e) as unknown as { chunks: string[] };
      const s = JSON.stringify(pub);
      expect(s).not.toMatch(/"trap":|"why":|"traps":/);
      for (const d of e.distractors.map(basDistractor)) {
        expect(pub.chunks).toContain(d.text);
        expect(s).not.toContain(d.why!);
      }
    }
  });
});

// ---------------------------------------------------------------- API

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "toefl-hard-bas-"));
const baseEnv = loadEnv();
const env: Env = { ...baseEnv, dataDir: tmp, llm: { ...baseEnv.llm, apiKey: "", gemini: { ...baseEnv.llm.gemini, apiKey: "" } }, stt: { ...baseEnv.stt, provider: "none" }, tts: { ...baseEnv.tts, provider: "none" } };
let app: FastifyInstance;
let db: DB;
const get = (url: string) => app.inject({ method: "GET", url });
async function drill(user: string, exerciseId: string, response: unknown) {
  const s = (await app.inject({ method: "POST", url: "/api/sessions", payload: { userId: user, exerciseId, mode: "practice" } })).json();
  return (await app.inject({ method: "POST", url: `/api/sessions/${s.session.id}/submit`, payload: { response, elapsedMs: 60000 } })).json();
}

beforeAll(async () => {
  ({ app, db } = await buildApp({ env, dbFile: path.join(tmp, "t.db"), serveStatic: false }));
});
afterAll(async () => {
  await app.close();
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("grammar traps in the API", () => {
  it("serves hard Build a Sentence items with hard=1 and lists their traps", async () => {
    const list = (await get("/api/exercises?taskType=build_a_sentence")).json() as Array<{ id: string; hard: boolean; traps: string[] }>;
    expect(list.filter((e) => e.hard)).toHaveLength(80);
    expect(list.find((e) => e.hard)!.traps).toHaveLength(2);
    const n = (await get("/api/users/Mathias/next?taskType=build_a_sentence&hard=1")).json();
    expect(isHard(bank.find((e) => e.id === n.exercise_id)!)).toBe(true);
  });

  it("adds grammar traps to the trap profile and the error profile, and Focus picks an item with that trap", async () => {
    const user = "Virgile";
    const target = "tense_since_for";
    const offering = hard.filter((e) => trapsOf(e).has(target));
    expect(offering.length).toBeGreaterThanOrEqual(5);
    for (const e of offering) {
      const d = e.distractors.map(basDistractor).find((x) => x.trap === target)!;
      const order = [...e.answer];
      order[0] = d.text;
      await drill(user, e.id, { order });
    }
    const prog = (await get(`/api/users/${user}/progress`)).json();
    const t = prog.traps.find((x: { trap: string }) => x.trap === target);
    expect(t).toMatchObject({ falls: offering.length, opportunities: offering.length, rate: 1, label: TRAP_LABELS[target] });
    expect(t.task_types).toEqual(["build_a_sentence"]);
    const w = prog.weaknesses.find((x: { tag: string }) => x.tag === `trap:${target}`);
    expect(w.label).toBe(`Trap: ${TRAP_LABELS[target]}`);

    const f = (await get(`/api/users/${user}/focus`)).json();
    const ex = bank.find((e) => e.id === f.exercise_id)!;
    expect(ex.task_type).toBe("build_a_sentence");
    expect(trapsOf(ex).has(target)).toBe(true);
  });

  it("returns the annotated distractors in the review after submission", async () => {
    const e = hard[5]!;
    const review = await drill("Mathias", e.id, { order: e.answer });
    expect(review.exercise.distractors[0]).toMatchObject({ trap: expect.any(String), why: expect.any(String) });
  });
});
