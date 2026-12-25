import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server/app";
import { loadEnv } from "../server/env";
import type { DB } from "../server/db";
import { readContent } from "../server/content";
import { pickExercise } from "../server/analytics";
import { planEstimates, shadowPool } from "../server/plan";
import { planSimulation, sufficiency } from "../server/simulation";
import { validateExercises } from "../shared/validate";
import { TASK_TYPES, isExpert, itemCount, mcqQuestionsOf, type Exercise } from "../shared/schema";
import { deriveCtw } from "../shared/ctw";

const bank = readContent().exercises;
const expert = bank.filter(isExpert);
const messages = (ex: unknown) => validateExercises([{ data: ex }]).errors.map((e) => e.message).join("\n");
const clone = (id: string) => structuredClone(bank.find((e) => e.id === id)!) as Exercise;
const HEDGE = /\b(may|might|could|probably|likely|perhaps|possibly|some|often|usually|partly|largely|mostly|tends?|seems?|suggests?)\b/i;

let app: FastifyInstance;
let db: DB;
let tmp: string;
beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "toefl-expert-"));
  const b = await buildApp({ env: { ...loadEnv(), dataDir: tmp, dbPath: path.join(tmp, "t.db") } as ReturnType<typeof loadEnv> });
  app = b.app;
  db = b.db;
});
afterAll(async () => {
  await app.close();
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});
const get = async (url: string) => (await app.inject({ method: "GET", url })).json();
const post = async (url: string, payload: unknown) => (await app.inject({ method: "POST", url, payload: payload as object })).json();

describe("Expert bank", () => {
  it("covers all 12 tasks", () => {
    for (const t of TASK_TYPES) expect(expert.filter((e) => e.task_type === t).length, t).toBeGreaterThanOrEqual(4);
  });

  it("annotates every question, and keys do not stand out by length or hedging", () => {
    const qs = expert.flatMap((e) => mcqQuestionsOf(e).map((q) => ({ id: `${e.id} ${q.id}`, q })));
    let longest = 0;
    for (const { id, q } of qs) {
      expect(new Set(q.traps!.filter(Boolean).map((t) => t!.trap)).size, id).toBe(3);
      const len = q.options.map((o) => o.length);
      if (len[q.answer_index]! === Math.max(...len)) longest++;
      expect(len[q.answer_index]!, id).toBeLessThanOrEqual(Math.max(...len.filter((_, i) => i !== q.answer_index)) * 1.2);
      const hedged = q.options.map((o) => HEDGE.test(o));
      expect(hedged[q.answer_index] && hedged.filter(Boolean).length === 1, `${id}: key is the only hedged option`).toBe(false);
    }
    expect(longest / qs.length).toBeLessThanOrEqual(0.35);
  });
});

describe("Expert format in the validator", () => {
  it("keeps the test's format for regular exercises", () => {
    for (const id of ["r_expert_academic_001", "r_expert_daily_001", "r_expert_ctw_001", "l_expert_talk_001", "s_expert_interview_001", "w_expert_email_001", "w_expert_discussion_001"]) {
      const ex = clone(id);
      ex.tags = [];
      expect(messages(ex), id).not.toBe("");
    }
  });
  it("refuses an Expert exercise in the regular format, or tagged hard as well", () => {
    const short = clone("r_academic_001");
    short.tags = ["expert"];
    expect(messages(short)).toMatch(/Expert: 350/);
    const both = clone("r_expert_academic_001");
    both.tags = ["expert", "hard"];
    expect(messages(both)).toMatch(/not both/);
  });
});

describe("Expert space stays apart", () => {
  it("never enters simulations, the daily plan, shadowing or the default choice of exercise", () => {
    const steps = planSimulation(db, "Mathias", "full", "full").steps;
    const drawn = steps.flatMap((s) => [...s.exerciseIds, ...(s.candidates?.lower ?? []), ...(s.candidates?.upper ?? [])]);
    expect(drawn.filter((id) => id.includes("_expert_"))).toEqual([]);
    expect(sufficiency(db)["full:full"]!.forms).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(shadowPool(db))).not.toContain("_expert_");
    expect(planEstimates(db).perExercise.write_an_email).toBe(7);
    for (const t of TASK_TYPES) {
      const all = bank.filter((e) => e.task_type === t && !isExpert(e)).map((e) => e.id);
      expect(pickExercise(db, "Mathias", t, null, all), t).toBeNull();
      expect(isExpert(pickExercise(db, "Mathias", t, null, [], { expert: true })!), t).toBe(true);
    }
  });

  it("scores 20 gaps, and leaves the projected band and the accuracy per task untouched", async () => {
    const list = (await get("/api/exercises?taskType=complete_the_words")) as Array<{ id: string; expert: boolean; items: number }>;
    expect(list.find((e) => e.expert)!.items).toBe(20);
    const ex = clone("r_expert_ctw_001") as Extract<Exercise, { task_type: "complete_the_words" }>;
    expect(itemCount(ex)).toBe(20);
    const s = await post("/api/sessions", { userId: "Mathias", exerciseId: ex.id, mode: "practice" });
    expect(s.exercise.expert).toBe(true);
    const gaps = deriveCtw(ex.passage, ex.gap_count).gaps.map((g, i) => (i < 12 ? g.missing : "zz"));
    const r = await post(`/api/sessions/${s.session.id}/submit`, { response: { gaps }, elapsedMs: 200000 });
    expect(r.attempt.raw_score).toBe(12);
    expect(r.attempt.max_score).toBe(20);
    const p = await get("/api/users/Mathias/progress");
    expect(p.projection.sections.reading.n).toBe(0);
    expect(p.metrics.find((m: { task_type: string }) => m.task_type === "complete_the_words").attempts).toBe(0);
    expect(p.attempts).toHaveLength(1);
    expect(p.weaknesses.length).toBeGreaterThan(0);
  });
});
