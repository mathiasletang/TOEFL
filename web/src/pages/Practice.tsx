import { useEffect, useState } from "react";
import { useApi } from "../lib/useApi";
import { Link, useRouter } from "../lib/router";
import { TASK_ORDER, TASK_HINT, SECTION_LABEL, SECTION_ORDER, pct, ago } from "../lib/format";
import { Spinner, ErrorBox, PageTitle } from "../components/ui";
import { TASK_LABEL, TASK_SECTION, type TaskType } from "../../../shared/schema";

export type Mode = "strict" | "practice";

export function useMode(): [Mode, (m: Mode) => void] {
  const [mode, setMode] = useState<Mode>(() => {
    try {
      return (localStorage.getItem("toefl.mode") as Mode) || "strict";
    } catch {
      return "strict";
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("toefl.mode", mode);
    } catch {
      /* ignore */
    }
  }, [mode]);
  return [mode, setMode];
}

/** "Hard only": restricts Practice to exercises tagged hard (annotated traps). Remembered in this browser. */
export function useHardOnly(): [boolean, (v: boolean) => void] {
  const [v, setV] = useState<boolean>(() => {
    try {
      return localStorage.getItem("toefl.hardOnly") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("toefl.hardOnly", v ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [v]);
  return [v, setV];
}

function HardToggle({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => set(!on)} className={`tab border ${on ? "tab-active border-accent" : "border-line"}`} title="Only exercises tagged hard (multiple choice and Build a Sentence), with every trap annotated">
      Hard only
    </button>
  );
}

export function ModeToggle({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  return (
    <div className="flex items-center gap-3">
      <div className="inline-flex gap-1 rounded-full border border-line bg-bg p-1" role="radiogroup" aria-label="Mode">
        {(["strict", "practice"] as const).map((m) => (
          <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`tab ${mode === m ? "tab-active" : ""}`}>
            {m === "strict" ? "Strict" : "Practice"}
          </button>
        ))}
      </div>
      <span className="hidden text-xs text-dim md:inline">
        {mode === "strict" ? "Hard timer, auto-submit, audio once, no answers until submitted." : "Soft timer, replay allowed, no auto-submit."}
      </span>
    </div>
  );
}

interface TaskRow {
  task_type: TaskType;
  label: string;
  section: string;
  count: number;
}
interface Metric {
  task_type: TaskType;
  attempts: number;
  recent_accuracy: number | null;
  last_practiced: string | null;
}

export function Practice({ user }: { user: string }) {
  const [mode, setMode] = useMode();
  const [hardOnly, setHardOnly] = useHardOnly();
  const tasks = useApi<TaskRow[]>("/api/task-types");
  const all = useApi<Array<{ task_type: string; hard: boolean }>>("/api/exercises");
  const hardCount = (t: string) => (all.data ?? []).filter((e) => e.task_type === t && e.hard).length;
  const prog = useApi<{ metrics: Metric[] }>(`/api/users/${user}/progress`);
  if (tasks.loading) return <Spinner />;
  if (tasks.error) return <ErrorBox error={tasks.error} />;
  const metric = new Map((prog.data?.metrics ?? []).map((m) => [m.task_type, m]));
  return (
    <div>
      <PageTitle
        title="Quick drill"
        sub={hardOnly ? "Hard only: multiple-choice and Build a Sentence exercises whose traps are all annotated. The correction names the trap you fell into." : "Pick a task type and start immediately."}
        right={
          <div className="flex flex-wrap items-center gap-3">
            <HardToggle on={hardOnly} set={setHardOnly} />
            <ModeToggle mode={mode} setMode={setMode} />
          </div>
        }
      />
      <div className="grid gap-5 md:grid-cols-2">
        {SECTION_ORDER.map((s) => (
          <div key={s} className="card">
            <div className="border-b border-line px-4 py-2.5 text-sm font-semibold">{SECTION_LABEL[s]}</div>
            <div className="divide-y divide-line">
              {TASK_ORDER.filter((t) => TASK_SECTION[t] === s).map((t) => {
                const m = metric.get(t);
                const row = tasks.data?.find((x) => x.task_type === t);
                return (
                  <div key={t} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <Link to={`/u/${user}/practice/${t}`} className="text-[14px] font-medium text-text hover:underline">
                        {TASK_LABEL[t]}
                      </Link>
                      <div className="text-xs text-dim">{TASK_HINT[t]}</div>
                      <div className="text-[11px] text-dim">
                        {hardOnly ? `${hardCount(t)} hard` : `${row?.count ?? 0} exercises`} · {m?.attempts ? `${m.attempts} done · recent ${pct(m.recent_accuracy)} · ${ago(m.last_practiced)}` : "not practised yet"}
                      </div>
                    </div>
                    {hardOnly && !hardCount(t) ? <span className="text-xs text-dim">no hard exercise</span> : <NextButton user={user} task={t} mode={mode} hard={hardOnly} />}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function NextButton({ user, task, mode, hard }: { user: string; task: TaskType; mode: Mode; hard: boolean }) {
  const [busy, setBusy] = useState(false);
  const { navigate } = useRouter();
  return (
    <button
      className="btn"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await fetch(`/api/users/${user}/next?taskType=${task}${hard ? "&hard=1" : ""}`).then((x) => x.json());
        setBusy(false);
        if (r.exercise_id) navigate(`/u/${user}/drill/${r.exercise_id}?mode=${mode}`);
      }}
    >
      Start
    </button>
  );
}

interface ExRow {
  id: string;
  title: string;
  difficulty: string;
  items: number;
  drill_seconds: number | null;
  attempts: number;
  best: number | null;
  last: string | null;
  source_type: string;
  hard?: boolean;
}

export function PracticeTask({ user, task }: { user: string; task: string }) {
  const [mode, setMode] = useMode();
  const [hardOnly, setHardOnly] = useHardOnly();
  const { data, error, loading } = useApi<ExRow[]>(`/api/exercises?taskType=${task}&userId=${user}`);
  const label = TASK_LABEL[task as TaskType] ?? task;
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  return (
    <div>
      <PageTitle
        title={label}
        sub={
          <>
            <Link to={`/u/${user}/practice`} className="underline">
              All tasks
            </Link>{" "}
            · {TASK_HINT[task as TaskType]}
          </>
        }
        right={
          <div className="flex flex-wrap items-center gap-3">
            <HardToggle on={hardOnly} set={setHardOnly} />
            <ModeToggle mode={mode} setMode={setMode} />
          </div>
        }
      />
      <div className="card divide-y divide-line">
        {hardOnly && !data?.some((e) => e.hard) && <p className="px-4 py-3 text-sm text-dim">No exercise of this task is tagged hard.</p>}
        {data?.filter((e) => !hardOnly || e.hard).map((e) => (
          <div key={e.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-medium capitalize text-text">{e.title}</div>
              <div className="text-xs text-dim">
                <span className="chip mr-2">{e.difficulty}</span>
                {e.hard && <span className="chip mr-2 border-accent bg-accent text-on-accent">hard</span>}
                {e.items} item{e.items > 1 ? "s" : ""}
                {e.drill_seconds ? ` · ${Math.floor(e.drill_seconds / 60)}:${String(e.drill_seconds % 60).padStart(2, "0")} training limit` : ""} · {e.id}
              </div>
            </div>
            <div className="w-36 text-right text-xs text-dim">{e.attempts ? `${e.attempts}× · best ${pct(e.best)} · ${ago(e.last)}` : "new"}</div>
            <Link to={`/u/${user}/drill/${e.id}?mode=${mode}`} className="btn">
              {e.attempts ? "Retry" : "Start"}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
