/** Loads content/library/*.json (texts of the Reading page and their lexicon), and what each profile has read. */
import fs from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ROOT } from "./env";
import { nowIso, type DB } from "./db";
import { addWord, cardView, VocabError } from "./vocabDeck";
import { checkText, LexiconSchema, lexiconKeys, LibraryFileSchema, LIBRARY_LEVELS, lookUp, segment, sentenceAt, wordCount, type Lexicon, SensesSchema, type LexiconWord, type LibraryText, type Meanings } from "../shared/library";

export const LIBRARY_DIR = path.join(ROOT, "content", "library");

export interface LoadedLibrary {
  texts: LibraryText[];
  lexicon: Lexicon;
  /** Meanings of the hard words, by form. */
  meanings: Map<string, Meanings>;
  errors: string[];
}

export function readLibrary(dir = LIBRARY_DIR): LoadedLibrary {
  const errors: string[] = [];
  const lexicon: Lexicon = { words: new Map(), names: new Set() };
  const texts: LibraryText[] = [];
  const load = <T>(file: string, schema: z.ZodType<T>): T | null => {
    try {
      const r = schema.safeParse(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")));
      if (r.success) return r.data;
      errors.push(`${file}: ${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
    } catch (e) {
      errors.push(`${file}: ${(e as Error).message}`);
    }
    return null;
  };
  const lex = load("lexicon.json", LexiconSchema);
  for (const w of lex?.words ?? [])
    for (const f of w.forms) {
      if (lexicon.words.has(f)) errors.push(`lexicon.json: "${f}" appears twice`);
      lexicon.words.set(f, { base: w.base, fr: w.fr });
    }
  for (const n of lex?.names ?? []) lexicon.names.add(n);
  const ids = new Set<string>();
  for (const f of LIBRARY_LEVELS.map((l) => `${l}.json`))
    for (const t of load(f, LibraryFileSchema)?.texts ?? []) {
      if (ids.has(t.id)) {
        errors.push(`${f}: duplicate id ${t.id}`);
        continue;
      }
      if (`${t.level}.json` !== f) errors.push(`${f}: ${t.id} has level ${t.level}`);
      for (const p of checkText(t, lexicon)) errors.push(`${f}: ${t.id}: ${p}`);
      ids.add(t.id);
      texts.push(t);
    }
  const meanings = new Map<string, Meanings>();
  const explained = new Set(texts.flatMap((t) => t.glosses.map((g) => g.form.toLowerCase())));
  for (const w of load("senses.json", SensesSchema)?.words ?? [])
    for (const f of w.forms) {
      if (meanings.has(f)) errors.push(`senses.json: "${f}" appears twice`);
      if (!explained.has(f)) errors.push(`senses.json: "${f}" is not explained in any text`);
      meanings.set(f, { base: w.base, senses: w.senses });
    }
  return { texts, lexicon, meanings, errors };
}

/** What the reader needs to answer a click on any word of the text. */
function wordsOf(t: LibraryText, lexicon: Lexicon) {
  const words: Record<string, LexiconWord> = {};
  for (const p of [t.title, ...t.paragraphs])
    for (const s of segment(p, t.glosses)) {
      const w = s.word ? lookUp(lexicon, s.text) : null;
      if (w) words[lexiconKeys(s.text)[0]!] = w;
    }
  return words;
}

/** Meanings of the explained words of the text, by form. */
function meaningsOf(t: LibraryText, all: Map<string, Meanings>) {
  const out: Record<string, Meanings> = {};
  for (const g of t.glosses) {
    const m = all.get(g.form.toLowerCase());
    if (m) out[g.form.toLowerCase()] = m;
  }
  return out;
}

export function registerLibraryRoutes(app: FastifyInstance, db: DB, library: LoadedLibrary, requireUser: (id: string) => void): void {
  const byId = new Map(library.texts.map((t) => [t.id, t]));
  const text = (id: string) => {
    const t = byId.get(id);
    if (!t) throw new VocabError(404, "Unknown text");
    return t;
  };
  const reads = (userId: string) =>
    new Map((db.prepare("SELECT text_id, read_at FROM library_reads WHERE user_id = ?").all(userId) as Array<{ text_id: string; read_at: string }>).map((r) => [r.text_id, r.read_at]));

  app.get<{ Params: { id: string } }>("/api/users/:id/library", async (req) => {
    requireUser(req.params.id);
    const read = reads(req.params.id);
    return library.texts.map((t) => ({ id: t.id, level: t.level, topic: t.topic, title: t.title, words: wordCount(t), read_at: read.get(t.id) ?? null }));
  });

  app.get<{ Params: { id: string; textId: string } }>("/api/users/:id/library/:textId", async (req) => {
    requireUser(req.params.id);
    const t = text(req.params.textId);
    const read = reads(req.params.id);
    const same = library.texts.filter((x) => x.level === t.level);
    const at = same.indexOf(t);
    // Next text of the same level that is still unread, looking forward first, then from the start.
    const next = [...same.slice(at + 1), ...same.slice(0, at)].find((x) => !read.has(x.id));
    return { ...t, word_count: wordCount(t), words: wordsOf(t, library.lexicon), meanings: meaningsOf(t, library.meanings), read_at: read.get(t.id) ?? null, next: next ? { id: next.id, title: next.title } : null };
  });

  for (const [method, done] of [["PUT", true], ["DELETE", false]] as const)
    app.route<{ Params: { id: string; textId: string } }>({
      method,
      url: "/api/users/:id/library/:textId/read",
      handler: async (req) => {
        requireUser(req.params.id);
        const t = text(req.params.textId);
        if (done) db.prepare("INSERT OR IGNORE INTO library_reads (user_id, text_id, read_at) VALUES (?, ?, ?)").run(req.params.id, t.id, nowIso());
        else db.prepare("DELETE FROM library_reads WHERE user_id = ? AND text_id = ?").run(req.params.id, t.id);
        return { read_at: reads(req.params.id).get(t.id) ?? null };
      },
    });

  // Saves the word at a position of the text (paragraph -1 = title). Its translation and sentence come from the content, not from the browser.
  const Position = z.object({ paragraph: z.number().int().min(-1), start: z.number().int().min(0) });
  app.post<{ Params: { id: string; textId: string } }>("/api/users/:id/library/:textId/words", async (req) => {
    requireUser(req.params.id);
    const t = text(req.params.textId);
    const body = Position.safeParse(req.body);
    const passage = body.success ? [t.title, ...t.paragraphs][body.data.paragraph + 1] : undefined;
    const s = body.success && passage ? segment(passage, t.glosses).find((x) => x.start === body.data.start) : undefined;
    const gloss = s?.gloss != null ? t.glosses[s.gloss]! : null;
    const word = s?.word ? lookUp(library.lexicon, s.text) : null;
    if (!passage || !s || (!gloss && !word)) throw new VocabError(400, "No word to save here.");
    // "good, well" or "do not" explain a form; they are not words to learn.
    const headword = gloss ? s.text : /[ ,]/.test(word!.base) ? s.text : word!.base;
    const added = addWord(db, req.params.id, { word: headword, sentence: sentenceAt(passage, s.start), translation: gloss?.fr ?? word!.fr, sense: gloss?.sense, origin: "library" });
    if (!added) throw new VocabError(400, "This word cannot be saved.");
    return { created: added.created, matched: added.matched, headword: added.card.headword, card: cardView(added.card) };
  });
}
