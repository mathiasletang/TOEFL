import { deriveCtw, countWords } from "./ctw";
import { countSyllables } from "./syllables";
import { sentenceFromOrder } from "./scoring";
import { ANNOTATED_TAG, DIFFICULTIES, ExerciseSchema, EXPERT_TAG, HARD_TAG, LISTENING_ONLY_TRAPS, TRAP_TASKS, TASK_SECTION, basDistractor, isAnnotated, isExpert, isHard, mcqQuestionsOf, type Exercise, type McqQuestion } from "./schema";

export interface Issue {
  id: string;
  file?: string;
  level: "error" | "warning";
  message: string;
}

export interface ValidationReport {
  exercises: Exercise[];
  errors: Issue[];
  warnings: Issue[];
}

export function validateExercises(raw: Array<{ data: unknown; file?: string }>): ValidationReport {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const exercises: Exercise[] = [];
  const seen = new Map<string, string | undefined>();

  for (const { data, file } of raw) {
    const rid = (data as { id?: string })?.id ?? "(missing id)";
    const parsed = ExerciseSchema.safeParse(data);
    if (!parsed.success) {
      for (const iss of parsed.error.issues)
        errors.push({ id: rid, file, level: "error", message: `${iss.path.join(".") || "(root)"}: ${iss.message}` });
      continue;
    }
    const ex = parsed.data;
    if (seen.has(ex.id)) {
      errors.push({ id: ex.id, file, level: "error", message: `Duplicate id (also in ${seen.get(ex.id) ?? "?"})` });
      continue;
    }
    seen.set(ex.id, file);
    const before = errors.length;
    const err = (message: string) => errors.push({ id: ex.id, file, level: "error", message });
    const warn = (message: string) => warnings.push({ id: ex.id, file, level: "warning", message });
    checkExercise(ex, err, warn);
    if (errors.length === before) exercises.push(ex);
  }
  return { exercises, errors, warnings };
}

function checkQuestions(qs: McqQuestion[], err: (m: string) => void, passage?: string) {
  const ids = new Set<string>();
  for (const q of qs) {
    if (ids.has(q.id)) err(`Duplicate question id ${q.id}`);
    ids.add(q.id);
    if (q.answer_index < 0 || q.answer_index >= q.options.length)
      err(`${q.id}: answer_index ${q.answer_index} out of range (0–${q.options.length - 1})`);
    const norm = q.options.map((o) => o.trim().toLowerCase());
    if (new Set(norm).size !== norm.length) err(`${q.id}: duplicate options`);
    if (q.skill === "vocabulary" && passage !== undefined) {
      if (!q.highlight) err(`${q.id}: vocabulary question needs a 'highlight' word`);
      else if (passage && !passage.toLowerCase().includes(q.highlight.toLowerCase()))
        err(`${q.id}: highlighted word "${q.highlight}" not found in passage`);
    }
  }
}

/** Lower-case, unify quotes and dashes, collapse spaces — so a quoted phrase matches the source text. */
function normText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Traps and reasoning: each distractor's trap with a one-line why, the answer's slot empty, no trap twice
 * in a question, Listening-only traps only in Listening, and reasoning quotes taken from the text or script.
 * A "hard" exercise must annotate every question.
 */
function checkTraps(ex: Exercise, source: string, err: (m: string) => void) {
  const qs = mcqQuestionsOf(ex);
  const hard = isHard(ex);
  const annotated = isAnnotated(ex);
  const tag = hard ? HARD_TAG : isExpert(ex) ? EXPERT_TAG : ANNOTATED_TAG;
  if (hard && DIFFICULTIES.indexOf(ex.difficulty) < DIFFICULTIES.indexOf("C1")) err(`a "${HARD_TAG}" exercise must be C1 or above; use "${ANNOTATED_TAG}" below`);
  if (hard && !(TRAP_TASKS as readonly string[]).includes(ex.task_type) && ex.task_type !== "complete_the_words")
    err(`only Complete the Words, multiple-choice Reading and Listening exercises and Build a Sentence can be tagged "${HARD_TAG}"`);
  const src = normText(source);
  for (const q of qs) {
    const label = ex.task_type === "listen_choose_response" ? "question" : q.id;
    if (annotated && !q.traps) err(`${label}: a "${tag}" exercise needs a trap and a why for every distractor`);
    if (annotated && !q.reasoning) err(`${label}: a "${tag}" exercise needs the reasoning of the answer`);
    if (q.traps) {
      const seen = new Set<string>();
      q.traps.forEach((t, i) => {
        if (i === q.answer_index) {
          if (t) err(`${label}: the answer (option ${i + 1}) cannot carry a trap; put null`);
          return;
        }
        if (!t) return err(`${label}: distractor ${i + 1} has no trap`);
        if (seen.has(t.trap)) err(`${label}: two distractors use the same trap "${t.trap}"`);
        seen.add(t.trap);
        if (ex.section !== "listening" && LISTENING_ONLY_TRAPS.includes(t.trap)) err(`${label}: trap "${t.trap}" is for Listening only`);
      });
    }
    for (const r of q.reasoning ?? []) if (!src.includes(normText(r.quote).replace(/^["']|["']$/g, ""))) err(`${label}: reasoning quote not found in the text or script: "${r.quote}"`);
  }
}

function audioText(ex: { audio: Array<{ text: string }> }): string {
  return ex.audio.map((s) => s.text).join(" ");
}

/** The text the reasoning may quote: passage, stimulus or audio script. */
function sourceText(ex: Exercise): string {
  switch (ex.task_type) {
    case "read_academic_passage":
      return ex.passage;
    case "read_in_daily_life": {
      const s = ex.stimulus;
      return [s.title, s.body, ...(s.messages ?? []).map((m) => m.text), ...(s.table?.rows.flat() ?? []), ...(s.table?.columns ?? []), s.footer, ...s.meta.map((m) => `${m.label} ${m.value}`)].filter(Boolean).join(" ");
    }
    case "listen_choose_response":
    case "conversation":
    case "announcement":
    case "academic_talk":
      return audioText(ex);
    default:
      return "";
  }
}

/** Longer format of the Expert space, per task; the regular limits (the test's format) are in checkExercise. */
const EXPERT_LIMITS = {
  complete_the_words: { words: [100, 160] },
  read_in_daily_life: { words: [160, 320], questions: 4 },
  read_academic_passage: { words: [350, 520], questions: 6 },
  conversation: { words: [240, 420], questions: 4 },
  announcement: { words: [120, 200], questions: 4 },
  academic_talk: { words: [380, 580], questions: 6 },
  write_an_email: { seconds: 900 },
  academic_discussion: { seconds: 1200, exemplarWords: 200 },
  take_an_interview: { seconds: 60 },
  listen_and_repeat: { window: [8, 20] },
  build_a_sentence: { chunks: 12, distractors: 3 },
} as const;

/** Format of an Expert exercise (the checks shared with the regular format stay in checkExercise). */
function checkExpertFormat(ex: Exercise, err: (m: string) => void) {
  const words = (text: string, [min, max]: readonly [number, number], what: string) => {
    const n = countWords(text);
    if (n < min || n > max) err(`${what} has ${n} words (Expert: ${min}–${max})`);
  };
  const questions = (n: number, want: number) => n !== want && err(`has ${n} questions (Expert: ${want})`);
  if (isHard(ex)) err(`use either "${EXPERT_TAG}" or "${HARD_TAG}", not both`);
  switch (ex.task_type) {
    case "complete_the_words":
      if (ex.gap_count !== 20) err("an Expert paragraph needs gap_count 20");
      return words(ex.passage, EXPERT_LIMITS.complete_the_words.words, "passage");
    case "read_in_daily_life":
      questions(ex.questions.length, EXPERT_LIMITS.read_in_daily_life.questions);
      return words(sourceText(ex), EXPERT_LIMITS.read_in_daily_life.words, "stimulus");
    case "read_academic_passage":
      questions(ex.questions.length, EXPERT_LIMITS.read_academic_passage.questions);
      return words(ex.passage, EXPERT_LIMITS.read_academic_passage.words, "passage");
    case "conversation":
    case "announcement":
    case "academic_talk":
      questions(ex.questions.length, EXPERT_LIMITS[ex.task_type].questions);
      return words(audioText(ex), EXPERT_LIMITS[ex.task_type].words, "script");
    default:
      return;
  }
}

/** Number of questions of a regular set, as in the test. */
function checkRegularCount(ex: Exercise, err: (m: string) => void) {
  const n = "questions" in ex ? ex.questions.length : 0;
  if (ex.task_type === "read_in_daily_life" && n > 3) err(`has ${n} questions (ETS: 2–3)`);
  if (ex.task_type === "read_academic_passage" && n !== 5) err(`has ${n} questions (ETS: 5)`);
  if ((ex.task_type === "conversation" || ex.task_type === "announcement") && n !== 2) err(`has ${n} questions (ETS: 2)`);
  if (ex.task_type === "academic_talk" && n !== 4) err(`has ${n} questions (ETS: 4)`);
  if (ex.task_type === "complete_the_words" && ex.gap_count === 20) err("20 gaps are for the Expert space only");
  if (ex.task_type === "write_an_email" && ex.requirements.length > 4) err(`has ${ex.requirements.length} requirements (at most 4)`);
  if (ex.task_type === "build_a_sentence" && ex.distractors.length > 2) err("at most 2 distractors");
}

function checkExercise(ex: Exercise, err: (m: string) => void, warn: (m: string) => void) {
  if (TASK_SECTION[ex.task_type] !== ex.section) err(`section "${ex.section}" does not match task type ${ex.task_type}`);
  if (ex.drill_seconds != null && (ex.drill_seconds < 20 || ex.drill_seconds > 1800))
    err(`drill_seconds ${ex.drill_seconds} outside 20–1800`);

  checkTraps(ex, sourceText(ex), err);
  const expert = isExpert(ex);
  if (expert) checkExpertFormat(ex, err);
  else checkRegularCount(ex, err);

  switch (ex.task_type) {
    case "complete_the_words": {
      const d = deriveCtw(ex.passage, ex.gap_count);
      d.problems.forEach(err);
      if (ex.passage.includes("\n")) err("Complete the Words passage must be a single paragraph");
      if (!expert && (d.wordCount < 70 || d.wordCount > 100)) err(`passage has ${d.wordCount} words (ETS: about 70–100)`);
      if (countWords(d.firstSentence) < 6) warn("first (intact) sentence is very short");
      break;
    }
    case "read_in_daily_life": {
      const s = ex.stimulus;
      if (!s.body && !s.messages?.length && !s.table) err("stimulus needs body, messages or table");
      if (s.table) s.table.rows.forEach((r, i) => r.length !== s.table!.columns.length && err(`table row ${i} has ${r.length} cells, expected ${s.table!.columns.length}`));
      const text = [s.title, s.body, ...(s.messages ?? []).map((m) => m.text), ...(s.table?.rows.flat() ?? []), s.footer, ...s.meta.map((m) => m.value)].filter(Boolean).join(" ");
      const wc = countWords(text);
      if (expert) break;
      if (wc < 15 || wc > 170) err(`stimulus has ${wc} words (ETS: about 15–150)`);
      else if (wc > 150) warn(`stimulus has ${wc} words (ETS: about 15–150)`);
      checkQuestions(ex.questions, err, text);
      break;
    }
    case "read_academic_passage": {
      const wc = countWords(ex.passage);
      if (expert) break;
      if (wc < 150 || wc > 300) err(`passage has ${wc} words (ETS: about 200)`);
      else if (wc < 170 || wc > 260) warn(`passage has ${wc} words (ETS: about 200)`);
      checkQuestions(ex.questions, err, ex.passage);
      break;
    }
    case "listen_choose_response": {
      if (ex.answer_index < 0 || ex.answer_index > 3) err(`answer_index ${ex.answer_index} out of range`);
      const norm = ex.options.map((o) => o.trim().toLowerCase());
      if (new Set(norm).size !== 4) err("duplicate options");
      const wc = countWords(audioText(ex));
      if (wc > (expert ? 60 : 30)) warn(`prompt has ${wc} words — a single utterance is expected`);
      break;
    }
    case "conversation": {
      const speakers = new Set(ex.audio.map((s) => s.speaker));
      if (speakers.size !== 2) err(`conversation must have exactly 2 speakers (found ${speakers.size})`);
      if (ex.audio.length < 4) err("conversation script too short (need at least 4 turns)");
      for (let i = 1; i < ex.audio.length; i++)
        if (ex.audio[i]!.speaker === ex.audio[i - 1]!.speaker) warn(`turns ${i} and ${i + 1} have the same speaker`);
      checkQuestions(ex.questions, err);
      break;
    }
    case "announcement": {
      const wc = countWords(audioText(ex));
      if (expert) break;
      if (wc < 35 || wc > 100) err(`announcement has ${wc} words (ETS: about 40–85)`);
      else if (wc < 40 || wc > 85) warn(`announcement has ${wc} words (ETS: about 40–85)`);
      checkQuestions(ex.questions, err);
      break;
    }
    case "academic_talk": {
      const wc = countWords(audioText(ex));
      if (expert) break;
      if (wc < 90 || wc > 280) err(`talk has ${wc} words (ETS: about 100–250)`);
      else if (wc < 100 || wc > 250) warn(`talk has ${wc} words (ETS: about 100–250)`);
      checkQuestions(ex.questions, err);
      break;
    }
    case "listen_and_repeat": {
      ex.items.forEach((it, i) => {
        if (it.index !== i + 1) err(`item ${i + 1} has index ${it.index}`);
        const [min, max] = expert ? EXPERT_LIMITS.listen_and_repeat.window : [8, 12];
        if (it.response_seconds < min || it.response_seconds > max)
          err(`item ${it.index}: response window ${it.response_seconds}s outside ${expert ? "Expert" : "ETS"} range ${min}–${max} s`);
      });
      const syl = ex.items.map((it) => countSyllables(it.text));
      for (let i = 1; i < syl.length; i++)
        if (syl[i]! < syl[i - 1]! - 1) err(`item ${i + 1} (${syl[i]} syllables) is shorter than item ${i} (${syl[i - 1]})`);
      for (let i = 1; i < ex.items.length; i++)
        if (ex.items[i]!.response_seconds < ex.items[i - 1]!.response_seconds)
          err(`item ${i + 1} has a shorter response window than item ${i}`);
      if (syl[6]! > (expert ? 48 : 32)) warn(`last item has ${syl[6]} syllables (research prototype range ≈ 6–29)`);
      if (syl[0]! > (expert ? 20 : 10)) warn(`first item has ${syl[0]} syllables (expected a very short opener)`);
      break;
    }
    case "take_an_interview": {
      const want = expert ? EXPERT_LIMITS.take_an_interview.seconds : 45;
      if (ex.response_seconds !== want) err(`response_seconds must be ${want} (${expert ? "Expert" : "ETS"}), got ${ex.response_seconds}`);
      ex.questions.forEach((q, i) => q.index !== i + 1 && err(`question ${i + 1} has index ${q.index}`));
      const order = ["personal_experience", "preference", "general_opinion", "policy_opinion"];
      ex.questions.forEach((q, i) => q.level !== order[i] && warn(`question ${i + 1} level ${q.level}; expected progression ${order.join(" → ")}`));
      break;
    }
    case "build_a_sentence": {
      const slots = ex.frame.filter((f) => f === null).length;
      if (slots !== ex.answer.length) err(`frame has ${slots} slots but answer has ${ex.answer.length} chunks`);
      const maxChunks = expert ? EXPERT_LIMITS.build_a_sentence.chunks : 9;
      if (ex.answer.length + ex.distractors.length > maxChunks) err(`too many chunks (max ${maxChunks} including distractors)`);
      const annotated = isAnnotated(ex);
      const tag = expert ? EXPERT_TAG : isHard(ex) ? HARD_TAG : ANNOTATED_TAG;
      const key = (a: string[]) => [...a].sort().join("\u0000");
      for (const alt of ex.alternatives) {
        if (key(alt) !== key(ex.answer)) err(`alternative [${alt.join(" | ")}] is not a permutation of the answer chunks`);
        if (alt.every((c, i) => c === ex.answer[i])) err("alternative duplicates the main answer");
      }
      const ds = ex.distractors.map(basDistractor);
      for (const d of ds) if (ex.answer.includes(d.text)) err(`distractor "${d.text}" is also an answer chunk`);
      if (new Set(ds.map((d) => d.text)).size !== ds.length) err("two distractors have the same text");
      // Grammar traps: on a "hard" item every distractor names its trap and why; no trap twice; the explanation is the rule in one sentence.
      const seen = new Set<string>();
      for (const d of ds) {
        if (annotated && (!d.trap || !d.why)) err(`distractor "${d.text}": a "${tag}" item needs a trap and a why for every distractor`);
        if (d.trap && seen.has(d.trap)) err(`two distractors use the same trap "${d.trap}"`);
        if (d.trap) seen.add(d.trap);
      }
      if (annotated && ds.length === 0) err(`a "${tag}" item needs at least one distractor`);
      if (annotated && (ex.explanation.trim().match(/[.!?](\s|$)/g) ?? []).length > 1) err(`a "${tag}" item's explanation gives the rule in one sentence`);
      const rebuilt = sentenceFromOrder(ex.frame, ex.answer);
      if (rebuilt !== ex.full_response.trim())
        err(`frame + answer gives "${rebuilt}" but full_response is "${ex.full_response}"`);
      for (const alt of ex.alternatives) {
        const s = sentenceFromOrder(ex.frame, alt);
        if (s === rebuilt) err("alternative produces the same sentence as the answer");
      }
      break;
    }
    case "write_an_email": {
      const want = expert ? EXPERT_LIMITS.write_an_email.seconds : 420;
      if (ex.time_limit_seconds !== want) err(`time_limit_seconds must be ${want}, got ${ex.time_limit_seconds}`);
      if (countWords(ex.exemplar) < 80) warn("exemplar is short for a high-band email");
      break;
    }
    case "academic_discussion": {
      const want = expert ? EXPERT_LIMITS.academic_discussion.seconds : 600;
      if (ex.time_limit_seconds !== want) err(`time_limit_seconds must be ${want}, got ${ex.time_limit_seconds}`);
      const wc = countWords(ex.exemplar);
      if (wc < 100) err(`exemplar has ${wc} words; ETS says an effective response has at least 100`);
      else if (expert && wc < EXPERT_LIMITS.academic_discussion.exemplarWords) err(`exemplar has ${wc} words (Expert: at least ${EXPERT_LIMITS.academic_discussion.exemplarWords})`);
      break;
    }
  }
}
