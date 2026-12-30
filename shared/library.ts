/** Texts of the Reading page: schema, word segmentation (same rules on the server and in the browser) and validation. */
import { z } from "zod";

export const LIBRARY_LEVELS = ["c1plus", "c2", "expert"] as const;
export type LibraryLevel = (typeof LIBRARY_LEVELS)[number];
export const LIBRARY_LEVEL_LABEL: Record<LibraryLevel, string> = { c1plus: "C1+", c2: "C2", expert: "Expert" };

export const GlossSchema = z.object({ form: z.string().min(1), fr: z.string().min(1), sense: z.string().min(1) }).strict();
export type Gloss = z.infer<typeof GlossSchema>;

export const LibraryTextSchema = z
  .object({
    id: z.string().regex(/^lib_[a-z0-9_]+$/),
    level: z.enum(LIBRARY_LEVELS),
    topic: z.string().min(1),
    title: z.string().min(1),
    paragraphs: z.array(z.string().min(1)).min(2),
    /** Hard words and expressions, exactly as they appear in the text, with the sense they have there. */
    glosses: z.array(GlossSchema).min(1),
  })
  .strict();
export type LibraryText = z.infer<typeof LibraryTextSchema>;
export const LibraryFileSchema = z.object({ texts: z.array(LibraryTextSchema) }).strict();

/** General senses of every word without a gloss of its own. */
export const LexiconSchema = z
  .object({ note: z.string(), names: z.array(z.string()), words: z.array(z.object({ base: z.string().min(1), fr: z.string().min(1), forms: z.array(z.string().min(1)).min(1) }).strict()) })
  .strict();
/** The different meanings of the hard words, whatever the text: French, with a short example. Words with a single meaning are left out. */
export const SensesSchema = z
  .object({
    note: z.string(),
    words: z.array(
      z.object({ base: z.string().min(1), forms: z.array(z.string().min(1)).min(1), senses: z.array(z.object({ fr: z.string().min(1), example: z.string().min(1) }).strict()).min(2) }).strict(),
    ),
  })
  .strict();
export interface Meanings {
  base: string;
  senses: Array<{ fr: string; example: string }>;
}
export interface LexiconWord {
  base: string;
  fr: string;
}
export interface Lexicon {
  words: Map<string, LexiconWord>;
  names: Set<string>;
}

const LETTER = /\p{L}/u;
const WORD = /\p{L}+(?:['’]\p{L}+)*/gu;

/** Key of a word in the lexicon: lower case, straight apostrophe, no possessive. */
export function lexiconKeys(word: string): string[] {
  const w = word.toLowerCase().replace(/’/g, "'");
  return w.endsWith("'s") ? [w, w.slice(0, -2)] : [w];
}
export function lookUp(lexicon: Pick<Lexicon, "words">, word: string): LexiconWord | null {
  for (const k of lexiconKeys(word)) if (lexicon.words.has(k)) return lexicon.words.get(k)!;
  return null;
}

export interface Segment {
  text: string;
  start: number;
  /** Index in the glosses of the text. */
  gloss?: number;
  /** A plain word, looked up in the lexicon. */
  word?: boolean;
}

/** Cuts a passage into glossed expressions (the longest wins), plain words, and the characters in between. */
export function segment(text: string, glosses: Array<Pick<Gloss, "form">>): Segment[] {
  const low = text.toLowerCase();
  const owner = new Map<number, { end: number; gloss: number }>();
  const taken = new Array<boolean>(text.length).fill(false);
  const order = glosses.map((g, i) => ({ form: g.form.toLowerCase(), i })).sort((a, b) => b.form.length - a.form.length || a.i - b.i);
  for (const { form, i } of order)
    for (let at = low.indexOf(form); at >= 0; at = low.indexOf(form, at + 1)) {
      const end = at + form.length;
      if (LETTER.test(text[at - 1] ?? "") || LETTER.test(text[end] ?? "") || taken.slice(at, end).some(Boolean)) continue;
      taken.fill(true, at, end);
      owner.set(at, { end, gloss: i });
    }
  const out: Segment[] = [];
  const plain = (from: number, to: number) => {
    let at = from;
    for (const m of text.slice(from, to).matchAll(WORD)) {
      const start = from + m.index;
      if (start > at) out.push({ text: text.slice(at, start), start: at });
      out.push({ text: m[0], start, word: true });
      at = start + m[0].length;
    }
    if (at < to) out.push({ text: text.slice(at, to), start: at });
  };
  let at = 0;
  for (const [start, { end, gloss }] of [...owner].sort((a, b) => a[0] - b[0])) {
    plain(at, start);
    out.push({ text: text.slice(start, end), start, gloss });
    at = end;
  }
  plain(at, text.length);
  return out;
}

/** The sentence around a position. */
export function sentenceAt(text: string, position: number): string {
  let from = 0;
  for (const m of text.matchAll(/[.!?]["”’)]*\s+(?=["“‘(]?\p{Lu})/gu)) {
    const end = m.index + m[0].length;
    // Titles and initials do not end a sentence.
    if (/\b(?:Mr|Mrs|Dr|St|Sr|[A-Z])\.\s+$/.test(text.slice(0, end))) continue;
    if (end > position) return text.slice(from, end).trim();
    from = end;
  }
  return text.slice(from).trim();
}

export const wordCount = (t: Pick<LibraryText, "paragraphs">) => t.paragraphs.join(" ").split(/\s+/).filter(Boolean).length;

/** Every gloss must be in its text and every other word must be in the lexicon, so that no click stays without an answer. */
export function checkText(t: LibraryText, lexicon: Lexicon): string[] {
  const problems: string[] = [];
  const used = new Set<number>();
  const missing = new Set<string>();
  for (const p of [t.title, ...t.paragraphs])
    for (const s of segment(p, t.glosses)) {
      if (s.gloss != null) used.add(s.gloss);
      else if (s.word && !lookUp(lexicon, s.text) && !lexiconKeys(s.text).some((k) => lexicon.names.has(k))) missing.add(s.text);
    }
  t.glosses.forEach((g, i) => used.has(i) || problems.push(`gloss "${g.form}" is not in the text`));
  if (missing.size) problems.push(`no translation for: ${[...missing].join(", ")}`);
  return problems;
}
