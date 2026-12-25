import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { fold } from "../lib/finder";
import { useApi } from "../lib/useApi";
import { Link, useRouter } from "../lib/router";
import { TASK_ORDER, TASK_HINT, EXPERT_HINT, SECTION_LABEL, SECTION_ORDER, pct, ago, count } from "../lib/format";
import { ExerciseRows, type ExerciseRow } from "../components/ExerciseRows";
import { IconArrowLeft, IconArrowRight, IconShuffle, IconX, SECTION_ICON } from "../components/icons";
import { Empty, IconBtn, SearchBox, SectionHead, SectionTiles, Tabs, Toggle, useToast } from "../components/studio";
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

const MODE_TEXT: Record<Mode, string> = {
  practice: "Work at your own pace: soft timer, replay allowed, no automatic submission.",
  strict: "Hard timer, automatic submission, audio played once, no answers until submitted.",
};

export function ModeToggle({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  return <Tabs label="Mode" items={["practice", "strict"] as const} value={mode} set={setMode} />;
}

function HardToggle({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <div className="line" title="Only exercises tagged hard (multiple choice and Build a Sentence), with every trap annotated">
      Hard only <Toggle value={on} change={set} label="Hard only" />
    </div>
  );
}

/** The two spaces of every section: the test's format, and the Expert space (longer and harder than the test). */
const SPACES = ["regular", "expert"] as const;
type Space = (typeof SPACES)[number];
const spaceFromUrl = (): Space => (new URLSearchParams(window.location.search).get("space") === "expert" ? "expert" : "regular");
const inSpace = (space: Space) => (e: ExerciseRow) => e.expert === (space === "expert");

function SpaceTabs({ space, set }: { space: Space; set: (s: Space) => void }) {
  return <Tabs label="Space" items={SPACES} value={space} set={set} />;
}

function ExpertNote() {
  return (
    <p className="note !mt-0 mb-5">
      Expert: longer texts, more questions and more time than the real test, to make you think. Nothing here enters the simulations, the daily plan or your projected bands. Your mistakes still feed Focus weaknesses.
    </p>
  );
}

interface Metric {
  task_type: TaskType;
  attempts: number;
  recent_accuracy: number | null;
  last_practiced: string | null;
}
type View = "exercises" | "tasks";

export function Practice({ user }: { user: string }) {
  const { navigate } = useRouter();
  const [mode, setMode] = useMode();
  const [hardOnly, setHardOnly] = useHardOnly();
  // The section and the view are part of the address: reload and Back find them again.
  const [initial] = useState(() => new URLSearchParams(window.location.search));
  const [section, setSection] = useState<string | null>(() => (SECTION_ORDER as readonly string[]).find((s) => s === initial.get("section")) ?? null);
  const [view, setView] = useState<View>(initial.get("view") === "tasks" ? "tasks" : "exercises");
  const [space, setSpace] = useState<Space>(spaceFromUrl);
  const [task, setTask] = useState("");
  const [text, setText] = useState("");
  const { data, error, reload } = useApi<ExerciseRow[]>(`/api/exercises?userId=${user}`);
  useEffect(() => {
    const q = new URLSearchParams({ ...(section ? { section } : {}), ...(view === "tasks" ? { view } : {}), ...(space === "expert" ? { space } : {}) }).toString();
    window.history.replaceState(null, "", window.location.pathname + (q ? `?${q}` : ""));
  }, [section, view, space]);

  const expert = space === "expert";
  const hard = hardOnly && !expert; // every Expert exercise is annotated: the switch only applies to the regular space
  const rows = useMemo(() => data?.filter(inSpace(space)) ?? null, [data, space]);
  const counts = useMemo(() => rows && rows.reduce<Record<string, number>>((a, e) => ({ ...a, [e.section]: (a[e.section] ?? 0) + 1 }), {}), [rows]);
  const list = useMemo(() => {
    const q = fold(text);
    return (rows ?? []).filter((e) => (!section || e.section === section) && (!task || e.task_type === task) && (!hard || e.hard) && (!q || fold(`${e.title} ${e.label} ${e.section} ${e.id}`).includes(q)));
  }, [rows, section, task, hard, text]);
  const choose = (s: string | null) => {
    setSection(s === section ? null : s);
    setTask("");
    setText("");
  };
  const reset = () => {
    setSection(null);
    setTask("");
    setText("");
    setHardOnly(false);
  };
  const random = () => {
    const e = list[Math.floor(Math.random() * list.length)];
    if (e) navigate(`/u/${user}/drill/${e.id}?mode=${mode}`);
  };
  return (
    <>
      <PageTitle title="Practice" sub={MODE_TEXT[mode]} right={<ModeToggle mode={mode} setMode={setMode} />} />
      <SectionTiles counts={counts} selected={section} choose={choose} />
      <div className="sectionhead between">
        <div className="line">
          <h2>
            {section ? SECTION_LABEL[section] : "All exercises"}
            {expert && " · Expert"}
          </h2>
          {data && <span className="tag">{list.length}</span>}
          {section && (
            <IconBtn label="Show all sections" onClick={() => choose(null)}>
              <IconX />
            </IconBtn>
          )}
        </div>
        <button type="button" className="primary" disabled={!list.length} onClick={random}>
          <IconShuffle /> Random drill
        </button>
      </div>
      {expert && <ExpertNote />}
      <div className="filterbar">
        <SpaceTabs space={space} set={setSpace} />
        <Tabs label="View" items={["exercises", "tasks"] as const} value={view} set={setView} names={{ tasks: "By task" }} />
        {view === "exercises" && (
          <>
            <SearchBox label="Search exercises" value={text} set={setText} />
            <select className="field" aria-label="Task type" value={task} onChange={(e) => setTask(e.target.value)}>
              <option value="">All task types</option>
              {TASK_ORDER.filter((t) => !section || TASK_SECTION[t] === section).map((t) => (
                <option key={t} value={t}>
                  {TASK_LABEL[t]}
                </option>
              ))}
            </select>
          </>
        )}
        {!expert && <HardToggle on={hardOnly} set={setHardOnly} />}
      </div>
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !rows ? (
        <Spinner />
      ) : view === "tasks" ? (
        <TaskList user={user} section={section} mode={mode} hardOnly={hard} expert={expert} exercises={rows} />
      ) : list.length ? (
        <ExerciseRows key={[space, section, hard, task, text].join("/")} list={list} href={(e) => `/u/${user}/drill/${e.id}?mode=${mode}`} />
      ) : (
        <Empty reset={reset}>No matching exercises</Empty>
      )}
      {hard && <p className="note">Hard only: multiple-choice and Build a Sentence exercises whose traps are all annotated, plus dense Complete the Words paragraphs. The correction names the trap you fell into.</p>}
    </>
  );
}

/** One row per task type with the results so far; Start lets the server pick the most useful exercise. */
function TaskList({ user, section, mode, hardOnly, expert, exercises }: { user: string; section: string | null; mode: Mode; hardOnly: boolean; expert: boolean; exercises: ExerciseRow[] }) {
  const { data, error } = useApi<{ metrics: Metric[] }>(`/api/users/${user}/progress`);
  const metric = new Map((data?.metrics ?? []).map((m) => [m.task_type, m]));
  return (
    <>
      {error != null && <ErrorBox error={error} />}
      <div className="exlist">
        {TASK_ORDER.filter((t) => !section || TASK_SECTION[t] === section).map((t) => {
          const m = metric.get(t);
          const Icon = SECTION_ICON[TASK_SECTION[t]]!;
          const n = exercises.filter((e) => e.task_type === t && (!hardOnly || e.hard)).length;
          return (
            <div key={t} className="row drill">
              <span className="glyph">
                <Icon size={19} />
              </span>
              <Link to={`/u/${user}/practice/${t}${expert ? "?space=expert" : ""}`} className="grow hover:underline">
                <b>{TASK_LABEL[t]}</b>
                <small>{(expert ? EXPERT_HINT : TASK_HINT)[t]}</small>
                <small>
                  {expert
                    ? `${count(n, "expert exercise")} · ${exercises.filter((e) => e.task_type === t && e.attempts).length} tried`
                    : `${count(n, hardOnly ? "hard exercise" : "exercise")} · ${m?.attempts ? `${m.attempts} done · recent ${pct(m.recent_accuracy)} · ${ago(m.last_practiced)}` : "not practised yet"}`}
                </small>
              </Link>
              <NextButton user={user} task={t} mode={mode} hard={hardOnly} expert={expert} disabled={!n} />
            </div>
          );
        })}
      </div>
    </>
  );
}

function NextButton({ user, task, mode, hard, expert, disabled, primary }: { user: string; task: TaskType; mode: Mode; hard: boolean; expert: boolean; disabled?: boolean; primary?: boolean }) {
  const [busy, setBusy] = useState(false);
  const { navigate } = useRouter();
  const toast = useToast();
  return (
    <button
      type="button"
      className={primary ? "primary" : "secondary"}
      disabled={busy || disabled}
      title={`Start the most useful ${TASK_LABEL[task]} exercise for you`}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await api.get<{ exercise_id: string | null }>(`/api/users/${user}/next?taskType=${task}${hard ? "&hard=1" : ""}${expert ? "&expert=1" : ""}`);
          if (r.exercise_id) return navigate(`/u/${user}/drill/${r.exercise_id}?mode=${mode}`);
          toast("No exercise available for this task.");
        } catch (e) {
          toast(e instanceof Error ? e.message : "Could not start");
        }
        setBusy(false);
      }}
    >
      Start <IconArrowRight />
    </button>
  );
}

export function PracticeTask({ user, task }: { user: string; task: string }) {
  const [mode, setMode] = useMode();
  const [hardOnly, setHardOnly] = useHardOnly();
  const [space, setSpace] = useState<Space>(spaceFromUrl);
  const [text, setText] = useState("");
  const { data, error, reload } = useApi<ExerciseRow[]>(`/api/exercises?taskType=${task}&userId=${user}`);
  const label = TASK_LABEL[task as TaskType] ?? task;
  const expert = space === "expert";
  const hard = hardOnly && !expert;
  useEffect(() => {
    window.history.replaceState(null, "", window.location.pathname + (expert ? "?space=expert" : ""));
  }, [expert]);
  const rows = (data ?? []).filter(inSpace(space));
  const list = rows.filter((e) => (!hard || e.hard) && fold(`${e.title} ${e.id}`).includes(fold(text)));
  return (
    <>
      <Link to={`/u/${user}/practice?${new URLSearchParams({ ...(TASK_SECTION[task as TaskType] ? { section: TASK_SECTION[task as TaskType] } : {}), ...(expert ? { space } : {}) })}`} className="textlink mb-4">
        <IconArrowLeft size={16} /> All exercises
      </Link>
      <PageTitle title={label} sub={(expert ? EXPERT_HINT : TASK_HINT)[task as TaskType]} right={<ModeToggle mode={mode} setMode={setMode} />} />
      <p className="note !-mt-4 mb-6">{MODE_TEXT[mode]}</p>
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : (
        <>
          <SectionHead title={expert ? "Expert exercises" : "Exercises"} tag={list.length}>
            <NextButton user={user} task={task as TaskType} mode={mode} hard={hard} expert={expert} disabled={!list.length} primary />
          </SectionHead>
          {expert && <ExpertNote />}
          <div className="filterbar">
            <SpaceTabs space={space} set={setSpace} />
            <SearchBox label="Search exercises" value={text} set={setText} />
            {!expert && <HardToggle on={hardOnly} set={setHardOnly} />}
          </div>
          {list.length ? (
            <ExerciseRows key={`${space}/${hard}/${text}`} list={list} href={(e) => `/u/${user}/drill/${e.id}?mode=${mode}`} />
          ) : (
            <Empty
              reset={() => {
                setText("");
                setHardOnly(false);
              }}
            >
              {hard && !rows.some((e) => e.hard) ? "No exercise of this task is tagged hard" : "No matching exercises"}
            </Empty>
          )}
        </>
      )}
    </>
  );
}
