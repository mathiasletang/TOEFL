import { countWords } from "../../../shared/ctw";
import type { PublicExercise } from "../../../shared/publicView";

export interface AnswerCount {
  done: number;
  total: number;
  unit: "answered" | "placed" | "recorded" | "words";
}

const filled = (v: unknown) => (Array.isArray(v) ? v.filter((x) => x != null && x !== "").length : 0);

/** How much of an exercise is answered so far, for the dock under it and the "incomplete" check before submitting. */
export function answerCount(ex: PublicExercise, value: unknown): AnswerCount {
  const v = (value ?? {}) as { gaps?: unknown; order?: unknown; answers?: unknown; answer?: unknown; text?: string; items?: Array<{ recordingId?: string | null; durationMs?: number | null }> };
  switch (ex.task_type) {
    case "complete_the_words":
      return { done: filled(v.gaps), total: ex.segments.filter((s) => s.type === "gap").length, unit: "answered" };
    case "build_a_sentence":
      return { done: filled(v.order), total: ex.frame.filter((f) => f === null).length, unit: "placed" };
    case "listen_choose_response":
      return { done: v.answer == null ? 0 : 1, total: 1, unit: "answered" };
    case "write_an_email":
    case "academic_discussion":
      return { done: countWords(v.text ?? ""), total: 1, unit: "words" };
    case "listen_and_repeat":
      return { done: (v.items ?? []).filter((i) => i.durationMs != null).length, total: ex.items.length, unit: "recorded" };
    case "take_an_interview":
      return { done: (v.items ?? []).filter((i) => i.durationMs != null).length, total: ex.questions.length, unit: "recorded" };
    default:
      return { done: filled(v.answers), total: ex.questions.length, unit: "answered" };
  }
}

export const isIncomplete = (c: AnswerCount) => c.done < c.total;
