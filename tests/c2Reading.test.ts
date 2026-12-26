import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { validateExercises } from "../shared/validate";
import { isHard, type Exercise } from "../shared/schema";

/** The C2 academic passages, read from their file (author order, before the load-time shuffle). */
const file = JSON.parse(fs.readFileSync(path.join(__dirname, "../content/exercises/reading-c2.json"), "utf8")) as { exercises: Exercise[] };
const bank = file.exercises as Array<Extract<Exercise, { task_type: "read_academic_passage" }>>;
const questions = bank.flatMap((e) => e.questions);

describe("C2 Reading bank", () => {
  it("has 12 valid academic passages of five questions, hard and C1 or above", () => {
    expect(bank).toHaveLength(12);
    const r = validateExercises(bank.map((data) => ({ data })));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    for (const e of bank) {
      expect(e.task_type).toBe("read_academic_passage");
      expect(e.questions, e.id).toHaveLength(5);
      expect(isHard(e), e.id).toBe(true);
      expect(["C1", "C1-C2", "C2"], e.id).toContain(e.difficulty);
    }
  });

  it("uses long sentences (at least 20 words on average)", () => {
    for (const e of bank) {
      const sentences = e.passage.match(/[.!?](\s|$)/g)!.length;
      expect(e.passage.split(/\s+/).length / sentences, e.id).toBeGreaterThanOrEqual(20);
    }
  });

  it("asks at most one detail question per passage", () => {
    for (const e of bank) expect(e.questions.filter((q) => q.skill === "detail").length, e.id).toBeLessThanOrEqual(1);
  });

  it("does not let option length give the key away", () => {
    let longest = 0;
    let shortest = 0;
    for (const q of questions) {
      const key = q.options[q.answer_index]!.length;
      const others = q.options.filter((_, i) => i !== q.answer_index).map((o) => o.length);
      if (key >= Math.max(...others)) longest++;
      if (key <= Math.min(...others)) shortest++;
      expect(key, q.stem).toBeLessThanOrEqual(Math.max(...others) * 1.2);
    }
    expect(longest / questions.length).toBeLessThanOrEqual(0.4);
    expect(shortest / questions.length).toBeLessThanOrEqual(0.4);
  });
});
