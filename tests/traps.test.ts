import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server/app";
import { loadEnv, type Env } from "../server/env";
import type { DB } from "../server/db";
import { readContent } from "../server/content";
import { planSimulation } from "../server/simulation";
import { validateExercises } from "../shared/validate";
import { scoreExercise } from "../shared/scoring";
import { CONFIG } from "../shared/config";
const OPTS = { repeatProxy: CONFIG.internal.listen_repeat_proxy };
import { HARD_TAG, MCQ_TASKS, TRAP_TYPES, isAnnotated, isExpert, isHard, mcqQuestionsOf, trapsOf, type Exercise } from "../shared/schema";

const bank = readContent().exercises;
const hard = bank.filter((e) => isAnnotated(e) && !isExpert(e));
const byId = (id: string) => structuredClone(bank.find((e) => e.id === id)!) as Exercise;
const messages = (ex: unknown) => validateExercises([{ data: ex }]).errors.map((e) => e.message).join("\n");

describe("trap annotations in the bank", () => {
  it("has hard exercises for every multiple-choice task, all fully annotated", () => {
    for (const t of MCQ_TASKS) expect(hard.filter((e) => e.task_type === t).length, t).toBeGreaterThanOrEqual(2);
    // Enough for the upper Module 2 of a full test: 1 academic passage, 3 responses, 2 conversations, 2 talks.
    expect(hard.filter((e) => e.task_type === "read_academic_passage").length).toBeGreaterThanOrEqual(4);
    expect(hard.filter((e) => e.task_type === "listen_choose_response").length).toBeGreaterThanOrEqual(9);
    for (const e of hard)
      for (const q of mcqQuestionsOf(e)) {
        expect(q.reasoning?.length, `${e.id} ${q.id}`).toBeGreaterThanOrEqual(1);
        expect(q.traps?.filter(Boolean)).toHaveLength(3);
      }
    // The taxonomy is actually used across the annotated set.
    const used = new Set(hard.flatMap((e) => [...trapsOf(e)]));
    expect(used.size).toBeGreaterThanOrEqual(10);
    for (const t of used) expect(TRAP_TYPES).toContain(t);
  });
});

describe("option shuffling", () => {
  it("moves each trap with its option, so the trap shown always matches the option chosen", () => {
    const raw = new Map<string, Record<string, unknown>>();
    for (const f of fs.readdirSync(path.join(__dirname, "../content/exercises")))
      for (const e of JSON.parse(fs.readFileSync(path.join(__dirname, "../content/exercises", f), "utf8")).exercises) raw.set(e.id, e);
    let checked = 0;
    for (const e of hard) {
      const src = raw.get(e.id) as { options?: string[]; traps?: unknown[]; questions?: Array<{ id: string; options: string[]; traps: unknown[] }> };
      const srcQs = e.task_type === "listen_choose_response" ? [{ id: "q1", options: src.options!, traps: src.traps! }] : src.questions!;
      for (const q of mcqQuestionsOf(e)) {
        const s = srcQs.find((x) => x.id === q.id)!;
        q.options.forEach((o, i) => expect(q.traps![i], `${e.id} ${q.id} "${o}"`).toEqual(s.traps[s.options.indexOf(o)]));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(50);
  });
});

describe("trap validator", () => {
  const academic = () => byId(hard.find((e) => e.task_type === "read_academic_passage")!.id) as Extract<Exercise, { task_type: "read_academic_passage" }>;

  it("accepts an annotated hard exercise and requires traps, why and reasoning on every question", () => {
    expect(messages(academic())).toBe("");
    const noTraps = academic();
    delete noTraps.questions[0]!.traps;
    expect(messages(noTraps)).toMatch(/needs a trap and a why for every distractor/);
    const noReasoning = academic();
    delete noReasoning.questions[1]!.reasoning;
    expect(messages(noReasoning)).toMatch(/needs the reasoning of the answer/);
    const noWhy = academic();
    const i = noWhy.questions[0]!.answer_index === 0 ? 1 : 0;
    (noWhy.questions[0]!.traps![i] as { why: string }).why = "";
    expect(messages(noWhy)).toMatch(/why/);
  });

  it("rejects the same trap twice in a question, a trap on the answer, Listening-only traps in Reading and invented quotes", () => {
    const twice = academic();
    const q = twice.questions[0]!;
    const [a, b] = [0, 1, 2, 3].filter((x) => x !== q.answer_index);
    q.traps![b!] = { ...q.traps![b!]!, trap: q.traps![a!]!.trap };
    expect(messages(twice)).toMatch(/two distractors use the same trap/);

    const onAnswer = academic();
    onAnswer.questions[0]!.traps![onAnswer.questions[0]!.answer_index] = { trap: "word_echo", why: "x" };
    expect(messages(onAnswer)).toMatch(/answer .* cannot carry a trap/);

    const listeningOnly = academic();
    const lq = listeningOnly.questions[2]!;
    const j = [0, 1, 2, 3].find((x) => x !== lq.answer_index)!;
    lq.traps![j] = { trap: "superseded_info", why: "x" };
    expect(messages(listeningOnly)).toMatch(/superseded_info" is for Listening only/);

    const invented = academic();
    invented.questions[0]!.reasoning![0]!.quote = "a sentence that is nowhere in the passage";
    expect(messages(invented)).toMatch(/reasoning quote not found/);
  });

  it("keeps annotations optional on other exercises, and allows the hard tag only on Reading/Listening multiple choice, Complete the Words and Build a Sentence", () => {
    const plain = byId(bank.find((e) => e.task_type === "read_academic_passage" && !isHard(e))!.id);
    expect(messages(plain)).toBe("");
    const ctw = byId(bank.find((e) => e.task_type === "complete_the_words" && e.difficulty === "C1" && !isExpert(e))!.id);
    ctw.tags = [HARD_TAG];
    expect(messages(ctw)).toBe("");
    expect(messages(byId(bank.find((e) => e.task_type === "build_a_sentence" && isHard(e))!.id))).toBe("");
    const email = byId(bank.find((e) => e.task_type === "write_an_email")!.id);
    email.tags = [...email.tags, HARD_TAG];
    expect(messages(email)).toMatch(/can be tagged "hard"/);
  });
});

describe("trap scoring", () => {
  it("records the trap of the distractor chosen and the traps offered", () => {
    const ex = byId(hard.find((e) => e.task_type === "read_academic_passage")!.id) as Extract<Exercise, { task_type: "read_academic_passage" }>;
    const wrong = ex.questions.map((q) => [0, 1, 2, 3].find((x) => x !== q.answer_index)!);
    const r = scoreExercise(ex, { answers: wrong }, OPTS);
    r.items.forEach((it, i) => {
      expect(it.trap).toBe(ex.questions[i]!.traps![wrong[i]!]!.trap);
      expect(it.traps).toHaveLength(3);
    });
    const right = scoreExercise(ex, { answers: ex.questions.map((q) => q.answer_index) }, OPTS);
    expect(right.items.every((it) => it.trap === null && it.traps!.length === 3)).toBe(true);
    const lcr = byId(hard.find((e) => e.task_type === "listen_choose_response")!.id) as Extract<Exercise, { task_type: "listen_choose_response" }>;
    const d = [0, 1, 2, 3].find((x) => x !== lcr.answer_index)!;
    expect(scoreExercise(lcr, { answer: d }, OPTS).items[0]).toMatchObject({ trap: lcr.traps![d]!.trap });
  });
});

// ---------------------------------------------------------------- API

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "toefl-traps-"));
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

describe("traps in the API", () => {
  it("never sends traps or reasoning before the answer, and shows them in the review", async () => {
    const ex = hard.find((e) => e.task_type === "read_academic_passage")!;
    const pub = JSON.stringify((await get(`/api/exercises/${ex.id}/public`)).json());
    expect(pub).not.toMatch(/"traps"|"reasoning"|answer_index/);
    const review = await drill("Mathias", ex.id, { answers: [null, null, null, null, null] });
    expect(review.exercise.questions[0].traps).toHaveLength(4);
    expect(review.exercise.questions[0].reasoning.length).toBeGreaterThan(0);
  });

  it("lists hard exercises and serves only them with hard=1", async () => {
    const list = (await get("/api/exercises?taskType=listen_choose_response")).json() as Array<{ id: string; hard: boolean; traps: string[] }>;
    expect(list.filter((e) => e.hard).length).toBe(bank.filter((e) => isHard(e) && e.task_type === "listen_choose_response").length);
    expect(list.find((e) => e.hard)!.traps.length).toBe(3);
    for (let i = 0; i < 3; i++) {
      const n = (await get("/api/users/Virgile/next?taskType=read_in_daily_life&hard=1")).json();
      expect(isHard(bank.find((e) => e.id === n.exercise_id)!)).toBe(true);
    }
  });

  it("builds the 30-day trap profile, adds it to the error profile and steers Focus toward that trap", async () => {
    const user = "Virgile";
    // Fall into the same trap on every question that offers it.
    const target = "word_echo";
    for (const e of hard.filter((x) => x.task_type === "listen_choose_response")) {
      const lcr = e as Extract<Exercise, { task_type: "listen_choose_response" }>;
      const idx = lcr.traps!.findIndex((t) => t?.trap === target);
      await drill(user, e.id, { answer: idx >= 0 ? idx : lcr.answer_index });
    }
    const prog = (await get(`/api/users/${user}/progress`)).json();
    const t = prog.traps.find((x: { trap: string }) => x.trap === target);
    const offered = hard.filter((e) => e.task_type === "listen_choose_response" && trapsOf(e).has(target)).length;
    expect(t).toMatchObject({ falls: offered, opportunities: offered, rate: 1, label: "Word echo" });
    expect(t.task_types).toEqual(["listen_choose_response"]);
    // Traps never fallen into have a 0 % rate where offered.
    const other = prog.traps.find((x: { trap: string; falls: number }) => x.trap !== target && x.falls === 0);
    if (other) expect(other.rate).toBe(0);
    expect(prog.weaknesses.map((w: { tag: string }) => w.tag)).toContain(`trap:${target}`);
    const w = prog.weaknesses.find((x: { tag: string }) => x.tag === `trap:${target}`);
    expect(w.label).toBe("Trap: Word echo");

    const f = (await get(`/api/users/${user}/focus`)).json();
    const ex = bank.find((e) => e.id === f.exercise_id)!;
    expect(trapsOf(ex).has(target)).toBe(true);
    expect(f.reason).toMatch(/Word echo/);
  });
});

describe("simulation: the upper Module 2 draws hard exercises first", () => {
  it("fills the upper module with hard multiple-choice sets and leaves them out of Module 1 when possible", () => {
    for (const section of ["reading", "listening"] as const) {
      const { steps } = planSimulation(db, "Mathias", section, "full");
      const router = steps.find((s) => s.stage === "router")!;
      const upper = steps.find((s) => s.stage === "module2")!.candidates!.upper;
      const mcq = upper.map((id) => bank.find((e) => e.id === id)!).filter((e) => e.task_type !== "complete_the_words");
      expect(mcq.length).toBeGreaterThan(0);
      // Mathias already did some hard sets above: unseen hard ones come first, so most of the module is hard.
      expect(mcq.filter(isHard).length / mcq.length, section).toBeGreaterThanOrEqual(0.75);
      const routerHard = router.exerciseIds.filter((id) => isHard(bank.find((e) => e.id === id)!)).length;
      expect(routerHard, `${section} Module 1`).toBe(0);
    }
  });
});
