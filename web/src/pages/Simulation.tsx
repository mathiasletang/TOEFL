import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import { useApi } from "../lib/useApi";
import { useRouter, Link } from "../lib/router";
import { useConfig } from "../lib/config";
import { useCountdown, clockOffset } from "../lib/timer";
import { answerCount } from "../lib/answers";
import { band, clock, count, pct, SECTION_LABEL } from "../lib/format";
import { Spinner, ErrorBox, TimerBadge, Notice, PageTitle, ConfidenceTag } from "../components/ui";
import { TaskView, cleanResponse, isSpeaking } from "../tasks";
import { TASK_LABEL, type TaskType } from "../../../shared/schema";
import type { PublicExercise } from "../../../shared/publicView";
import { Confirm, Dock, Meter, Runner } from "../components/Runner";
import { Gauge, SectionHead, Tabs } from "../components/studio";
import { IconArrowLeft, IconArrowRight, IconArrowUpRight, IconClock, SECTION_ICON } from "../components/icons";

type Scope = "full" | "reading" | "listening" | "writing" | "speaking";

const SCOPES = ["full", "reading", "listening", "writing", "speaking"] as const;
const SCOPE_NAME: Record<Scope, string> = { full: "Full test", reading: "Reading", listening: "Listening", writing: "Writing", speaking: "Speaking" };

interface OutlineStep {
  section: string;
  label: string;
  tasks: Partial<Record<TaskType, number>>;
  minutes: number | null;
  response_seconds: number | null;
}
type Sufficiency = Record<string, { forms: number; blocker: string | null; steps?: OutlineStep[] }>;
interface PastSimulation {
  id: string;
  scope: Scope;
  length: string;
  status: string;
  started_at: string;
  completed_at: string | null;
}

const stepSeconds = (s: OutlineStep) => (s.minutes != null ? s.minutes * 60 : (s.response_seconds ?? 0));

export function SimulationLauncher({ user }: { user: string }) {
  const cfg = useConfig();
  const suff = useApi<Sufficiency>("/api/simulations/sufficiency");
  const history = useApi<PastSimulation[]>(`/api/users/${user}/simulations`);
  const { navigate } = useRouter();
  const [scope, setScope] = useState<Scope>("full");
  const [length, setLength] = useState<"full" | "short">("full");
  const [threshold, setThreshold] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const thr = threshold ?? cfg?.routing.training_threshold ?? 0.8;
  const key = `${scope}:${length}`;
  const s = suff.data?.[key];
  const steps = s?.steps ?? [];
  const seconds = steps.reduce((a, x) => a + stepSeconds(x), 0);
  const adaptive = scope === "full" || scope === "reading" || scope === "listening";
  const active = history.data?.find((h) => h.status === "active");

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const v = await api.post<{ simulation: { id: string } }>("/api/simulations", { userId: user, scope, length, threshold: thr });
      navigate(`/u/${user}/sim/${v.simulation.id}`);
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <>
      <PageTitle title="Simulation" sub="Timed and strict, with every correction at the end. Reading and Listening are adaptive: Module 1 selects your Module 2." />
      {active && (
        <div className="mb-6">
          <Notice tone="warn">
            You have an unfinished {active.scope} simulation.{" "}
            <Link to={`/u/${user}/sim/${active.id}`} className="underline underline-offset-4">
              Resume it
            </Link>{" "}
            or abandon it from its page before starting another.
          </Notice>
        </div>
      )}
      <Tabs label="Scope" items={SCOPES} value={scope} set={setScope} names={SCOPE_NAME} />
      <div className="simgrid">
        <section className="ink watch" aria-label="Selected simulation">
          <div className="kicker">Total response time</div>
          <div className="dial">
            <svg viewBox="0 0 220 220" aria-hidden>
              {Array.from({ length: 60 }, (_, i) => (
                <line key={i} x1={110} x2={110} y1={5} y2={i % 5 ? 13 : 19} strokeWidth={i % 5 ? 1.6 : 2.5} stroke={i < seconds / 60 ? "white" : "#63636b"} transform={`rotate(${i * 6} 110 110)`} />
              ))}
            </svg>
            <div key={key} className="fade">
              <strong>{seconds ? clock(seconds) : "–:–"}</strong>
              <small>{seconds ? count(steps.length, "part") : "Loading…"}</small>
            </div>
          </div>
          <button type="button" className="start" disabled={busy || !!active || (s != null && s.forms === 0)} onClick={() => void start()}>
            {busy ? "Preparing…" : "Start simulation"} <IconArrowRight />
          </button>
          {s && <small className="text-center !text-[#a1a1aa]">{s.forms === 0 ? `Not enough content: ${s.blocker}` : `The bank supports ${count(s.forms, "distinct form")} of this type.`}</small>}
        </section>
        <section className="panel simpanel" aria-labelledby="outline-title">
          <div className="between flex-wrap">
            <h2 id="outline-title">{length === "full" ? "Official format" : "Short set"}</h2>
            <Tabs label="Length" items={["full", "short"] as const} value={length} set={setLength} names={{ full: "Official format", short: "Short (internal)" }} />
          </div>
          <p className="note !mt-0">
            {length === "full" ? "Module composition and timing follow the published ETS blueprint; the counts are numbers of questions." : "A reduced composition for a shorter session. Not an official-format test; the counts are numbers of questions."}
          </p>
          {suff.error != null && <ErrorBox error={suff.error} onRetry={suff.reload} />}
          <div key={key} className="fade">
            {steps.map((x, j) => (
              <div className="row" key={j}>
                <span className="idx">{String(j + 1).padStart(2, "0")}</span>
                <div className="grow">
                  {scope === "full" && x.label.startsWith("Module") ? `${SECTION_LABEL[x.section]} · ${x.label}` : x.label}
                  <small>
                    {Object.entries(x.tasks)
                      .map(([t, n]) => `${n} × ${TASK_LABEL[t as TaskType]}`)
                      .join(" · ")}
                  </small>
                </div>
                <span title={x.minutes == null ? "Sum of the response windows; the prompts add to it" : x.label === "Module 2" ? "Longer of the two paths" : "Module timer"}>{clock(stepSeconds(x))}</span>
              </div>
            ))}
          </div>
          {adaptive && (
            <div className="threshold">
              <label className="between">
                <span>Internal routing threshold</span>
                <span className="line">
                  <input type="range" min={0.5} max={0.95} step={0.05} value={thr} onChange={(e) => setThreshold(Number(e.target.value))} aria-label="Routing threshold" />
                  <b className="tabular-nums">{pct(thr)}</b>
                </span>
              </label>
              <small>
                {cfg?.routing.ui_warning ?? "Internal training threshold. ETS does not publish its routing cut-off."} A Module 1 accuracy at or above this value routes to the harder Module 2, whose composition is listed here.
              </small>
            </div>
          )}
          {error != null && <ErrorBox error={error} />}
        </section>
      </div>
      <SectionHead title="History" tag={history.data?.length} />
      {history.error ? (
        <ErrorBox error={history.error} onRetry={history.reload} />
      ) : !history.data ? (
        <Spinner />
      ) : !history.data.length ? (
        <p className="note !mt-0">No simulations yet. The first full one is the starting point of your projections.</p>
      ) : (
        history.data.slice(0, 12).map((h) => {
          const inner = (
            <>
              <span className="grow">
                {SCOPE_NAME[h.scope] ?? h.scope}
                <small>
                  {new Date(h.completed_at ?? h.started_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · {h.length === "full" ? "official format" : "short"}
                </small>
              </span>
              <span className="text-dim">{h.status === "completed" ? "Results" : h.status === "active" ? "Resume" : h.status}</span>
            </>
          );
          return h.status === "completed" || h.status === "active" ? (
            <Link key={h.id} className="row" to={`/u/${user}/sim/${h.id}${h.status === "completed" ? "/results" : ""}`}>
              {inner}
              <IconArrowUpRight />
            </Link>
          ) : (
            <div key={h.id} className="row">
              {inner}
            </div>
          );
        })
      )}
    </>
  );
}

interface Current {
  simulation: {
    id: string;
    scope: string;
    length: string;
    status: string;
    step_index: number;
    steps: Array<{ index: number; section: string; stage: string; label: string; minutes: number | null; status: string; items: number }>;
    notices: string[];
    router: { trainingThreshold: number; warning: string };
  };
  step: { index: number; section: string; stage: string; label: string; minutes: number | null; allowBack: boolean; started: boolean } | null;
  session: { deadline_at: string | null; started_at: string; state: ModuleState } | null;
  exercises: PublicExercise[];
  server_now: string;
}

interface ModuleState {
  responses?: Record<string, unknown>;
  elapsedMs?: Record<string, number>;
  pos?: number;
}

const RULES: Record<string, string> = {
  router: "",
  module2: "",
  build: "Build a Sentence: shared timer for all items. You may move back and forth within this part.",
  email: "Write an Email: 7 minutes. Spell-check is off.",
  discussion: "Academic Discussion: 10 minutes. Spell-check is off.",
  repeat: "Listen and Repeat: each sentence plays once; recording starts automatically; no preparation time.",
  interview: "Interview: 4 questions, recording starts immediately after each question, 45 seconds each.",
};

/** `onCompleted` / `onAbandoned` (session mode): report the end instead of opening the results / launcher page. The timer stays visible. */
export function SimulationRunner({ user, simId, onCompleted, onAbandoned }: { user: string; simId: string; onCompleted?: () => void; onAbandoned?: () => void }) {
  const { navigate } = useRouter();
  const [cur, setCur] = useState<Current | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [state, setState] = useState<ModuleState>({});
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const entered = useRef<number>(performance.now());
  const submitting = useRef(false);

  const apply = useCallback(
    (v: Current) => {
      if (v.simulation.status !== "active") {
        if (onCompleted) onCompleted();
        else navigate(`/u/${user}/sim/${simId}/results`, true);
        return;
      }
      setOffset(clockOffset(v.server_now));
      setCur(v);
      setState(v.session?.state ?? {});
      entered.current = performance.now();
      submitting.current = false;
      setBusy(false);
    },
    [navigate, user, simId, onCompleted],
  );

  useEffect(() => {
    api.get<Current>(`/api/simulations/${simId}/current`).then(apply).catch(setError);
  }, [simId, apply]);

  const exercises = cur?.exercises ?? [];
  const pos = Math.min(state.pos ?? 0, Math.max(0, exercises.length - 1));
  const ex = exercises[pos];

  // Autosave module state.
  useEffect(() => {
    if (!cur?.step?.started || submitting.current) return;
    const id = window.setTimeout(() => api.put(`/api/simulations/${simId}/state`, { state }).catch(() => {}), 600);
    return () => window.clearTimeout(id);
  }, [state, cur, simId]);

  const accountTime = (s: ModuleState): ModuleState => {
    if (!ex) return s;
    const elapsedMs = { ...(s.elapsedMs ?? {}) };
    elapsedMs[ex.id] = (elapsedMs[ex.id] ?? 0) + (performance.now() - entered.current);
    entered.current = performance.now();
    return { ...s, elapsedMs };
  };

  const submitStep = useCallback(
    async (timedOut: boolean) => {
      if (submitting.current) return;
      submitting.current = true;
      setBusy(true);
      const s = accountTime(stateRef.current);
      const responses = Object.fromEntries(Object.entries(s.responses ?? {}).map(([k, v]) => [k, cleanResponse(v)]));
      try {
        apply(await api.post<Current>(`/api/simulations/${simId}/submit-step`, { responses, elapsedMs: s.elapsedMs ?? {}, timedOut }));
      } catch (e) {
        // The server may already have auto-submitted (deadline passed): reload the current view.
        try {
          apply(await api.get<Current>(`/api/simulations/${simId}/current`));
        } catch {
          setError(e);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [simId, apply, ex],
  );

  const timer = useCountdown(cur?.session?.deadline_at, offset, () => void submitStep(true), busy);

  const [confirming, setConfirming] = useState<"submit" | "abandon" | null>(null);
  useEffect(() => {
    if (busy || timer.status === "expired") setConfirming(null);
  }, [busy, timer.status]);

  const embedded = !!onCompleted;
  const step = cur?.step ?? null;
  const steps = cur?.simulation.steps ?? [];
  const running = !!step?.started;
  const clockView = running && cur?.session?.deadline_at && <TimerBadge remaining={timer.remaining} total={(step?.minutes ?? 0) * 60000} />;
  const answered = exercises.map((e) => answerCount(e, state.responses?.[e.id]));
  const inside = exercises.length ? answered.reduce((a, c) => a + (c.unit === "words" ? Math.min(1, c.done / 100) : c.done / c.total), 0) / exercises.length : 0;
  const frame = (children: ReactNode) =>
    embedded ? (
      <>{children}</>
    ) : (
      <Runner
        title={step ? `Simulation · ${step.index + 1} / ${steps.length}` : "Simulation"}
        onExit={() => navigate(`/u/${user}/simulate`)}
        leave={running ? (step?.minutes != null ? "Your answers are saved, but the timer of this module keeps running: when it ends, they are submitted. Resume from Simulation before that." : "Your answers are saved. Resume from Simulation.") : undefined}
        right={clockView}
        progress={<Meter fraction={step ? (step.index + (running ? inside : 0)) / steps.length : 0} label="Simulation progress" />}
      >
        {children}
      </Runner>
    );

  if (error) return frame(<ErrorBox error={error} />);
  if (!cur || !step) return frame(<Spinner />);

  const header = (
    <ol className="simsteps" aria-label="Parts of the simulation">
      {steps.map((s) => (
        <li key={s.index} className={s.status === "submitted" ? "past" : ""} aria-current={s.index === step.index ? "step" : undefined}>
          {SECTION_LABEL[s.section]} · {s.label}
        </li>
      ))}
    </ol>
  );
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  if (!running) {
    const Icon = SECTION_ICON[step.section]!;
    return frame(
      <div className="fade">
        {header}
        <div className="briefing">
          <div className="kicker line">
            <Icon /> {SECTION_LABEL[step.section]}
          </div>
          <h1>{step.label}</h1>
          <p>
            {step.minutes != null ? `${step.minutes} minutes · ` : ""}
            {RULES[step.stage] ||
              (step.allowBack
                ? "You may return to earlier questions within this module, but not to a previous module."
                : "You cannot return to earlier questions. Each audio plays once.")}
          </p>
          {step.stage === "router" && <p className="note">Your Module 1 performance selects your Module 2. {cur.simulation.router.warning}</p>}
          {cur.simulation.notices.map((n) => (
            <p key={n} className="note">
              {n}
            </p>
          ))}
          <div className="line">
            <button type="button" className="primary" disabled={busy} onClick={() => void run(async () => apply(await api.post<Current>(`/api/simulations/${simId}/start-step`)))}>
              Begin {step.label} <IconArrowRight />
            </button>
            <button type="button" className="secondary danger" disabled={busy} onClick={() => setConfirming("abandon")}>
              Abandon
            </button>
          </div>
        </div>
        {confirming === "abandon" && (
          <Confirm
            title="Abandon this simulation?"
            action="Abandon"
            danger
            close={() => setConfirming(null)}
            onConfirm={() =>
              void run(async () => {
                await api.post(`/api/simulations/${simId}/abandon`);
                if (onAbandoned) onAbandoned();
                else navigate(`/u/${user}/simulate`);
              })
            }
          >
            Answers already submitted are kept in your history, but this simulation will have no result.
          </Confirm>
        )}
      </div>,
    );
  }

  if (!ex) return frame(<Spinner />);
  const speaking = isSpeaking(ex.task_type);
  const locked = timer.status === "expired" || busy;
  const isLast = pos === exercises.length - 1;
  const setResp = (v: unknown) => setState((s) => ({ ...s, responses: { ...(s.responses ?? {}), [ex.id]: v } }));
  const go = (p: number) => {
    setState((s) => ({ ...accountTime(s), pos: p }));
    window.scrollTo(0, 0);
  };
  const Icon = SECTION_ICON[ex.section]!;
  const incomplete = answered.filter((c) => c.done < c.total).length;

  return frame(
    <div>
      {header}
      <div className="between">
        <div className="kicker line">
          <Icon /> {SECTION_LABEL[ex.section]}
          <span className="tag">
            {pos + 1} of {exercises.length}
          </span>
        </div>
        {embedded ? clockView : <small>{step.allowBack ? "You can go back within this module." : "No going back."}</small>}
      </div>
      <h1 className="tasktitle">{TASK_LABEL[ex.task_type]}</h1>
      <div className="taskstage pageenter" key={ex.id}>
        <TaskView
          ex={ex}
          value={state.responses?.[ex.id]}
          onChange={setResp}
          ctx={{
            userId: user,
            sessionId: null,
            strict: true,
            locked,
            onComplete: () => {
              if (isLast) void submitStep(false);
              else go(pos + 1);
            },
          }}
        />
      </div>
      <Dock answers={answered[pos]}>
        {busy ? (
          <Spinner label="Submitting…" />
        ) : (
          !speaking && (
            <>
              {step.allowBack && pos > 0 && (
                <button type="button" className="secondary" disabled={locked} onClick={() => go(pos - 1)}>
                  <IconArrowLeft /> Back
                </button>
              )}
              {isLast ? (
                <button type="button" className="primary" disabled={locked} onClick={() => setConfirming("submit")}>
                  Submit {step.label} <IconArrowRight />
                </button>
              ) : (
                <button type="button" className="primary" disabled={locked} onClick={() => go(pos + 1)}>
                  Next <IconArrowRight />
                </button>
              )}
            </>
          )
        )}
      </Dock>
      {confirming === "submit" && (
        <Confirm title={`Submit ${step.label}?`} action={incomplete ? "Submit anyway" : "Submit"} close={() => setConfirming(null)} onConfirm={() => void submitStep(false)}>
          {incomplete ? `${count(incomplete, "exercise")} still incomplete. Empty answers receive no credit. ` : ""}You will not be able to return to this part.
        </Confirm>
      )}
    </div>,
  );
}

interface Results {
  simulation: { id: string; scope: string; length: string; status: string; completed_at: string | null; router: { trainingThreshold: number; model: string }; steps: Array<{ section: string; stage: string; label: string; route: { route: string; correct: number; total: number; proportion: number; threshold: number } | null }> };
  results: {
    sections: Record<string, { band: number | null; range: [number, number] | null; confidence: string; evidence: string }>;
    overall: { band: number | null; range: [number, number] | null; mean: number | null; confidence: string } | null;
    pending_attempts: number;
    notices: string[];
    disclaimer: string;
  } | null;
  attempts: Array<{ id: string; exercise_id: string; task_type: string; section: string; module_stage: string; raw_score: number | null; max_score: number; accuracy: number | null; pending: number; timed_out: number }>;
}

const STAGE: Record<string, string> = { router: " · Module 1", module2: " · Module 2" };

export function SimulationResults({ user, simId }: { user: string; simId: string }) {
  const { data, error, loading, reload } = useApi<Results>(`/api/simulations/${simId}/results`);
  const cfg = useConfig();
  const [evalState, setEvalState] = useState<string | null>(null);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return null;
  const r = data.results;
  const pendingProductive = data.attempts.filter((a) => a.pending && ["write_an_email", "academic_discussion", "take_an_interview"].includes(a.task_type));
  const evaluateAll = async () => {
    for (let i = 0; i < pendingProductive.length; i++) {
      setEvalState(`Evaluating ${i + 1}/${pendingProductive.length}…`);
      try {
        await api.post(`/api/attempts/${pendingProductive[i]!.id}/evaluate`);
      } catch (e) {
        setEvalState(`Error: ${(e as Error).message}`);
        return;
      }
    }
    setEvalState(null);
    await reload();
  };
  return (
    <div className="space-y-5">
      <PageTitle title="Simulation results" sub={`${SCOPE_NAME[data.simulation.scope as Scope] ?? data.simulation.scope} · ${data.simulation.length === "full" ? "official format" : "short set"}. ${r?.disclaimer ?? ""}`}
        right={
          <Link to={`/u/${user}/simulate`} className="secondary">
            All simulations
          </Link>
        }
      />
      {r?.overall && (
        <section className="ink spotlight result">
          <div>
            <div className="kicker">Internal projected overall</div>
            <h2>{r.overall.range ? `Range ${band(r.overall.range[0])}–${band(r.overall.range[1])}` : "Your estimate"}</h2>
            <p>{r.overall.confidence === "insufficient" ? "Not enough data for a reliable estimate" : `${r.overall.confidence} confidence`}</p>
          </div>
          <Gauge fraction={(r.overall.band ?? 0) / 6} size={118}>
            <b>{band(r.overall.band)}</b>
          </Gauge>
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {Object.entries(r?.sections ?? {}).map(([s, e]) => {
          const route = data.simulation.steps.find((x) => x.section === s && x.route)?.route;
          return (
            <div key={s} className="card p-6">
              <div className="label">{SECTION_LABEL[s]}</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tabular-nums">{band(e.band)}</span>
                {e.range && <span className="text-xs text-dim">{band(e.range[0])}–{band(e.range[1])}</span>}
                <ConfidenceTag c={e.confidence} />
              </div>
              <p className="mt-1 text-xs text-dim">{e.evidence}</p>
              {route && (
                <p className="mt-2 text-xs text-muted">
                  Module 1: {route.correct}/{route.total} ({pct(route.proportion)}) → Module 2 <b>{route.route}</b> · internal threshold {pct(route.threshold)} (not an ETS value)
                </p>
              )}
            </div>
          );
        })}
      </div>
      {pendingProductive.length > 0 && (
        <Notice tone="warn">
          {pendingProductive.length} productive response(s) are not scored yet, so Writing/Speaking estimates are incomplete.{" "}
          {cfg?.providers.llm.configured ? (
            <button className="btn ml-2 py-1" disabled={!!evalState} onClick={evaluateAll}>
              {evalState ?? "Evaluate now"}
            </button>
          ) : (
            "Configure GEMINI_API_KEY or ANTHROPIC_API_KEY to evaluate them, or self-rate speaking items from their review pages."
          )}
        </Notice>
      )}
      <section aria-label="Corrections">
        <SectionHead title="Corrections" tag={data.attempts.length} />
        {data.attempts.map((a) => (
          <Link key={a.id} className="row" to={`/u/${user}/review/${a.id}`}>
            <span className="grow">
              {TASK_LABEL[a.task_type as keyof typeof TASK_LABEL]}
              <small>
                {SECTION_LABEL[a.section]}
                {STAGE[a.module_stage?.split(":")[1] ?? ""] ?? ""}
              </small>
            </span>
            {!!a.timed_out && (
              <span className="chip">
                <IconClock size={14} /> timed out
              </span>
            )}
            <span className="tabular-nums">{a.raw_score == null ? "Pending" : `${+a.raw_score.toFixed(2)}/${a.max_score}`}</span>
            <IconArrowUpRight />
          </Link>
        ))}
      </section>
    </div>
  );
}
