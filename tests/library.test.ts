import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server/app";
import { loadEnv } from "../server/env";
import { USERS } from "../server/db";
import { readLibrary } from "../server/library";
import { checkText, lookUp, segment, sentenceAt, wordCount, type LibraryText } from "../shared/library";

const [A, B] = [USERS[0].id, USERS[1].id];
const lib = readLibrary();

describe("library content", () => {
  it("has 100 valid texts, longer from one level to the next", () => {
    expect(lib.errors).toEqual([]);
    expect(lib.texts).toHaveLength(100);
    const mean = (l: string) => {
      const ts = lib.texts.filter((t) => t.level === l);
      return ts.reduce((s, t) => s + wordCount(t), 0) / ts.length;
    };
    expect(["c1plus", "c2", "expert"].map((l) => lib.texts.filter((t) => t.level === l).length)).toEqual([34, 33, 33]);
    expect(mean("c1plus")).toBeLessThan(mean("c2"));
    expect(mean("c2")).toBeLessThan(mean("expert"));
  });
  it("has long texts, each paragraph bringing something new", () => {
    for (const t of lib.texts) {
      expect(wordCount(t), t.id).toBeGreaterThanOrEqual(1000);
      expect(new Set(t.paragraphs).size, t.id).toBe(t.paragraphs.length);
    }
  });
  it("lists the different meanings of hard words", () => {
    expect(lib.meanings.get("framed")!.senses.length).toBeGreaterThanOrEqual(3);
    for (const [form, m] of lib.meanings) expect(new Set(m.senses.map((s) => s.fr)).size, form).toBe(m.senses.length);
  });
  it("covers varied subjects", () => expect(new Set(lib.texts.map((t) => t.topic)).size).toBeGreaterThanOrEqual(15));
  it("reports a gloss that is not in the text and a word without a translation", () => {
    const t = { id: "lib_x", level: "c2", topic: "T", title: "The house", paragraphs: ["The zzyx house.", "The house."], glosses: [{ form: "absent", fr: "x", sense: "y" }] } as LibraryText;
    expect(checkText(t, lib.lexicon)).toEqual(['gloss "absent" is not in the text', "no translation for: zzyx"]);
  });
});

describe("segmentation", () => {
  it("keeps the longest expression whole and loses no character", () => {
    const text = "They took it for granted; granted, it wasn’t easy.";
    const s = segment(text, [{ form: "granted" }, { form: "took it for granted" }]);
    expect(s.map((x) => x.text).join("")).toBe(text);
    expect(s.filter((x) => x.gloss != null).map((x) => [x.text, x.gloss])).toEqual([["took it for granted", 1], ["granted", 0]]);
    expect(s.filter((x) => x.word).map((x) => x.text)).toEqual(["They", "it", "wasn’t", "easy"]);
  });
  it("does not match inside a longer word", () => expect(segment("The cataract", [{ form: "cat" }]).some((x) => x.gloss != null)).toBe(false));
  it("finds the sentence around a position", () => {
    const t = "Mr. Doe left. He never came back! Why?";
    expect(sentenceAt(t, 0)).toBe("Mr. Doe left.");
    expect(sentenceAt(t, t.indexOf("never"))).toBe("He never came back!");
    expect(sentenceAt(t, t.length - 2)).toBe("Why?");
  });
  it("ignores the possessive", () => expect(lookUp(lib.lexicon, "Man’s")?.fr).toBe(lookUp(lib.lexicon, "man")?.fr));
});

describe("library API", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "toefl-library-"));
  let app: FastifyInstance;
  beforeAll(async () => {
    const env = loadEnv();
    app = (await buildApp({ env: { ...env, dataDir: tmp, tts: { ...env.tts, provider: "none" } }, dbFile: ":memory:", serveStatic: false })).app;
  });
  afterAll(async () => {
    await app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  const call = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object) => app.inject({ method, url, payload });

  it("keeps what is read per profile and proposes the next unread text", async () => {
    const list = (await call("GET", `/api/users/${A}/library`)).json() as Array<{ id: string; read_at: string | null }>;
    expect(list).toHaveLength(100);
    const [first, second, third] = [list[0]!, list[1]!, list[2]!];
    await call("PUT", `/api/users/${A}/library/${second.id}/read`);
    expect((await call("GET", `/api/users/${A}/library/${first.id}`)).json().next.id).toBe(third.id);
    expect((await call("GET", `/api/users/${B}/library/${first.id}`)).json().next.id).toBe(second.id);
    expect((await call("DELETE", `/api/users/${A}/library/${second.id}/read`)).json().read_at).toBeNull();
    expect((await call("GET", `/api/users/${A}/library/none`)).statusCode).toBe(404);
  });

  it("sends a translation for every word of a text", async () => {
    const t = (await call("GET", `/api/users/${A}/library/${lib.texts[0]!.id}`)).json();
    for (const p of t.paragraphs as string[])
      for (const s of segment(p, t.glosses)) if (s.word) expect(lookUp({ words: new Map(Object.entries(t.words)) }, s.text) ?? lib.lexicon.names.has(s.text.toLowerCase().replace(/['’]s$/, "")), s.text).toBeTruthy();
  });

  it("sends the meanings of the explained words of a text", async () => {
    const t = (await call("GET", `/api/users/${A}/library/lib_irony`)).json();
    expect(t.glosses.map((g: { form: string }) => g.form.toLowerCase())).toEqual(expect.arrayContaining(Object.keys(t.meanings)));
    expect(t.meanings.framed).toMatchObject({ base: "frame" });
  });

  it("saves a word with its sentence, translation and sense, and asks for it in the reviews", async () => {
    // First explained word that the vocabulary bank does not have.
    let saved: { headword: string; matched: string; card: { id: string; translation_fr: string; sense: string; source_sentence: string } } | null = null;
    let gloss;
    const t = lib.texts[0]!;
    for (const [paragraph, p] of t.paragraphs.entries())
      for (const s of segment(p, t.glosses)) {
        if (saved || s.gloss == null) continue;
        const r = await call("POST", `/api/users/${A}/library/${t.id}/words`, { paragraph, start: s.start });
        expect(r.statusCode).toBe(200);
        if (r.json().matched === "personal") (saved = r.json()), (gloss = t.glosses[s.gloss]);
      }
    expect(saved!.card).toMatchObject({ translation_fr: gloss!.fr, sense: gloss!.sense });
    expect(saved!.card.source_sentence.toLowerCase()).toContain(gloss!.form.toLowerCase());
    const entry = (await call("GET", `/api/users/${A}/vocab/entries/${saved!.card.id}`)).json();
    expect(entry.personal.translation_fr).toBe(gloss!.fr);
    expect((await call("GET", `/api/users/${B}/vocab/summary`)).json().learned).toBe(0);
  });

  it("refuses a position without a word", async () => {
    const id = lib.texts[0]!.id;
    expect((await call("POST", `/api/users/${A}/library/${id}/words`, { paragraph: 0, start: 1 })).statusCode).toBe(400);
    expect((await call("POST", `/api/users/${A}/library/${id}/words`, { paragraph: 99, start: 0 })).statusCode).toBe(400);
    expect((await call("POST", `/api/users/${A}/library/${id}/words`, {})).statusCode).toBe(400);
  });
});
