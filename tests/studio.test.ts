import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server/app";
import { loadEnv, type Env } from "../server/env";
import type { DB } from "../server/db";
import { simulationOutline } from "../server/simulation";
import { localDay, summarize, type ActivityRow } from "../web/src/lib/activity";
import { answerCount, isIncomplete } from "../web/src/lib/answers";
import { findItems, type FinderItem } from "../web/src/lib/finder";
import { magnify } from "../web/src/lib/motion";
import { toRevisit } from "../web/src/lib/revisit";
import { filterBank, NO_FILTER, shuffle, swipe, type BankRow } from "../web/src/lib/vocabBank";
import type { PublicExercise } from "../shared/publicView";

/** What the studio interface computes in the browser, and the server data added for it. */

describe("search (Ctrl/Cmd+K)", () => {
  const items: FinderItem[] = [
    { id: "today", label: "Today", detail: "Page", to: "/", group: "page" },
    { id: "e1", label: "Metabolism in winter", detail: "Reading", to: "/e1", group: "exercise" },
    { id: "w1", label: "abolish", detail: "abolir", to: "/w1", group: "word" },
    { id: "w2", label: "thorough", detail: "complet, détaillé", to: "/w2", group: "word" },
  ];
  it("lists the pages before anything is typed", () => {
    expect(findItems(items, "  ").map((i) => i.id)).toEqual(["today"]);
  });
  it("puts the labels that start with the query first", () => {
    expect(findItems(items, "abol").map((i) => i.id)).toEqual(["w1", "e1"]);
  });
  it("ignores accents and requires every word", () => {
    expect(findItems(items, "detaille").map((i) => i.id)).toEqual(["w2"]);
    expect(findItems(items, "metabolism reading").map((i) => i.id)).toEqual(["e1"]);
    expect(findItems(items, "metabolism listening")).toEqual([]);
  });
});

describe("answers under an exercise", () => {
  const ex = (o: object) => o as unknown as PublicExercise;
  it("counts gaps, slots, choices and words", () => {
    expect(answerCount(ex({ task_type: "complete_the_words", segments: [{ type: "gap" }, { type: "text" }, { type: "gap" }] }), { gaps: ["ed", ""] })).toEqual({ done: 1, total: 2, unit: "answered" });
    expect(answerCount(ex({ task_type: "build_a_sentence", frame: ["She", null, null, "."] }), { order: ["said", null] })).toEqual({ done: 1, total: 2, unit: "placed" });
    expect(answerCount(ex({ task_type: "listen_choose_response" }), { answer: 0 })).toEqual({ done: 1, total: 1, unit: "answered" });
    // The first option is index 0: it counts as an answer.
    expect(answerCount(ex({ task_type: "read_in_daily_life", questions: [{}, {}] }), { answers: [0, null] }).done).toBe(1);
  });
  it("treats an essay as incomplete only when it is empty", () => {
    const email = ex({ task_type: "write_an_email" });
    expect(isIncomplete(answerCount(email, undefined))).toBe(true);
    expect(isIncomplete(answerCount(email, { text: "Hello there" }))).toBe(false);
  });
});

describe("exercises to review", () => {
  const a = (exercise_id: string, accuracy: number | null, submitted_at: string) => ({ exercise_id, accuracy, submitted_at });
  it("keeps the latest attempt of each exercise and drops the perfect and unscored ones", () => {
    const list = [a("x", 0.2, "2026-01-01"), a("x", 1, "2026-01-02"), a("y", 1, "2026-01-01"), a("y", 0.6, "2026-01-03"), a("z", 0.4, "2026-01-01"), a("essay", null, "2026-01-01")];
    expect(toRevisit(list).map((r) => r.exercise_id)).toEqual(["z", "y"]);
  });
});

describe("vocabulary bank and flashcards", () => {
  const row = (o: Partial<BankRow>): BankRow => ({ id: "w", card_id: null, headword: "abolish", kind: "word", pos: "verb", cefr: "C1", tier: "extended", category: "history", definition: "to end", translation_fr: "abolir", status: "new", in_deck: false, due: false, transparent_fr: 1, transparent: true, selections: [], hard: false, ...o });
  const rows = [row({ id: "a" }), row({ id: "b", headword: "defer", translation_fr: "différer", in_deck: true, status: "learning", due: true, transparent: false }), row({ id: "c", headword: "concur", in_deck: true, status: "known" }), row({ id: "d", headword: "sewer", transparent: false, hard: true })];
  const ids = (f: Partial<typeof NO_FILTER>) => filterBank(rows, { ...NO_FILTER, ...f }).map((r) => r.id);
  it("filters by deck, state, search and resemblance to French", () => {
    expect(ids({})).toEqual(["a", "b", "c", "d"]);
    expect(ids({ scope: "hard" })).toEqual(["d"]);
    expect(ids({ scope: "deck" })).toEqual(["b"]);
    expect(ids({ scope: "known" })).toEqual(["c"]);
    expect(ids({ status: "due" })).toEqual(["b"]);
    expect(ids({ q: "differer" })).toEqual(["b"]);
    expect(ids({ transparent: "0" })).toEqual(["b", "d"]);
  });
  it("shuffles without losing a card or touching the source", () => {
    const src = [1, 2, 3, 4];
    expect(shuffle(src, () => 0).sort()).toEqual([1, 2, 3, 4]);
    expect(src).toEqual([1, 2, 3, 4]);
  });
  it("tells a swipe from a tap and from a scroll", () => {
    expect([swipe(-120, 10), swipe(120, 10), swipe(20, 0), swipe(-90, 100)]).toEqual([1, -1, 0, 0]);
  });
});

describe("controls that grow near the pointer", () => {
  const box = { left: 0, top: 0, right: 100, bottom: 40 };
  it("grows most under the pointer and not at all far away", () => {
    const under = magnify(box, 100, 40, 50, 20);
    const near = magnify(box, 100, 40, 130, 20);
    expect(under).toBeCloseTo(1.11);
    expect(near).toBeGreaterThan(1);
    expect(near).toBeLessThan(under);
    expect(magnify(box, 100, 40, 400, 20)).toBe(1);
  });
});

describe("Progress figures", () => {
  const r = (date: string, section: string, attempts: number, raw: number, max: number): ActivityRow => ({ date, section, attempts, ms: attempts * 1000, raw, max });
  const rows = [r("2026-01-01", "reading", 2, 0, 10), r("2026-01-10", "reading", 1, 10, 10), r("2026-01-10", "writing", 1, 0, 0)];
  it("separates the last 7 days from the whole history", () => {
    const all = summarize(rows, "all", "2026-01-12");
    const week = summarize(rows, "week", "2026-01-12");
    expect([all.attempts, all.days, all.accuracy, all.ms]).toEqual([4, 2, 0.5, 4000]);
    expect([week.attempts, week.days, week.accuracy]).toEqual([2, 1, 1]);
    expect(week.week.map((d) => d.attempts)).toEqual([0, 0, 0, 0, 2, 0, 0]);
    expect(week.week.at(-1)!.date).toBe("2026-01-12");
  });
  it("gives no accuracy to a section without automatic scores", () => {
    const all = summarize(rows, "all", "2026-01-12");
    expect(all.bySection("writing")).toBeNull();
    expect(all.bySection("speaking")).toBeNull();
  });
});

describe("server data of the studio pages", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "toefl-studio-"));
  const base = loadEnv();
  const env: Env = { ...base, dataDir: tmp, llm: { ...base.llm, apiKey: "", gemini: { ...base.llm.gemini, apiKey: "" } }, stt: { ...base.stt, provider: "none" }, tts: { ...base.tts, provider: "none" } };
  let app: FastifyInstance;
  let db: DB;
  beforeAll(async () => {
    ({ app, db } = await buildApp({ env, dbFile: path.join(tmp, "t.db"), serveStatic: false }));
  });
  afterAll(async () => {
    await app.close();
    db.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  const get = async (url: string) => (await app.inject({ method: "GET", url })).json();

  it("reports activity per local day, with essays counted but not scored", async () => {
    const user = "Virgile";
    const run = async (exerciseId: string, response: unknown) => {
      const s = (await app.inject({ method: "POST", url: "/api/sessions", payload: { userId: user, exerciseId, mode: "practice" } })).json();
      const done = await app.inject({ method: "POST", url: `/api/sessions/${s.session.id}/submit`, payload: { response, elapsedMs: 5000 } });
      expect(done.statusCode, done.body).toBe(200);
    };
    expect((await get(`/api/users/${user}/progress`)).activity).toEqual([]);
    await run("r_daily_001", { answers: [2, null, null] });
    await run("w_email_001", { text: "Dear coordinator, I cannot attend." });
    const activity = (await get(`/api/users/${user}/progress`)).activity as ActivityRow[];
    const today = localDay(new Date().toISOString());
    expect(activity.find((a) => a.section === "reading")).toEqual({ date: today, section: "reading", attempts: 1, ms: 5000, raw: 1, max: 3 });
    expect(activity.find((a) => a.section === "writing")).toMatchObject({ attempts: 1, raw: 0, max: 0 });
  });

  it("describes each simulation before it starts", async () => {
    const suff = await get("/api/simulations/sufficiency");
    expect(suff["full:full"].steps).toHaveLength(9);
    expect(suff["full:full"].steps).toEqual(JSON.parse(JSON.stringify(simulationOutline("full", "full"))));
    // The outline announces the same parts and timers as the form that is really built.
    for (const [scope, length] of [["writing", "full"], ["writing", "short"], ["speaking", "short"]] as const) {
      const v = (await app.inject({ method: "POST", url: "/api/simulations", payload: { userId: "Mathias", scope, length } })).json();
      const built = v.simulation.steps.map((s: { label: string; minutes: number | null; items: number }) => [s.label, s.minutes]);
      expect(simulationOutline(scope, length).map((s) => [s.label, s.minutes])).toEqual(built);
      await app.inject({ method: "POST", url: `/api/simulations/${v.simulation.id}/abandon` });
    }
  });

  it("gives the pronunciation of the words to triage, and no answer in the public exercises", async () => {
    const t = await get("/api/users/Mathias/vocab/triage?limit=3");
    expect(JSON.stringify(t)).toContain('"ipa"');
    const pub = JSON.stringify(await get("/api/exercises/r_daily_001/public"));
    expect(pub).not.toMatch(/answer_index|explanation|reasoning/);
  });
});
