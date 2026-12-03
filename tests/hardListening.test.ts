import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { validateExercises } from "../shared/validate";
import { isHard, mcqQuestionsOf, type Exercise, type TrapType } from "../shared/schema";

/** The hard Listening bank, read from its file (author order, before the load-time shuffle). */
const file = JSON.parse(fs.readFileSync(path.join(__dirname, "../content/exercises/listening-hard.json"), "utf8")) as { exercises: Exercise[] };
const bank = file.exercises;
const of = <T extends Exercise["task_type"]>(t: T) => bank.filter((e) => e.task_type === t) as Array<Extract<Exercise, { task_type: T }>>;
const all = bank.flatMap((e) => mcqQuestionsOf(e).map((q) => ({ id: `${e.id} ${q.id}`, q })));
const trapsIn = (q: { traps?: Array<{ trap: TrapType } | null> }) => q.traps!.filter(Boolean).map((t) => t!.trap);
const HEDGE = /\b(may|might|could|probably|likely|perhaps|possibly|some|often|usually|partly|largely|mostly|tends?|seems?|suggests?)\b/i;

describe("hard Listening bank", () => {
  it("has 40 responses, 16 conversations, 10 announcements and 12 academic talks, all valid, hard and C1-C2 or C2", () => {
    expect(of("listen_choose_response")).toHaveLength(40);
    expect(of("conversation")).toHaveLength(16);
    expect(of("announcement")).toHaveLength(10);
    expect(of("academic_talk")).toHaveLength(12);
    expect(validateExercises(bank.map((data) => ({ data }))).errors).toEqual([]);
    for (const e of bank) {
      expect(isHard(e), e.id).toBe(true);
      expect(["C1-C2", "C2"], e.id).toContain(e.difficulty);
    }
  });

  it("gives every response a literal reading, a sound-alike and a true-but-irrelevant distractor", () => {
    for (const e of of("listen_choose_response")) expect(trapsIn(e).sort(), e.id).toEqual(["literal_not_intent", "true_but_irrelevant", "word_echo"]);
  });

  it("asks about the final version, the speaker's intention or the next action in every conversation and announcement", () => {
    for (const e of [...of("conversation"), ...of("announcement")]) {
      const script = e.audio.map((a) => a.text).join(" ");
      expect(script, e.id).toMatch(/\b(actually|but|wait|sorry|no, no)\b/i);
      const aimed = e.questions.filter((q) => trapsIn(q).includes("superseded_info") || ["speaker_intent", "next_action"].includes(q.skill));
      expect(aimed.length, e.id).toBeGreaterThanOrEqual(1);
    }
    const superseded = [...of("conversation"), ...of("announcement")].filter((e) => e.questions.some((q) => trapsIn(q).includes("superseded_info"))).length;
    expect(superseded).toBeGreaterThanOrEqual(20);
  });

  it("asks at least two attitude, function or attribution questions per academic talk, one of them on the digression", () => {
    for (const e of of("academic_talk")) {
      const deep = e.questions.filter((q) => ["attitude", "rhetorical_function"].includes(q.skill) || trapsIn(q).includes("wrong_attribution"));
      expect(deep.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.questions.some((q) => q.skill === "rhetorical_function"), e.id).toBe(true);
    }
  });

  it("gives every distractor a different trap", () => {
    for (const { id, q } of all) expect(new Set(trapsIn(q)).size, id).toBe(3);
  });

  it("does not let the key give itself away by length or by being the only hedged option", () => {
    let longest = 0;
    for (const { id, q } of all) {
      const len = q.options.map((o) => o.length);
      const others = len.filter((_, i) => i !== q.answer_index);
      if (len[q.answer_index]! === Math.max(...len)) longest++;
      expect(len[q.answer_index]!, id).toBeLessThanOrEqual(Math.max(...others) * 1.2);
      const hedged = q.options.map((o) => HEDGE.test(o));
      expect(hedged[q.answer_index] && !hedged.some((h, i) => h && i !== q.answer_index), `${id}: key is the only hedged option`).toBe(false);
    }
    expect(all).toHaveLength(140);
    expect(longest / all.length).toBeLessThanOrEqual(0.4);
  });
});
