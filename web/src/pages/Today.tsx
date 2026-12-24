import { useState, type CSSProperties, type ReactNode } from "react";
import { useApi } from "../lib/useApi";
import { api } from "../lib/api";
import { Link, useRouter } from "../lib/router";
import { band, cap, count, SECTION_ORDER, SECTION_LABEL } from "../lib/format";
import { useStill } from "../lib/motion";
import { Spinner, ErrorBox, Notice, ConfidenceTag } from "../components/ui";
import {
  IconArrowUpRight,
  IconBook,
  IconCalendar,
  IconChart,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconFlame,
  IconLayers,
  IconLibrary,
  IconLock,
  IconMic,
  IconPlay,
  IconPlus,
  IconTarget,
  IconTimer,
  SECTION_ICON,
  type IconComponent,
} from "../components/icons";
import { Art } from "../components/Art";
import { IconBtn, MoreLink, SectionHead, SectionTiles, useToast } from "../components/studio";
import { DeckButton, Sound } from "../components/words";
import { cefrForBand } from "../../../shared/bands";
import { TASK_SECTION, type TaskType } from "../../../shared/schema";
import { inflectionsOf } from "../../../shared/vocab";
import { OfficialScoreForm } from "../components/OfficialScoreForm";
import { SectionBoundary } from "../components/SectionBoundary";
import { addDays, dayLabel, daysFrom, launchBlock, sessionSteps, setStepDone, type OfficialScore, type Plan, type PlanBlock, type ProjectionView } from "../lib/today";

interface DashboardData {
  projection: ProjectionView;
  last_full_simulation: { id: string } | null;
  active_simulation: { id: string; scope: string; length: string } | null;
  active_drill: { session?: { exercise_id: string; mode: string } } | { expired_attempt_id: string } | null;
}
interface TriageData {
  remaining: number;
  entries: Array<{ id: string; headword: string; ipa?: string; pos: string; cefr: string; tier: string; definition: string; translation_fr: string; example: string }>;
}

const greeting = (h: number) => (h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");

export function Today({ user }: { user: string }) {
  const plan = useApi<Plan>(`/api/users/${user}/plan`);
  const dash = useApi<DashboardData>(`/api/users/${user}/dashboard`);
  const official = useApi<{ scores: OfficialScore[] }>(`/api/users/${user}/official-scores`);
  const exercises = useApi<Array<{ section: string }>>("/api/exercises");
  const p = plan.data;
  const d = dash.data;
  const activeDrill = d?.active_drill && "session" in d.active_drill ? d.active_drill.session : null;
  const noDiagnostic = d != null && official.data != null && !d.last_full_simulation && (official.data.scores ?? []).length === 0;
  const counts = exercises.data && exercises.data.reduce<Record<string, number>>((a, e) => ({ ...a, [e.section]: (a[e.section] ?? 0) + 1 }), {});

  return (
    <>
      <SectionBoundary name="Header" onRetry={plan.reload}>
        <Cover user={user} plan={p} />
      </SectionBoundary>
      <div className="frame homebase">
        {plan.error != null && (
          <div className="mb-8">
            <ErrorBox error={plan.error} onRetry={plan.reload} />
          </div>
        )}
        {d && (d.active_simulation || activeDrill) && (
          <div className="mb-8">
            <Notice tone="warn">
              {d.active_simulation && (
                <>
                  Unfinished {d.active_simulation.scope} simulation.{" "}
                  <Link to={`/u/${user}/sim/${d.active_simulation.id}`} className="underline underline-offset-4">
                    Resume
                  </Link>{" "}
                </>
              )}
              {activeDrill && (
                <>
                  Unfinished {activeDrill.mode} drill.{" "}
                  <Link to={`/u/${user}/drill/${activeDrill.exercise_id}?mode=${activeDrill.mode}`} className="underline underline-offset-4">
                    Resume
                  </Link>
                </>
              )}
            </Notice>
          </div>
        )}
        <div className="dashboard">
          <SectionBoundary name="Today's plan" onRetry={plan.reload}>
            <Agenda user={user} plan={p} failed={plan.error != null} onPlan={plan.setData} />
          </SectionBoundary>
          <SectionBoundary name="Daily word">
            <DailyWord user={user} />
          </SectionBoundary>
          <SectionBoundary name="Exam countdown" onRetry={plan.reload}>
            <ExamGoal user={user} plan={p} />
          </SectionBoundary>
        </div>

        <SectionHead title="Practice by section">
          <MoreLink to={`/u/${user}/practice`}>All exercises</MoreLink>
        </SectionHead>
        <SectionTiles counts={counts} href={(s) => `/u/${user}/practice?section=${s}`} />

        <SectionHead title="Your path">
          <MoreLink to={`/u/${user}/progress`}>Progress</MoreLink>
        </SectionHead>
        <div className="space-y-5">
          {noDiagnostic && (
            <SectionBoundary name="Before anything else" onRetry={official.reload}>
              <BeforeAnything user={user} onSaved={official.reload} />
            </SectionBoundary>
          )}
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <SectionBoundary name="Projected bands" onRetry={dash.reload}>
              {dash.error ? <ErrorBox error={dash.error} onRetry={dash.reload} /> : d ? <Unlock projection={d.projection} /> : <Spinner />}
            </SectionBoundary>
            {p && (
              <SectionBoundary name="Streak" onRetry={plan.reload}>
                <StreakCard plan={p} />
              </SectionBoundary>
            )}
          </div>
          {p?.road && (
            <SectionBoundary name="The road to the exam" onRetry={plan.reload}>
              <Road plan={p} road={p.road} />
            </SectionBoundary>
          )}
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- 1. cover

/** What the main button of the cover does, in every state of the day. */
function nextAction(user: string, plan: Plan | null): { label: string; to: string; icon: IconComponent; title: string; sub: string } | null {
  if (!plan) return null;
  const home = `/u/${user}`;
  if (plan.status === "exam_day") return { label: "View progress", to: `${home}/progress`, icon: IconChart, title: "Exam day", sub: "No training today. Good luck!" };
  if (plan.status !== "active")
    return {
      label: "Set exam date",
      to: `${home}/settings`,
      icon: IconCalendar,
      title: plan.status === "past" ? "Exam date passed" : "No exam date yet",
      sub: "The daily plan is built from it",
    };
  const { base, baseDone, current, doneCount } = sessionSteps(plan);
  if (!current) return { label: "View progress", to: `${home}/progress`, icon: IconChart, title: "Session complete", sub: `${count(doneCount, "step")} done` };
  const minutes = current.minutes?.total;
  const step = baseDone ? "Optional" : `Step ${base.indexOf(current) + 1} of ${base.length}`;
  return {
    label: baseDone ? "Bonus round" : doneCount ? "Continue session" : "Start session",
    to: `${home}/session`,
    icon: IconPlay,
    title: current.label,
    sub: minutes ? `${step} · ≈ ${minutes} min` : step,
  };
}

function Cover({ user, plan }: { user: string; plan: Plan | null }) {
  const [still] = useStill(user);
  const now = new Date();
  const next = nextAction(user, plan);
  const Icon = next?.icon;
  return (
    <section className="cover">
      <div className="frame inside">
        <Art still={still} />
        <div className="greet">
          <div className="stamp">
            <IconCalendar size={15} />
            {now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
            <span />
            <Link to={`/u/${user}/progress`} title="Days in a row with the base of the session done">
              <IconFlame size={16} />
              {plan ? `${plan.streak ?? 0} day streak` : "Streak"}
            </Link>
          </div>
          <h1>
            {greeting(now.getHours())},<br />
            <i>{user}.</i>
          </h1>
          <div className="call">
            {next && Icon && (
              <>
                <Link to={next.to} className="start">
                  <Icon size={15} fill={Icon === IconPlay ? "currentColor" : "none"} />
                  {next.label}
                </Link>
                <div>
                  <strong>{next.title}</strong>
                  <small>{next.sub}</small>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- 2. plan of the day

function stepMeta(b: PlanBlock) {
  const parts: string[] = [];
  if (b.detail) parts.push(b.detail);
  if (b.items != null && b.launch?.kind !== "simulation") parts.push(count(b.items, "exercise"));
  if (b.mode === "practice") parts.push("clock hidden");
  if (b.mode === "strict") parts.push("timed");
  if (b.correction) parts.push(`then ${b.correction.label.toLowerCase()}`);
  return parts.join(" · ");
}

function stepIcon(b: PlanBlock): IconComponent {
  if (b.launch?.kind === "vocab") return IconLibrary;
  if (b.launch?.kind === "shadowing") return IconMic;
  if (b.launch?.kind === "simulation") return IconTimer;
  return SECTION_ICON[TASK_SECTION[b.task as TaskType] ?? ""] ?? IconLayers;
}

function Agenda({ user, plan, failed, onPlan }: { user: string; plan: Plan | null; failed: boolean; onPlan: (p: Plan) => void }) {
  const { navigate } = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  if (!plan)
    return (
      <section className="agenda">
        <div className="between">
          <h2>Today’s plan</h2>
        </div>
        {failed ? <p className="note">The plan could not be loaded.</p> : <Spinner />}
      </section>
    );
  if (plan.status !== "active") return <FreeAgenda user={user} plan={plan} />;

  const { base, bonus, baseDone, current, doneCount } = sessionSteps(plan);
  const toggle = async (b: PlanBlock) => {
    setBusy(b.id);
    try {
      onPlan(await setStepDone(user, plan.date, b.id, !b.done));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(null);
    }
  };
  const open = async (b: PlanBlock) => {
    setBusy(b.id);
    const err = await launchBlock(user, b.launch, navigate);
    setBusy(null);
    if (err) toast(err);
  };
  return (
    <section className="agenda" aria-labelledby="plan-title">
      <div className="between">
        <h2 id="plan-title">Today’s plan</h2>
        <span className="subtle tally" title={plan.phase ? `${plan.phase.label}: ${plan.phase.goal}` : undefined}>
          <span className="miniGauge" style={{ "--degree": `${(doneCount / Math.max(1, base.length)) * 360}deg` } as CSSProperties} aria-hidden />
          {doneCount} / {base.length}
          <span className="sr-only">steps done</span>
        </span>
      </div>
      <ol>
        {[...base, ...(bonus ? [bonus] : [])].map((b) => {
          const locked = b === bonus && !baseDone;
          const Icon = stepIcon(b);
          return (
            <li key={b.id} className={`task ${b.done ? "complete" : ""} ${locked ? "locked" : ""}`} aria-current={b === current ? "step" : undefined}>
              <button
                type="button"
                className="glyph"
                aria-pressed={b.done}
                disabled={locked || busy != null}
                onClick={() => void toggle(b)}
                aria-label={locked ? `${b.label}: locked until the base is done` : `${b.done ? "Unmark" : "Mark"} “${b.label}” as done`}
                title={locked ? "Unlocks when the base steps are done" : b.done ? "Done: click to undo" : "Mark as done"}
              >
                {b.done ? <IconCheck /> : locked ? <IconLock /> : <Icon />}
                {!b.done && !locked && <IconCheck className="tick" />}
              </button>
              <button type="button" className="open" disabled={locked || busy != null || !b.launch} onClick={() => void open(b)}>
                <span className="grow">
                  <strong>{b.label}</strong>
                  <small>{locked ? "Bonus round · unlocks after the base steps" : b === bonus ? `Bonus round · ${stepMeta(b)}` : stepMeta(b)}</small>
                </span>
                {b.minutes?.total != null && <span className="duration">{b.minutes.total} min</span>}
                <IconChevronRight size={17} />
              </button>
            </li>
          );
        })}
      </ol>
      {base.map((b) => b.diagnostic && !b.done && <p key={b.id} className="note">{b.diagnostic.note}</p>)}
      <p className="note">Internal training schedule, not an ETS recommendation.</p>
    </section>
  );
}

/** Without a plan (no exam date, exam day, date passed): why, and what stays available. */
function FreeAgenda({ user, plan }: { user: string; plan: Plan }) {
  const text =
    plan.status === "exam_day"
      ? "Rest today. Set the next date afterwards if you plan another sitting."
      : plan.status === "past"
        ? `Your exam date (${dayLabel(plan.exam_date!, { day: "numeric", month: "long" })}) has passed. The plan is built backwards from the next one.`
        : "The daily steps are built backwards from your exam date. Until then, pick your own.";
  const links: Array<[string, string, string, IconComponent]> = [
    ["Vocabulary reviews", "Daily session", "/vocab/session", IconLibrary],
    ["Shadowing", "Repeat short recorded segments", "/shadowing", IconMic],
    ["Practice", "Choose an exercise", "/practice", IconBook],
  ];
  return (
    <section className="agenda" aria-labelledby="plan-title">
      <div className="between">
        <h2 id="plan-title">Today’s plan</h2>
      </div>
      <p className="note !mt-0 mb-2">{text}</p>
      {plan.status !== "exam_day" &&
        links.map(([label, detail, to, Icon]) => (
          <div key={to} className="task">
            <span className="glyph">
              <Icon />
            </span>
            <Link to={`/u/${user}${to}`} className="open">
              <span className="grow">
                <strong>{label}</strong>
                <small>{detail}</small>
              </span>
              <IconChevronRight size={17} />
            </Link>
          </div>
        ))}
    </section>
  );
}

// ---------------------------------------------------------------- 3. daily word

const WORDS = 5;

/** The next words of the introduction order: read, listen, translate, then sort them like the Triage does. */
function DailyWord({ user }: { user: string }) {
  const { data, error, reload } = useApi<TriageData>(`/api/users/${user}/vocab/triage?limit=${WORDS}`);
  const toast = useToast();
  const [index, setIndex] = useState(0);
  const [french, setFrench] = useState(false);
  const [sorted, setSorted] = useState<Record<string, "deck" | "known">>({});
  const [busy, setBusy] = useState(false);
  const entries = data?.entries ?? [];
  const w = entries[index];
  const mark = (id: string, v: "deck" | "known" | null) =>
    setSorted(({ [id]: _, ...rest }) => (v ? { ...rest, [id]: v } : rest));
  const turn = (d: number) => {
    setFrench(false);
    setIndex((index + d + entries.length) % entries.length);
  };
  const known = async () => {
    if (!w) return;
    const on = sorted[w.id] === "known";
    setBusy(true);
    try {
      if (on) await api.del(`/api/users/${user}/vocab/triage/${w.id}`);
      else await api.post(`/api/users/${user}/vocab/triage`, { entryId: w.id, decision: "known" });
      mark(w.id, on ? null : "known");
      toast(on ? "Back among the new words" : `“${w.headword}” will not come as a new card`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="word" aria-labelledby="word-title">
      <div className="between">
        <h2 id="word-title">Daily word</h2>
        {w && <DeckButton key={w.id} user={user} id={w.id} on={sorted[w.id] === "deck"} onChange={(on) => mark(w.id, on ? "deck" : null)} />}
      </div>
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : !w ? (
        <p className="note">Every word of your introduction order is sorted or already in your deck.</p>
      ) : (
        <>
          <div className="fade wordcontent" key={w.id}>
            <div className="line">
              <Link to={`/u/${user}/vocab/entry/${w.id}`} title="Open the entry">
                <i>{w.headword}</i>
              </Link>
              <Sound word={w.headword} />
            </div>
            <div className="line phon">
              {w.ipa && (
                <>
                  {w.ipa}
                  <b>·</b>
                </>
              )}
              {w.pos} <span className="tag">{w.cefr}</span>
            </div>
            <p key={String(french)} className="fade" lang={french ? "fr" : undefined}>
              {french ? w.translation_fr : `${cap(w.definition).replace(/\.$/, "")}.`}
            </p>
            <p className="example">{boldEntry(w.example, w.headword)}</p>
          </div>
          <div className="between">
            <button type="button" className="textlink" onClick={() => setFrench(!french)}>
              {french ? "Show definition" : "Translate to French"}
            </button>
            <div className="line pager">
              <IconBtn label="Previous word" disabled={entries.length < 2} onClick={() => turn(-1)}>
                <IconChevronLeft />
              </IconBtn>
              {index + 1} / {entries.length}
              <IconBtn label="Next word" disabled={entries.length < 2} onClick={() => turn(1)}>
                <IconChevronRight />
              </IconBtn>
            </div>
          </div>
          <div className="between sortword">
            <button type="button" className="textlink" aria-pressed={sorted[w.id] === "known"} disabled={busy || sorted[w.id] === "deck"} onClick={() => void known()}>
              <IconCheck size={15} /> {sorted[w.id] === "known" ? "Known: undo" : "I’d use it already"}
            </button>
            <Link to={`/u/${user}/vocab/triage`} className="textlink" title={`${data.remaining} new words left in your introduction order, an internal selection`}>
              Triage <IconArrowUpRight size={15} />
            </Link>
          </div>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- 4. exam countdown

const TICKS = 31;

function ExamGoal({ user, plan }: { user: string; plan: Plan | null }) {
  const settings = `/u/${user}/settings`;
  const left = plan?.status === "active" ? plan.days_left : plan?.status === "exam_day" ? 0 : null;
  const horizon = Math.max(TICKS - 1, left ?? 0);
  const today = left == null ? null : Math.round((TICKS - 1) * (1 - left / horizon));
  return (
    <section className="goal" aria-labelledby="goal-title">
      <div className="between">
        <h2 id="goal-title">Exam countdown</h2>
        <Link to={settings} className="iconbtn" title="Edit exam goal" aria-label="Edit exam goal">
          <IconArrowUpRight />
        </Link>
      </div>
      {!plan ? (
        <Spinner />
      ) : (
        <>
          <Link to={settings} className="countface">
            {left == null ? (
              <h3>
                Set your <i>{plan.status === "past" ? "next date." : "date."}</i>
              </h3>
            ) : left === 0 ? (
              <h3>
                Exam <i>day.</i>
              </h3>
            ) : (
              <div>
                <strong>{left}</strong> {left === 1 ? "day" : "days"} left
              </div>
            )}
            <small>
              {left == null
                ? plan.status === "past"
                  ? `${dayLabel(plan.exam_date!, { day: "numeric", month: "long", year: "numeric" })} has passed`
                  : "Choose a date in Settings"
                : dayLabel(plan.exam_date!, { day: "numeric", month: "long", year: "numeric" })}
              {plan.phase && ` · ${plan.phase.label} phase`}
            </small>
          </Link>
          <div className="ruler" role="img" aria-label={left == null ? "No exam date" : `${count(left, "day")} left, on a scale of the final ${horizon} days`}>
            {Array.from({ length: TICKS }, (_, i) => (
              <span key={i} className={today == null ? "" : i >= today ? "ahead" : "behind"} />
            ))}
          </div>
          <Link to={settings} className="goalband">
            <IconTarget size={17} /> Target band{" "}
            <b>
              {band(plan.target_band)} <span>·</span> {cefrForBand(plan.target_band)}
            </b>
          </Link>
          {plan.checkpoint && (
            <p className="note checkpoint">
              {plan.checkpoint.label}: {dayLabel(plan.checkpoint.date, { day: "numeric", month: "short" })}
              {plan.checkpoint.in_days > 0 ? ` (in ${count(plan.checkpoint.in_days, "day")})` : ""}
            </p>
          )}
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- 5. week

function StreakCard({ plan }: { plan: Plan }) {
  const w = plan.week_days;
  if (!w)
    return (
      <section className="card p-6" aria-labelledby="streak-title">
        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-semibold tabular-nums">{plan.streak ?? 0}</span>
          <span id="streak-title" className="text-sm font-semibold text-dim">
            {plan.streak === 1 ? "day" : "days"} in a row
          </span>
        </div>
        <p className="mt-3 text-xs text-dim">The days of this week are not available from the server yet.</p>
      </section>
    );
  const done = new Set(w.done ?? []);
  const days = Array.from({ length: 7 }, (_, i) => addDays(w.start, i));
  return (
    <section className="card p-6" aria-labelledby="streak-title">
      <div className="flex items-baseline gap-2">
        <span className="text-4xl font-semibold tabular-nums">{plan.streak ?? 0}</span>
        <span id="streak-title" className="text-sm font-semibold text-dim">
          {plan.streak === 1 ? "day" : "days"} in a row
        </span>
      </div>
      <ul className="mt-4 grid grid-cols-7 gap-1 text-center" aria-label="This week">
        {days.map((d) => {
          const isToday = d === w.today;
          const isDone = done.has(d);
          const past = d < w.today;
          const state = isDone ? "done" : isToday ? "today" : past ? "missed" : "upcoming";
          return (
            <li key={d} className="flex flex-col items-center gap-1.5">
              <span className="text-[11px] font-semibold text-dim">{dayLabel(d, { weekday: "narrow" })}</span>
              <span
                title={`${dayLabel(d, { weekday: "long", day: "numeric", month: "short" })}: ${state}`}
                className={`h-6 w-6 rounded-full ${
                  isDone ? `bg-accent ${isToday ? "ring-2 ring-accent ring-offset-2 ring-offset-card" : ""}` : isToday ? "border-[3px] border-accent" : past ? "bg-line" : "border-2 border-line"
                }`}
              />
              <span className="sr-only">{`${dayLabel(d, { weekday: "long" })}: ${state}`}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-dim">Filled = base done · ring = today · grey = missed</p>
    </section>
  );
}

// ---------------------------------------------------------------- 6. projected bands

function Unlock({ projection }: { projection: ProjectionView | undefined }) {
  if (!projection?.sections)
    return (
      <section className="card p-6 sm:p-8">
        <h2>Unlock your projected band</h2>
        <p className="mt-2 text-sm text-muted">No projection is available from the server yet.</p>
      </section>
    );
  const unlocked = SECTION_ORDER.filter((s) => projection.sections[s]?.band != null).length;
  return (
    <section className="card p-6 sm:p-8" aria-labelledby="unlock-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="unlock-title">
          Unlock your projected band
        </h2>
        <span className="text-sm font-semibold text-dim">
          {projection.overall.band != null ? (
            <>
              Overall <span className="text-text">{band(projection.overall.band)}</span> · target {band(projection.target_band)}
            </>
          ) : (
            `${unlocked}/4 sections unlocked · target ${band(projection.target_band)}`
          )}
        </span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SECTION_ORDER.map((s) => {
          const e = projection.sections[s];
          if (!e)
            return (
              <div key={s} className="tile p-5">
                <span className="label">{SECTION_LABEL[s]}</span>
                <div className="mt-2 text-3xl font-semibold text-dim">—</div>
                <p className="mt-2 text-xs text-muted">No data for this section.</p>
              </div>
            );
          const locked = e.band == null;
          const min = e.min_n ?? 0;
          const unit = s === "reading" || s === "listening" ? "scored item" : "scored response";
          const left = Math.max(0, min - e.n);
          return (
            <div key={s} className="tile p-5">
              <div className="flex items-center justify-between">
                <span className="label">{SECTION_LABEL[s]}</span>
                {locked && <IconLock size={16} title="locked" className="text-dim" />}
              </div>
              {locked ? (
                <>
                  <div className="mt-2 text-3xl font-semibold text-dim" aria-label="no projection yet">
                    ?.?
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={min} aria-valuenow={Math.min(e.n, min)} aria-label={`${SECTION_LABEL[s]} data`}>
                    <div className="h-full rounded-full bg-accent" style={{ width: `${min ? Math.min(1, e.n / min) * 100 : 0}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    {e.n}/{min} · {left > 0 ? `${left} more ${unit}${left === 1 ? "" : "s"} needed` : `needs more ${unit}s`}
                    {left > 0 && unit === "scored response" && <span className="block text-dim">AI evaluation, transcripts or self-ratings</span>}
                  </p>
                </>
              ) : (
                <>
                  <div className={`mt-2 text-3xl font-semibold tabular-nums`}>{band(e.band)}</div>
                  <div className="mt-1 text-xs font-semibold text-dim">{e.range && e.range[0] !== e.range[1] ? `range ${band(e.range[0])}–${band(e.range[1])}` : "narrow range"}</div>
                  <ConfidenceTag c={e.confidence} />
                </>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-dim">{projection.disclaimer}</p>
    </section>
  );
}

// ---------------------------------------------------------------- 7. road to the exam

/** `celebrate` (session end screen): today's dot lights up. */
export function Road({ plan, road, celebrate }: { plan: Plan; road: NonNullable<Plan["road"]>; celebrate?: boolean }) {
  const n = daysFrom(road.start, road.exam_date) + 1;
  const days = Array.from({ length: n }, (_, i) => addDays(road.start, i));
  const done = new Set(road.done);
  const checkpoints = new Map(road.checkpoints.map((c) => [c.date, c.label]));
  const today = plan.date;
  const examLabel = dayLabel(road.exam_date, { day: "numeric", month: "long" });
  const doneCount = days.filter((d) => done.has(d)).length;
  const dot = (d: string) => {
    if (d === road.exam_date) return { cls: "h-4 w-4 bg-accent ring-2 ring-accent ring-offset-2 ring-offset-card", state: "exam day" };
    if (done.has(d)) return { cls: `h-3.5 w-3.5 bg-accent ${d === today ? `ring-4 ring-ring ${celebrate ? "motion-safe:animate-light" : ""}` : ""}`, state: "base done" };
    if (d === today) return { cls: "h-4 w-4 border-[3px] border-accent ring-4 ring-ring", state: "today" };
    if (checkpoints.has(d)) return { cls: "h-3.5 w-3.5 border-2 border-dashed border-text", state: `checkpoint: ${checkpoints.get(d)}` };
    if (d < today) return { cls: "h-3 w-3 bg-line", state: "missed" };
    return { cls: "h-3 w-3 border-2 border-ring", state: "upcoming" };
  };
  const span = (from: string, to: string) => daysFrom(from, to) + 1;
  return (
    <section className="card p-6 sm:p-8" aria-labelledby="road-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="road-title">
          The road to {examLabel}
        </h2>
        <span className="text-sm font-semibold text-dim">
          {doneCount} of {days.filter((d) => d <= today).length} days with the base done
        </span>
      </div>
      <div className="relative mt-5 overflow-x-auto pb-2">
        <div style={{ minWidth: n * 18 }}>
          <div className="grid items-center" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} role="img" aria-label={`${n} days from ${dayLabel(road.start, { day: "numeric", month: "long" })} to the exam; ${doneCount} with the base done`}>
            {days.map((d) => {
              const s = dot(d);
              return (
                <span key={d} className="flex h-7 items-center justify-center" title={`${dayLabel(d, { weekday: "short", day: "numeric", month: "short" })}: ${s.state}`}>
                  <span className={`block rounded-full ${s.cls}`} />
                </span>
              );
            })}
          </div>
          <div className="mt-3 flex gap-0.5" aria-label="Phases">
            {road.phases.map((ph) => {
              const current = plan.phase?.id === ph.id;
              const lastPhase = ph === road.phases[road.phases.length - 1];
              return (
                <div
                  key={ph.id}
                  style={{ flexGrow: span(ph.from, ph.to) + (lastPhase ? 1 : 0), flexBasis: 0 }}
                  className={`min-w-0 rounded-full px-3 py-1.5 text-[11px] font-semibold ${current ? "bg-accent text-on-accent" : "bg-pill text-muted"}`}
                  title={`${ph.label}: ${dayLabel(ph.from, { day: "numeric", month: "short" })} – ${dayLabel(ph.to, { day: "numeric", month: "short" })}`}
                >
                  <span className="block truncate">
                    {ph.label}
                    {current && <span className="sr-only"> (current phase)</span>}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-dim" aria-label="Legend">
        <Legend dot="h-3.5 w-3.5 bg-accent">Base done</Legend>
        <Legend dot="h-4 w-4 border-[3px] border-accent ring-4 ring-ring">Today</Legend>
        <Legend dot="h-3.5 w-3.5 border-2 border-dashed border-text">Checkpoint (full test)</Legend>
        <Legend dot="h-3 w-3 bg-line">Missed</Legend>
        <Legend dot="h-3 w-3 border-2 border-ring">Upcoming</Legend>
        <Legend dot="h-4 w-4 bg-accent ring-2 ring-accent ring-offset-2 ring-offset-card">Exam</Legend>
        <li className="flex items-center gap-2">
          <span className="inline-block h-3 w-6 rounded-full bg-accent" /> Current phase
        </li>
      </ul>
    </section>
  );
}

function Legend({ dot, children }: { dot: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span className="flex h-5 w-5 items-center justify-center">
        <span className={`block rounded-full ${dot}`} />
      </span>
      {children}
    </li>
  );
}

// ---------------------------------------------------------------- 8. example of a word

const SKIP = new Set(["a", "an", "the", "sth", "sb", "someone", "something", "one's", "x", "y"]);

/** Splits an example and bolds the words of the entry (any regular or listed irregular form, in order). */
export function boldEntry(example: string, headword: string): ReactNode[] {
  const parts = example.split(/([A-Za-z][A-Za-z'’-]*)/);
  const sets = headword
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w && !SKIP.has(w))
    .map((w) => inflectionsOf(w));
  const words = parts.map((_, i) => i).filter((i) => i % 2 === 1);
  const norm = (i: number) => parts[i]!.toLowerCase().replace(/’/g, "'");
  let hit = new Set<number>();
  for (let s = 0; s < words.length && sets.length && !hit.size; s++) {
    if (!sets[0]!.has(norm(words[s]!))) continue;
    const chosen = [words[s]!];
    let pos = s;
    for (let k = 1; k < sets.length; k++) {
      let found = -1;
      for (let j = pos + 1; j < Math.min(words.length, pos + 6); j++) if (sets[k]!.has(norm(words[j]!))) { found = j; break; }
      if (found < 0) break;
      chosen.push(words[found]!);
      pos = found;
    }
    if (chosen.length === sets.length) hit = new Set(chosen);
  }
  return parts.map((t, i) => (hit.has(i) ? <strong key={i} className="font-semibold text-text">{t}</strong> : <span key={i}>{t}</span>));
}

// ---------------------------------------------------------------- 9. before anything else

function BeforeAnything({ user, onSaved }: { user: string; onSaved: () => void }) {
  const { navigate } = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const startSim = async () => {
    setBusy(true);
    setErr(await launchBlock(user, { kind: "simulation", scope: "full", length: "full" }, navigate));
    setBusy(false);
  };
  return (
    <section className="card p-6 sm:p-8" aria-labelledby="before-title">
      <h2 id="before-title">
        Before anything else
      </h2>
      <p className="mt-2 text-sm text-muted">The plan needs a starting point. Take a full simulation, or enter the four section bands of an official ETS test you have already taken.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button className="btn btn-primary" disabled={busy} onClick={startSim}>
          Start a full simulation
        </button>
        <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>
          I have official ETS scores
        </button>
      </div>
      {open && <OfficialScoreForm user={user} onSaved={onSaved} />}
      {err && <p className="mt-3 text-sm font-semibold text-text">{err}</p>}
    </section>
  );
}
