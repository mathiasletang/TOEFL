import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { deriveCtw } from "../shared/ctw";
import { validateExercises } from "../shared/validate";
import { isHard, type Exercise } from "../shared/schema";

/** The hard Reading bank, read from its file (author order, before the load-time shuffle). */
const file = JSON.parse(fs.readFileSync(path.join(__dirname, "../content/exercises/reading-hard.json"), "utf8")) as { exercises: Exercise[] };
const bank = file.exercises;
const of = <T extends Exercise["task_type"]>(t: T) => bank.filter((e) => e.task_type === t) as Array<Extract<Exercise, { task_type: T }>>;
const mcqs = [...of("read_academic_passage"), ...of("read_in_daily_life")].flatMap((e) => e.questions);
const HEDGE = /\b(may|might|could|probably|likely|perhaps|possibly|some|often|usually|partly|largely|mostly|tends?|seems?|suggests?)\b/i;

describe("hard Reading bank", () => {
  it("has 12 academic passages, 12 daily-life documents and 12 Complete the Words, all valid, hard and C1-C2 or C2", () => {
    expect(of("read_academic_passage")).toHaveLength(12);
    expect(of("read_in_daily_life")).toHaveLength(12);
    expect(of("complete_the_words")).toHaveLength(12);
    expect(validateExercises(bank.map((data) => ({ data }))).errors).toEqual([]);
    for (const e of bank) {
      expect(isHard(e), e.id).toBe(true);
      expect(["C1-C2", "C2"], e.id).toContain(e.difficulty);
    }
  });

  it("asks at least three deduction questions per academic passage", () => {
    for (const e of of("read_academic_passage")) expect(e.questions.filter((q) => ["inference", "attitude", "rhetorical_function"].includes(q.skill)).length, e.id).toBeGreaterThanOrEqual(3);
  });

  it("gives every distractor a different trap, with a word echo in almost every question", () => {
    for (const q of mcqs) {
      const traps = q.traps!.filter(Boolean).map((t) => t!.trap);
      expect(new Set(traps).size, q.stem).toBe(3);
    }
    const withEcho = mcqs.filter((q) => q.traps!.some((t) => t?.trap === "word_echo")).length;
    expect(withEcho / mcqs.length).toBeGreaterThanOrEqual(0.9);
  });

  it("does not let the key give itself away by length or by being the only hedged option", () => {
    let longest = 0;
    for (const q of mcqs) {
      const len = q.options.map((o) => o.length);
      const others = len.filter((_, i) => i !== q.answer_index);
      if (len[q.answer_index]! === Math.max(...len)) longest++;
      expect(len[q.answer_index]!, q.stem).toBeLessThanOrEqual(Math.max(...others) * 1.2);
      const hedged = q.options.map((o) => HEDGE.test(o));
      expect(hedged[q.answer_index] && !hedged.some((h, i) => h && i !== q.answer_index), `${q.stem}: key is the only hedged option`).toBe(false);
    }
    expect(longest / mcqs.length).toBeLessThanOrEqual(0.4);
  });

  it("puts derived words and function words in the Complete the Words gaps", () => {
    for (const e of of("complete_the_words")) {
      const gaps = deriveCtw(e.passage).gaps.map((g) => g.full.toLowerCase());
      const derived = gaps.filter((w) => /(tion|sion|ity|ive|ally|ment|ence|ance|able|ably|ial|ical|al|ly)s?$/.test(w)).length;
      expect(derived, `${e.id}: ${gaps.join(" ")}`).toBeGreaterThanOrEqual(3);
    }
  });
});
