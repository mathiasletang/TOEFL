import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import { answerCount, isIncomplete } from "../lib/answers";
import { SECTION_LABEL } from "../lib/format";
import { useRouter } from "../lib/router";
import { useCountdown, clockOffset } from "../lib/timer";
import { Confirm, Dock, Meter, Runner, useConfirm } from "../components/Runner";
import { IconArrowRight, SECTION_ICON } from "../components/icons";
import { Spinner, ErrorBox, TimerBadge, Notice } from "../components/ui";
import { TaskView, cleanResponse, isSpeaking } from "../tasks";
import { TASK_LABEL } from "../../../shared/schema";
import type { PublicExercise } from "../../../shared/publicView";
import type { ReviewData } from "../tasks/Review";

interface SessionView {
  session: { id: string; mode: "strict" | "practice"; status: string; exercise_id: string; time_limit_ms: number | null; started_at: string; deadline_at: string | null; state: { response?: unknown } };
  exercise: PublicExercise;
  timer_starts_after_audio: boolean;
  server_now: string;
}

/** Used by the session mode: the drill reports its submission instead of opening the review page. */
export interface EmbeddedDrill {
  mode: "strict" | "practice";
  origin: "focus" | null;
  /** Practice blocks hide the clock in session mode; strict ones keep it, as in the test. */
  hideClock: boolean;
  onSubmitted: (review: ReviewData) => void;
}

export function Drill({ user, exerciseId, embedded }: { user: string; exerciseId: string; embedded?: EmbeddedDrill }) {
  const { search, navigate } = useRouter();
  const mode = embedded?.mode ?? ((search.get("mode") === "practice" ? "practice" : "strict") as "strict" | "practice");
  // Drills opened from Focus weaknesses are marked so the weekly mix can count them as focus work.
  const origin = embedded ? embedded.origin : search.get("from") === "focus" ? "focus" : null;
  const onSubmitted = embedded?.onSubmitted;
  const [view, setView] = useState<SessionView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [response, setResponse] = useState<unknown>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [overtime, setOvertime] = useState(false);
  const [offset, setOffset] = useState(0);
  const respRef = useRef<unknown>(undefined);
  respRef.current = response;
  const submitted = useRef(false);

  // Create or resume the session.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const act = await api.get<{ active: (SessionView & { expired_attempt_id?: undefined }) | { expired_attempt_id: string } | null }>(`/api/users/${user}/active-session`);
        if (cancelled) return;
        if (act.active && "expired_attempt_id" in act.active && act.active.expired_attempt_id) {
          if (onSubmitted) onSubmitted(await api.get<ReviewData>(`/api/attempts/${act.active.expired_attempt_id}`));
          else navigate(`/u/${user}/review/${act.active.expired_attempt_id}?expired=1`, true);
          return;
        }
        let v: SessionView;
        if (act.active && "session" in act.active && act.active.session.exercise_id === exerciseId && act.active.session.mode === mode) v = act.active;
        else v = await api.post<SessionView>("/api/sessions", { userId: user, exerciseId, mode, origin });
        if (cancelled) return;
        setOffset(clockOffset(v.server_now));
        setView(v);
        setResponse(v.session.state?.response);
      } catch (e) {
        if (!cancelled) setError(e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, exerciseId, mode, origin, navigate, onSubmitted]);

  const elapsed = useCallback(() => (view ? Date.now() + offset - Date.parse(view.session.started_at) : 0), [view, offset]);

  // Autosave (debounced) — survives refresh.
  useEffect(() => {
    if (!view || response === undefined || submitted.current) return;
    const id = window.setTimeout(() => {
      api.put(`/api/sessions/${view.session.id}/state`, { state: { response, elapsedMs: elapsed() } }).catch(() => {});
    }, 700);
    return () => window.clearTimeout(id);
  }, [response, view, elapsed]);

  const submit = useCallback(
    async (timedOut = false) => {
      if (!view || submitted.current) return;
      submitted.current = true;
      setSubmitting(true);
      try {
        const r = await api.post<ReviewData>(`/api/sessions/${view.session.id}/submit`, { response: cleanResponse(respRef.current ?? null), elapsedMs: Math.max(0, elapsed()), timedOut });
        if (onSubmitted) onSubmitted(r);
        else navigate(`/u/${user}/review/${r.attempt.id}`, true);
      } catch (e) {
        submitted.current = false;
        setSubmitting(false);
        setError(e);
      }
    },
    [view, elapsed, navigate, user, onSubmitted],
  );

  const onExpire = useCallback(() => {
    if (view?.session.mode === "strict") void submit(true);
    else setOvertime(true);
  }, [view, submit]);

  const timer = useCountdown(view?.session.deadline_at, offset, onExpire, submitting);

  const onAudioDone = useCallback(async () => {
    if (!view || view.session.deadline_at || !view.timer_starts_after_audio) return;
    const v = await api.post<SessionView>(`/api/sessions/${view.session.id}/start-timer`);
    setOffset(clockOffset(v.server_now));
    setView((cur) => (cur ? { ...cur, session: { ...cur.session, deadline_at: v.session.deadline_at }, server_now: v.server_now } : cur));
  }, [view]);

  const strict = view?.session.mode === "strict";
  const ex = view?.exercise;
  const locked = strict && timer.status === "expired";
  const [confirming, setConfirming] = useConfirm(submitting || locked);

  const frame = (children: ReactNode, right?: ReactNode, fraction = 0) =>
    embedded ? (
      <>{children}</>
    ) : (
      <Runner
        title={`${mode === "strict" ? "Strict" : "Practice"}${ex ? ` · ${SECTION_LABEL[ex.section]}` : ""}`}
        leave={
          ex && !error
            ? mode === "strict" && ex.section !== "speaking"
              ? "Your answers are saved, but the timer keeps running: when it ends, they are submitted. Resume from Today before that."
              : "Your answers are saved. You can resume this exercise from Today."
            : undefined
        }
        onExit={() => navigate(origin === "focus" ? `/u/${user}/focus` : ex ? `/u/${user}/practice/${ex.task_type}${ex.expert ? "?space=expert" : ""}` : `/u/${user}/practice`)}
        right={right}
        progress={<Meter fraction={fraction} label="Answered" />}
      >
        {children}
      </Runner>
    );

  if (error) return frame(<ErrorBox error={error} />);
  if (!view || !ex) return frame(<Spinner label="Preparing exercise…" />);
  const speaking = isSpeaking(ex.task_type);
  const answers = answerCount(ex, response);
  const Icon = SECTION_ICON[ex.section]!;
  const clock =
    view.session.time_limit_ms != null &&
    !embedded?.hideClock &&
    (view.session.deadline_at ? <TimerBadge remaining={timer.remaining} total={view.session.time_limit_ms} label={strict ? "" : "soft"} /> : <span className="text-xs text-dim">Timer starts after the audio</span>);

  return frame(
    <div className="fade">
      <div className="between">
        <div className="kicker line">
          <Icon />
          {SECTION_LABEL[ex.section]} <span className="tag">{ex.expert ? "Expert" : ex.difficulty}</span>
          {embedded && <span className="tag">{strict ? "timed" : "clock hidden"}</span>}
        </div>
        {embedded && clock}
      </div>
      <h1 className="tasktitle">{TASK_LABEL[ex.task_type]}</h1>
      {overtime && !strict && !embedded?.hideClock && (
        <div className="mb-5">
          <Notice tone="warn">Time is up (practice mode — no auto-submit). In the real test your answer would have been submitted now.</Notice>
        </div>
      )}
      <div className="taskstage">
        <TaskView ex={ex} value={response} onChange={setResponse} ctx={{ userId: user, sessionId: view.session.id, strict, locked, onAudioDone, onComplete: () => void submit(false) }} />
      </div>
      <Dock answers={answers}>
        {submitting ? (
          <Spinner label="Scoring…" />
        ) : (
          !speaking && (
            <button type="button" className="primary" onClick={() => (isIncomplete(answers) ? setConfirming(true) : void submit(false))}>
              Submit exercise <IconArrowRight />
            </button>
          )
        )}
      </Dock>
      {confirming && (
        <Confirm title="Submit incomplete exercise?" action="Submit anyway" close={() => setConfirming(false)} onConfirm={() => void submit(false)}>
          {answers.unit === "words" ? "You have not written anything yet." : "You still have unanswered questions. Empty answers receive no credit."}
        </Confirm>
      )}
    </div>,
    clock,
    answers.unit === "words" ? Math.min(1, answers.done / 100) : answers.done / answers.total,
  );
}
