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
import { deriveCtw } from "../shared/ctw";
import { validateExercises } from "../shared/validate";
import { DIFFICULTIES, TASK_TYPES, exerciseB, isExpert, isHard, mcqQuestionsOf, type Exercise } from "../shared/schema";

/** The hardest exercises in the test's own format (`*-top.json`). */
const bank = readContent().exercises;
const top = bank.filter((e) => /_top_/.test(e.id));
const level = (e: Exercise) => DIFFICULTIES.indexOf(e.difficulty);
/** Words so frequent that a gap on them tests grammar, not vocabulary. */
const EASY = new Set(
  "the a an of to in for from is are was were be been by at on and or but that this these those it its they their them there as with not no can could may might will would which who when while where than then such so if into has have had do does did we he she his her more most all some each one other up out about over also any both only many very own must often how because since after before between during under through within without until what".split(" "),
);

let app: FastifyInstance;
let db: DB;
let tmp: string;
beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "toefl-top-"));
  ({ app, db } = await buildApp({ env: { ...loadEnv(), dataDir: tmp }, dbFile: path.join(tmp, "t.db"), serveStatic: false }));
});
afterAll(async () => {
  await app.close();
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("hardest bank in the test's format", () => {
  it("covers all 12 tasks, outside the Expert space", () => {
    for (const t of TASK_TYPES) expect(top.filter((e) => e.task_type === t).length, t).toBeGreaterThanOrEqual(4);
    expect(top.some(isExpert)).toBe(false);
  });

  it("puts at most one very common word among the gaps of a paragraph, two on 20 gaps", () => {
    const ctw = bank.filter((e): e is Extract<Exercise, { task_type: "complete_the_words" }> => e.task_type === "complete_the_words" && /_top_|ctw_plus/.test(e.id));
    expect(ctw).toHaveLength(25);
    for (const e of ctw) {
      const easy = deriveCtw(e.passage, e.gap_count).gaps.map((g) => g.full.toLowerCase()).filter((w) => EASY.has(w));
      expect(easy.length, `${e.id}: ${easy.join(" ")}`).toBeLessThanOrEqual(e.gap_count === 20 ? 2 : 1);
    }
  });

  it("does not let the length of the key give it away", () => {
    const qs = top.flatMap((e) => mcqQuestionsOf(e));
    const longest = qs.filter((q) => q.options[q.answer_index]!.length >= Math.max(...q.options.map((o) => o.length))).length;
    expect(longest / qs.length).toBeLessThanOrEqual(0.4);
  });
});

describe("difficulty labels", () => {
  it("keeps the hard tag for exercises rated C1 or above", () => {
    const c1 = DIFFICULTIES.indexOf("C1");
    for (const e of bank.filter(isHard)) expect(level(e), e.id).toBeGreaterThanOrEqual(c1);
    const low = { ...structuredClone(bank.find(isHard)!), difficulty: "B2" };
    expect(validateExercises([{ data: low }]).errors.map((e) => e.message).join()).toMatch(/must be C1 or above/);
  });

  it("serves the hardest unseen exercise first to a user who aims at 6.0, and keeps the order for a lower target", async () => {
    for (const t of TASK_TYPES) {
      const b = bank.filter((e) => e.task_type === t && !isExpert(e)).map(exerciseB);
      expect(exerciseB(pickExercise(db, "Mathias", t)!), t).toBe(Math.max(...b));
    }
    expect(pickExercise(db, "Virgile", "complete_the_words")!.id).toBe("r_ctw_001");
    const list = (await app.inject({ method: "GET", url: "/api/exercises?taskType=complete_the_words&userId=Mathias" })).json() as Array<{ difficulty: string }>;
    expect(list[0]!.difficulty).toBe("C2");
  });
});
