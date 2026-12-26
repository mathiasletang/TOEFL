import { z } from "zod";

export const SECTIONS = ["reading", "listening", "writing", "speaking"] as const;
export type Section = (typeof SECTIONS)[number];

export const TASK_TYPES = [
  "complete_the_words",
  "read_in_daily_life",
  "read_academic_passage",
  "listen_choose_response",
  "conversation",
  "announcement",
  "academic_talk",
  "listen_and_repeat",
  "take_an_interview",
  "build_a_sentence",
  "write_an_email",
  "academic_discussion",
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_SECTION: Record<TaskType, Section> = {
  complete_the_words: "reading",
  read_in_daily_life: "reading",
  read_academic_passage: "reading",
  listen_choose_response: "listening",
  conversation: "listening",
  announcement: "listening",
  academic_talk: "listening",
  listen_and_repeat: "speaking",
  take_an_interview: "speaking",
  build_a_sentence: "writing",
  write_an_email: "writing",
  academic_discussion: "writing",
};

export const TASK_LABEL: Record<TaskType, string> = {
  complete_the_words: "Complete the Words",
  read_in_daily_life: "Read in Daily Life",
  read_academic_passage: "Read an Academic Passage",
  listen_choose_response: "Listen and Choose a Response",
  conversation: "Listen to a Conversation",
  announcement: "Listen to an Announcement",
  academic_talk: "Listen to an Academic Talk",
  listen_and_repeat: "Listen and Repeat",
  take_an_interview: "Take an Interview",
  build_a_sentence: "Build a Sentence",
  write_an_email: "Write an Email",
  academic_discussion: "Write for an Academic Discussion",
};

export const DIFFICULTIES = ["A1", "A2", "B1", "B2", "B2-C1", "C1", "C1-C2", "C2"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Default Rasch difficulty (logits) per CEFR label — an author estimate, not a calibrated value. */
export const DEFAULT_B: Record<Difficulty, number> = {
  A1: -2.5,
  A2: -2.0,
  B1: -1.0,
  B2: -0.25,
  "B2-C1": 0.5,
  C1: 1.0,
  "C1-C2": 1.6,
  C2: 2.2,
};

export const SOURCE_TYPES = ["ets_official", "ets_format_synthetic", "app_generated_reviewed"] as const;

export const QUESTION_SKILLS = [
  "purpose",
  "main_idea",
  "detail",
  "inference",
  "vocabulary",
  "rhetorical_function",
  "organization",
  "reference",
  "speaker_intent",
  "next_action",
  "pragmatic_response",
  "attitude",
] as const;
export type QuestionSkill = (typeof QUESTION_SKILLS)[number];

export const BAS_PATTERNS = [
  "embedded_questions",
  "noun_complement_clauses",
  "relative_clauses",
  "verb_complement_patterns",
  "modals_and_tense",
  "conditionals",
  "passives",
  "comparatives",
  "coordination_and_subordination",
] as const;
export type BasPattern = (typeof BAS_PATTERNS)[number];

const id = z.string().regex(/^[a-z][a-z0-9_]*$/, "ids must be lowercase snake_case");
const nonEmpty = z.string().trim().min(1);

/** Distractor traps of multiple-choice questions (internal taxonomy, not an ETS classification). */
export const MCQ_TRAP_TYPES = [
  "word_echo",
  "true_but_irrelevant",
  "too_extreme",
  "reversal",
  "partial_scope",
  "outside_knowledge",
  "wrong_referent",
  "distorted_detail",
  "wrong_attribution",
  "time_shift",
  "literal_not_intent",
  "superseded_info",
] as const;
/**
 * Grammar traps of Build a Sentence distractors: errors typical of French speakers writing English
 * (internal taxonomy, not an ETS classification).
 */
export const GRAMMAR_TRAP_TYPES = [
  "embedded_inversion",
  "negative_inversion_missing",
  "verb_complement_calque",
  "preposition_calque",
  "tense_since_for",
  "perfect_with_past_marker",
  "future_in_time_clause",
  "mixed_conditional_error",
  "article_generic",
  "uncountable_plural",
  "relative_pronoun",
  "comparative_form",
  "word_order",
  "quantifier",
  "gerund_infinitive_meaning",
  "subjunctive_mandative",
  "reported_speech",
  "cleft_emphasis",
] as const;
export type GrammarTrapType = (typeof GRAMMAR_TRAP_TYPES)[number];
/** Every trap, multiple-choice and grammar: they share one error profile. */
export const TRAP_TYPES = [...MCQ_TRAP_TYPES, ...GRAMMAR_TRAP_TYPES] as const;
export type TrapType = (typeof TRAP_TYPES)[number];
/** Traps that only make sense for spoken input. */
export const LISTENING_ONLY_TRAPS: TrapType[] = ["literal_not_intent", "superseded_info"];
export const TRAP_LABELS: Record<TrapType, string> = {
  word_echo: "Word echo",
  true_but_irrelevant: "True but irrelevant",
  too_extreme: "Too extreme",
  reversal: "Reversal",
  partial_scope: "Partial scope",
  outside_knowledge: "Outside knowledge",
  wrong_referent: "Wrong referent",
  distorted_detail: "Distorted detail",
  wrong_attribution: "Wrong attribution",
  time_shift: "Time shift",
  literal_not_intent: "Literal, not intent",
  superseded_info: "Superseded information",
  embedded_inversion: "Inversion in an indirect question",
  negative_inversion_missing: "Missing inversion after a negative",
  verb_complement_calque: "Verb pattern calque",
  preposition_calque: "Preposition calque",
  tense_since_for: "Tense with since / for",
  perfect_with_past_marker: "Present perfect with a past marker",
  future_in_time_clause: "Future in a time clause",
  mixed_conditional_error: "Conditional form",
  article_generic: "Article with a general noun",
  uncountable_plural: "Uncountable noun made plural",
  relative_pronoun: "Relative pronoun",
  comparative_form: "Comparative form",
  word_order: "Word order",
  quantifier: "Quantifier",
  gerund_infinitive_meaning: "Gerund or infinitive",
  subjunctive_mandative: "Mandative subjunctive",
  reported_speech: "Reported speech",
  cleft_emphasis: "Cleft sentence",
};
export const TRAP_HINTS: Record<TrapType, string> = {
  word_echo: "reuses words from the text with another meaning",
  true_but_irrelevant: "true according to the text, but does not answer the question",
  too_extreme: "always, only, entirely — where the text is nuanced",
  reversal: "cause and effect swapped, or a negation turned around",
  partial_scope: "covers only part of the text",
  outside_knowledge: "true in the real world, but not said in the text",
  wrong_referent: "wrong antecedent for it, this or they",
  distorted_detail: "a number, date or actor swapped",
  wrong_attribution: "a view given to the wrong person",
  time_shift: "was true before, no longer is",
  literal_not_intent: "answers the words, not the intention",
  superseded_info: "information the speaker corrected later",
  embedded_inversion: "question word order inside an indirect question (she asked what did I find)",
  negative_inversion_missing: "no auxiliary before the subject after Rarely, Not only, Hardly, Only then, Little",
  verb_complement_calque: "verb pattern copied from French (suggest him to, make him to, avoid to do)",
  preposition_calque: "preposition copied from French (depend of, discuss about, explain me)",
  tense_since_for: "present instead of present perfect with since or for",
  perfect_with_past_marker: "present perfect with yesterday, ago or a past date",
  future_in_time_clause: "will after when, as soon as, until or before",
  mixed_conditional_error: "would or will in the if-clause",
  article_generic: "the before a noun used in a general sense (the society, the nature)",
  uncountable_plural: "plural or a/an with an uncountable noun (informations, an advice)",
  relative_pronoun: "which for a person, what as a relative, misplaced whose or preposition",
  comparative_form: "more easy, as … than, a broken the more … the more",
  word_order: "adverb between the verb and its object, enough before the adjective",
  quantifier: "most of + noun without the, each or every with a plural",
  gerund_infinitive_meaning: "stop to vs stop doing, remember to vs remembering, used to vs be used to doing",
  subjunctive_mandative: "suggest, insist, essential that + he goes instead of he go",
  reported_speech: "say and tell confused, or the tense not shifted back",
  cleft_emphasis: "What I need is… or It was X that… built wrongly",
};
/** Exercises tagged with this are "hard": C1 or above, and every option must carry its trap or its reasoning. */
export const HARD_TAG = "hard";
/** Same annotations as "hard" (traps, reasoning) on an exercise rated below C1. */
export const ANNOTATED_TAG = "annotated";
/**
 * Exercises tagged with this form the Expert space of each section: longer and harder than the test on purpose.
 * They are chosen by hand only — never drawn by simulations, the daily plan or Focus, and left out of the projected bands.
 */
export const EXPERT_TAG = "expert";
/** Task types with multiple-choice questions. */
export const MCQ_TASKS = ["read_in_daily_life", "read_academic_passage", "listen_choose_response", "conversation", "announcement", "academic_talk"] as const;
/** Task types whose distractors carry traps, the only ones that can be "hard". */
export const TRAP_TASKS = [...MCQ_TASKS, "build_a_sentence"] as const;

/** Why a distractor is wrong. `null` at the answer's position. */
const TrapNoteSchema = z.object({ trap: z.enum(MCQ_TRAP_TYPES), why: z.string().trim().min(1) });
/** One step of the deduction toward the answer, with the words of the text or script it uses. */
const ReasoningStepSchema = z.object({ quote: z.string().trim().min(1), step: z.string().trim().min(1) });
const trapFields = {
  /** One entry per option, aligned with `options`; the answer's entry is null. Required for "hard" exercises. */
  traps: z.array(TrapNoteSchema.nullable()).length(4).optional(),
  /** 1–3 steps from the text to the answer. Required for "hard" exercises. */
  reasoning: z.array(ReasoningStepSchema).min(1).max(3).optional(),
};
export type TrapNote = z.infer<typeof TrapNoteSchema>;
export type ReasoningStep = z.infer<typeof ReasoningStepSchema>;

export const McqQuestionSchema = z.object({
  id: id,
  stem: nonEmpty,
  options: z.array(nonEmpty).length(4),
  answer_index: z.number().int(),
  skill: z.enum(QUESTION_SKILLS),
  explanation: nonEmpty,
  /** Optional per-question Rasch difficulty override (logits, author estimate). */
  b: z.number().min(-3).max(3).optional(),
  /** Word or phrase to highlight in the passage (vocabulary questions). */
  highlight: z.string().optional(),
  ...trapFields,
});
export type McqQuestion = z.infer<typeof McqQuestionSchema>;

export const AudioSegmentSchema = z.object({
  speaker: nonEmpty,
  /** Speaker role used for voice selection: "female" | "male" | "neutral". */
  voice: z.enum(["female", "male", "neutral"]).default("neutral"),
  text: nonEmpty,
});
export type AudioSegment = z.infer<typeof AudioSegmentSchema>;

const base = {
  id: id,
  difficulty: z.enum(DIFFICULTIES),
  source_type: z.enum(SOURCE_TYPES),
  source_reference: z.string().nullable().default(null),
  tags: z.array(z.string()).default([]),
  /** Optional exercise-level Rasch difficulty (logits). Defaults from `difficulty`. */
  b: z.number().min(-3).max(3).optional(),
  /** Optional drill time limit override in seconds (internal training pace). */
  drill_seconds: z.number().int().positive().optional(),
};

export const CompleteTheWordsSchema = z.object({
  ...base,
  section: z.literal("reading"),
  task_type: z.literal("complete_the_words"),
  topic: nonEmpty,
  /** The full original paragraph. Gaps are derived deterministically (see shared/ctw.ts). */
  passage: nonEmpty,
  /** Number of gaps: 10 as in the test; an Expert paragraph may ask for 20. */
  gap_count: z.union([z.literal(10), z.literal(20)]).optional(),
});

const DailyStimulusSchema = z.object({
  format: z.enum([
    "notice",
    "email",
    "text_messages",
    "schedule",
    "menu",
    "form",
    "webpage",
    "advertisement",
    "invoice",
    "social_post",
    "memo",
  ]),
  title: z.string().optional(),
  meta: z.array(z.object({ label: nonEmpty, value: nonEmpty })).default([]),
  body: z.string().optional(),
  messages: z.array(z.object({ sender: nonEmpty, time: z.string().optional(), text: nonEmpty })).optional(),
  table: z.object({ columns: z.array(nonEmpty).min(2), rows: z.array(z.array(z.string())).min(1) }).optional(),
  footer: z.string().optional(),
});

export const ReadInDailyLifeSchema = z.object({
  ...base,
  section: z.literal("reading"),
  task_type: z.literal("read_in_daily_life"),
  stimulus: DailyStimulusSchema,
  questions: z.array(McqQuestionSchema).min(2).max(4), // 2–3, or 4 in the Expert space (see validate.ts)
});

export const ReadAcademicPassageSchema = z.object({
  ...base,
  section: z.literal("reading"),
  task_type: z.literal("read_academic_passage"),
  title: nonEmpty,
  discipline: nonEmpty,
  /** Paragraphs separated by a blank line. */
  passage: nonEmpty,
  questions: z.array(McqQuestionSchema).min(5).max(6), // 5, or 6 in the Expert space
});

export const ListenChooseResponseSchema = z.object({
  ...base,
  section: z.literal("listening"),
  task_type: z.literal("listen_choose_response"),
  audio: z.array(AudioSegmentSchema).length(1),
  options: z.array(nonEmpty).length(4),
  answer_index: z.number().int(),
  skill: z.enum(QUESTION_SKILLS),
  explanation: nonEmpty,
  ...trapFields,
});

const listeningSetBase = {
  ...base,
  section: z.literal("listening"),
  /** Context line shown on screen (ETS shows a picture/context, never the transcript). */
  context: nonEmpty,
  audio: z.array(AudioSegmentSchema).min(1),
};

export const ConversationSchema = z.object({
  ...listeningSetBase,
  task_type: z.literal("conversation"),
  questions: z.array(McqQuestionSchema).min(2).max(4), // 2, or 4 in the Expert space
});
export const AnnouncementSchema = z.object({
  ...listeningSetBase,
  task_type: z.literal("announcement"),
  questions: z.array(McqQuestionSchema).min(2).max(4), // 2, or 4 in the Expert space
});
export const AcademicTalkSchema = z.object({
  ...listeningSetBase,
  task_type: z.literal("academic_talk"),
  title: nonEmpty,
  questions: z.array(McqQuestionSchema).min(4).max(6), // 4, or 6 in the Expert space
});

export const ListenAndRepeatSchema = z.object({
  ...base,
  section: z.literal("speaking"),
  task_type: z.literal("listen_and_repeat"),
  scenario: nonEmpty,
  speaker_voice: z.enum(["female", "male", "neutral"]).default("neutral"),
  items: z
    .array(z.object({ index: z.number().int(), text: nonEmpty, response_seconds: z.number().int() }))
    .length(7),
});

export const TakeAnInterviewSchema = z.object({
  ...base,
  section: z.literal("speaking"),
  task_type: z.literal("take_an_interview"),
  scenario: nonEmpty,
  interviewer_voice: z.enum(["female", "male", "neutral"]).default("neutral"),
  response_seconds: z.number().int(),
  questions: z
    .array(
      z.object({
        index: z.number().int(),
        prompt: nonEmpty,
        level: z.enum(["personal_experience", "preference", "general_opinion", "policy_opinion"]),
      }),
    )
    .length(4),
});

/** A Build a Sentence distractor: a plain chunk, or the chunk with its grammar trap and why it is wrong. */
const BasDistractorSchema = z.union([
  nonEmpty,
  z.object({ text: nonEmpty, trap: z.enum(GRAMMAR_TRAP_TYPES).optional(), why: z.string().trim().min(1).optional() }),
]);
export type BasDistractor = z.infer<typeof BasDistractorSchema>;
/** A distractor in one shape: `{ text, trap?, why? }`. */
export function basDistractor(d: BasDistractor): { text: string; trap?: GrammarTrapType; why?: string } {
  return typeof d === "string" ? { text: d } : d;
}

export const BuildASentenceSchema = z.object({
  ...base,
  section: z.literal("writing"),
  task_type: z.literal("build_a_sentence"),
  /** What the first speaker says (shown intact). */
  context: nonEmpty,
  /** Response frame: fixed strings and `null` for each slot to fill with one chunk. */
  frame: z.array(z.string().nullable()).min(2),
  /** Correct chunk sequence (one chunk per slot, in order). */
  answer: z.array(nonEmpty).min(3),
  /** Other fully acceptable orders (each must be a permutation of `answer`). */
  alternatives: z.array(z.array(nonEmpty)).default([]),
  /** A plain chunk, or `{ text, trap, why }` (trap and why required on a "hard" item). */
  distractors: z.array(BasDistractorSchema).max(3).default([]),
  /** Full reconstructed response; must equal frame + answer. */
  full_response: nonEmpty,
  pattern: z.enum(BAS_PATTERNS),
  explanation: nonEmpty,
});

export const WriteAnEmailSchema = z.object({
  ...base,
  section: z.literal("writing"),
  task_type: z.literal("write_an_email"),
  time_limit_seconds: z.number().int(),
  scenario: nonEmpty,
  recipient_name: nonEmpty,
  recipient_role: nonEmpty,
  subject: nonEmpty,
  requirements: z.array(nonEmpty).min(2).max(5),
  exemplar: nonEmpty,
  exemplar_label: nonEmpty,
});

export const AcademicDiscussionSchema = z.object({
  ...base,
  section: z.literal("writing"),
  task_type: z.literal("academic_discussion"),
  time_limit_seconds: z.number().int(),
  course: nonEmpty,
  professor: z.object({ name: nonEmpty, prompt: nonEmpty }),
  students: z.array(z.object({ name: nonEmpty, text: nonEmpty })).length(2),
  exemplar: nonEmpty,
  exemplar_label: nonEmpty,
});

export const ExerciseSchema = z.discriminatedUnion("task_type", [
  CompleteTheWordsSchema,
  ReadInDailyLifeSchema,
  ReadAcademicPassageSchema,
  ListenChooseResponseSchema,
  ConversationSchema,
  AnnouncementSchema,
  AcademicTalkSchema,
  ListenAndRepeatSchema,
  TakeAnInterviewSchema,
  BuildASentenceSchema,
  WriteAnEmailSchema,
  AcademicDiscussionSchema,
]);

export type Exercise = z.infer<typeof ExerciseSchema>;
export type ExerciseOf<T extends TaskType> = Extract<Exercise, { task_type: T }>;
export type CompleteTheWords = ExerciseOf<"complete_the_words">;
export type ReadInDailyLife = ExerciseOf<"read_in_daily_life">;
export type ReadAcademicPassage = ExerciseOf<"read_academic_passage">;
export type ListenChooseResponse = ExerciseOf<"listen_choose_response">;
export type Conversation = ExerciseOf<"conversation">;
export type Announcement = ExerciseOf<"announcement">;
export type AcademicTalk = ExerciseOf<"academic_talk">;
export type ListeningSet = Conversation | Announcement | AcademicTalk;
export type ListenAndRepeat = ExerciseOf<"listen_and_repeat">;
export type TakeAnInterview = ExerciseOf<"take_an_interview">;
export type BuildASentence = ExerciseOf<"build_a_sentence">;
export type WriteAnEmail = ExerciseOf<"write_an_email">;
export type AcademicDiscussion = ExerciseOf<"academic_discussion">;

export const ContentFileSchema = z.object({
  pack: z.object({
    id: id,
    description: nonEmpty,
    copyright_policy: nonEmpty,
  }),
  exercises: z.array(z.unknown()),
});

export const MCQ_SET_TYPES = [
  "read_in_daily_life",
  "read_academic_passage",
  "conversation",
  "announcement",
  "academic_talk",
] as const;

export function isMcqSet(
  ex: Exercise,
): ex is ReadInDailyLife | ReadAcademicPassage | Conversation | Announcement | AcademicTalk {
  return (MCQ_SET_TYPES as readonly string[]).includes(ex.task_type);
}

/** Number of scored items an exercise contributes. */
export function itemCount(ex: Exercise): number {
  switch (ex.task_type) {
    case "complete_the_words":
      return ex.gap_count ?? 10;
    case "listen_choose_response":
    case "build_a_sentence":
    case "write_an_email":
    case "academic_discussion":
      return 1;
    case "listen_and_repeat":
      return ex.items.length;
    case "take_an_interview":
      return ex.questions.length;
    default:
      return ex.questions.length;
  }
}

export function exerciseB(ex: Exercise): number {
  return ex.b ?? DEFAULT_B[ex.difficulty];
}

/** Exercise tagged "hard" (only multiple-choice tasks and Build a Sentence can be). */
export function isHard(ex: { tags?: string[] }): boolean {
  return (ex.tags ?? []).includes(HARD_TAG);
}
/** Exercise whose every question must carry traps and reasoning. */
export function isAnnotated(ex: { tags?: string[] }): boolean {
  return isHard(ex) || isExpert(ex) || (ex.tags ?? []).includes(ANNOTATED_TAG);
}
/** Exercise of the Expert space. */
export function isExpert(ex: { tags?: string[] }): boolean {
  return (ex.tags ?? []).includes(EXPERT_TAG);
}
/** The multiple-choice questions of an exercise, in one shape (Listen and Choose a Response has one, at top level). */
export function mcqQuestionsOf(ex: Exercise): Array<{ id: string; options: string[]; answer_index: number; traps?: Array<TrapNote | null>; reasoning?: ReasoningStep[] }> {
  if (ex.task_type === "listen_choose_response") return [{ id: "q1", options: ex.options, answer_index: ex.answer_index, traps: ex.traps, reasoning: ex.reasoning }];
  switch (ex.task_type) {
    case "read_in_daily_life":
    case "read_academic_passage":
    case "conversation":
    case "announcement":
    case "academic_talk":
      return ex.questions;
    default:
      return [];
  }
}
/** Traps present among the distractors of an exercise. */
export function trapsOf(ex: Exercise): Set<TrapType> {
  const out = new Set<TrapType>();
  for (const q of mcqQuestionsOf(ex)) for (const t of q.traps ?? []) if (t) out.add(t.trap);
  if (ex.task_type === "build_a_sentence") for (const d of ex.distractors) { const t = basDistractor(d).trap; if (t) out.add(t); }
  return out;
}
