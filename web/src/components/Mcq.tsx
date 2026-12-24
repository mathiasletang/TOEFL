import { useEffect, useRef } from "react";
import type { PublicMcq } from "../../../shared/publicView";
import { TRAP_HINTS, TRAP_LABELS, type ReasoningStep, type TrapNote, type TrapType } from "../../../shared/schema";
import { IconCheck, IconX } from "./icons";

/** One multiple-choice question; keys 1–4 / A–D select an option. */
export function McqQuestion({
  q,
  value,
  onChange,
  disabled,
  number,
  total,
  review,
}: {
  q: PublicMcq;
  value: number | null | undefined;
  onChange: (i: number) => void;
  disabled?: boolean;
  number?: number;
  total?: number;
  review?: { answer: number; explanation?: string; skill?: string; traps?: Array<TrapNote | null>; reasoning?: ReasoningStep[] };
}) {
  useEffect(() => {
    if (disabled || review) return;
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
      const k = e.key.toLowerCase();
      const idx = ["1", "2", "3", "4"].indexOf(k) >= 0 ? Number(k) - 1 : ["a", "b", "c", "d"].indexOf(k);
      if (idx >= 0 && idx < q.options.length) {
        e.preventDefault();
        onChange(idx);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [q, onChange, disabled, review]);

  // A new question remounts the fieldset, which plays its entrance. If that leaves the keyboard focus nowhere
  // (the Next button just got disabled, or the option chosen is gone), the new question takes it.
  const key = q.id + q.stem;
  const box = useRef<HTMLFieldSetElement>(null);
  const shown = useRef(key);
  useEffect(() => {
    if (shown.current === key) return;
    shown.current = key;
    const at = document.activeElement;
    if (!at || at === document.body || at.matches(":disabled")) box.current?.focus({ preventScroll: true });
  }, [key]);

  return (
    <fieldset key={key} ref={box} tabIndex={-1} className="space-y-3" disabled={disabled}>
      <legend className="mb-1 text-[15px] font-semibold leading-snug text-text">
        {number != null && <span className="mr-2 text-dim">{number}{total ? `/${total}` : ""}</span>}
        {q.stem}
      </legend>
      <div className="space-y-2" role="radiogroup">
        {q.options.map((o, i) => {
          const chosen = value === i;
          const isAnswer = review?.answer === i;
          const cls = review
            ? isAnswer
              ? "border-ok bg-ok-soft"
              : chosen
                ? "border-bad bg-bad-soft"
                : "border-line bg-bg"
            : chosen
              ? "border-accent bg-pill ring-1 ring-accent"
              : "border-line bg-bg hover:border-ring hover:bg-pill";
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={chosen}
              onClick={() => !review && onChange(i)}
              className={`flex min-h-11 w-full items-start gap-3 rounded-btn border px-4 py-3 text-left text-[14.5px] leading-snug text-text transition-colors ${cls}`}
            >
              <span className={`mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${chosen ? "border-accent bg-accent text-on-accent" : "border-ring text-dim"}`}>
                {"ABCD"[i]}
              </span>
              <span className="min-w-0 flex-1">{o}</span>
              {review && isAnswer && (
                <span className="flex items-center gap-1 text-[12px] font-semibold text-ok">
                  <IconCheck size={16} /> Correct answer
                </span>
              )}
              {review && chosen && !isAnswer && (
                <span className="flex items-center gap-1 text-[12px] font-semibold text-bad">
                  <IconX size={16} /> Your answer
                </span>
              )}
            </button>
          );
        })}
      </div>
      {review && <TrapOrReasoning review={review} chosen={value ?? null} />}
      {review?.explanation && (
        <p className="rounded-tile bg-pill px-4 py-3 text-[13px] leading-relaxed text-muted">
          {review.skill && <span className="chip mr-2">{review.skill.replace(/_/g, " ")}</span>}
          {review.explanation}
        </p>
      )}
    </fieldset>
  );
}

/** "Trap: <label>" with the trap's short definition and why the option or chunk chosen is wrong. */
export function TrapCallout({ trap, why, chunk }: { trap: TrapType; why: string; chunk?: string }) {
  return (
    <div className="rounded-tile border border-bad/40 bg-bad-soft px-4 py-3 text-[13px] leading-relaxed text-text" role="note">
      <div className="flex flex-wrap items-baseline gap-x-2 font-semibold text-bad">
        <IconX size={15} className="self-center" /> Trap: {TRAP_LABELS[trap]}
        <span className="text-[12px] font-semibold text-muted">— {TRAP_HINTS[trap]}</span>
      </div>
      <p className="mt-1">
        {chunk && <q className="font-semibold">{chunk}</q>} {why}
      </p>
    </div>
  );
}

/**
 * After a wrong answer on an annotated question: the trap of the option chosen and why it is wrong.
 * After a right answer: the chain of reasoning from the text to the answer.
 */
function TrapOrReasoning({ review, chosen }: { review: { answer: number; traps?: Array<TrapNote | null>; reasoning?: ReasoningStep[] }; chosen: number | null }) {
  const wrong = chosen != null && chosen !== review.answer;
  const trap = wrong ? review.traps?.[chosen] : null;
  if (trap) return <TrapCallout trap={trap.trap} why={trap.why} />;
  if (!wrong && chosen != null && review.reasoning?.length)
    return (
      <div className="rounded-tile border border-ok/40 bg-ok-soft px-4 py-3 text-[13px] leading-relaxed text-text" role="note">
        <div className="flex items-center gap-1.5 font-semibold text-ok">
          <IconCheck size={15} /> Reasoning
        </div>
        <ol className="mt-1.5 space-y-1.5">
          {review.reasoning.map((r, i) => (
            <li key={i} className="flex gap-2">
              <span className="font-semibold text-ok">{i + 1}.</span>
              <span>
                <q className="italic text-muted">{r.quote}</q> → {r.step}
              </span>
            </li>
          ))}
        </ol>
      </div>
    );
  return null;
}
