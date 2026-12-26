import { useMemo } from "react";
import { useApi } from "../lib/useApi";
import { Link } from "../lib/router";
import { ExerciseRows, type ExerciseRow } from "../components/ExerciseRows";
import { IconArrowRight, IconReplay, IconScan } from "../components/icons";
import { MoreLink, Sculpture, SectionHead, Spotlight } from "../components/studio";
import { Spinner, ErrorBox, PageTitle, Bar } from "../components/ui";
import { toRevisit } from "../lib/revisit";
import { pct, ago, count } from "../lib/format";
import { useMode, ModeToggle } from "./Practice";
import { TASK_LABEL, type TaskType } from "../../../shared/schema";

interface FocusData {
  exercise_id: string | null;
  task_type?: TaskType;
  reason: string;
  weakness?: { tag: string; label: string; errors: number; opportunities: number } | null;
}
interface W {
  tag: string;
  label: string;
  errors: number;
  opportunities: number;
  rate: number;
  last_seen: string;
  task_types: TaskType[];
  sources?: string[];
}

interface ProgressData {
  weaknesses: W[];
  traps?: TrapRow[];
  attempts?: Array<{ exercise_id: string; accuracy: number | null; submitted_at: string }>;
}

export function Focus({ user }: { user: string }) {
  const [mode, setMode] = useMode();
  const f = useApi<FocusData>(`/api/users/${user}/focus`);
  const prog = useApi<ProgressData>(`/api/users/${user}/progress`);
  const bank = useApi<ExerciseRow[]>(`/api/exercises?userId=${user}`);
  const missed = useMemo(() => toRevisit(prog.data?.attempts ?? []), [prog.data]);
  const rows = useMemo(() => {
    const byId = new Map((bank.data ?? []).map((e) => [e.id, e]));
    return missed.flatMap((m) => byId.get(m.exercise_id) ?? []);
  }, [missed, bank.data]);
  const accuracy = new Map(missed.map((m) => [m.exercise_id, m]));
  const loaded = prog.data && bank.data;
  const next = f.data;
  return (
    <>
      <PageTitle title="Focus" sub="Your most costly recurring mistakes first, with spaced retries of the exercises you missed. A perfect score clears each one." right={<ModeToggle mode={mode} setMode={setMode} />} />
      {f.error ? (
        <ErrorBox error={f.error} onRetry={f.reload} />
      ) : (
        <Spotlight
          kicker={
            <>
              <IconScan size={17} /> Next targeted exercise
            </>
          }
          title={!next ? "…" : next.exercise_id && next.task_type ? TASK_LABEL[next.task_type] : "All clear."}
          art={<Sculpture type="target" />}
        >
          <p>{next?.reason ?? "Choosing from your error profile."}</p>
          <div className="line flex-wrap">
            {next?.exercise_id ? (
              <Link to={`/u/${user}/drill/${next.exercise_id}?mode=${mode}&from=focus`} className="start">
                Start review <IconArrowRight />
              </Link>
            ) : (
              next && (
                <Link to={`/u/${user}/practice`} className="start">
                  Explore practice <IconArrowRight />
                </Link>
              )
            )}
            <button type="button" className="textlink refresh" disabled={f.loading} onClick={() => void f.reload()}>
              <IconReplay size={15} /> Refresh
            </button>
          </div>
        </Spotlight>
      )}

      <SectionHead title="For review" tag={loaded ? rows.length : undefined}>
        <MoreLink to={`/u/${user}/progress`}>History</MoreLink>
      </SectionHead>
      {prog.error || bank.error ? (
        <ErrorBox error={prog.error ?? bank.error} onRetry={() => void Promise.all([prog.reload(), bank.reload()])} />
      ) : !loaded ? (
        <Spinner />
      ) : rows.length ? (
        <ExerciseRows
          list={rows}
          first={6}
          href={(e) => `/u/${user}/drill/${e.id}?mode=${mode}&from=focus`}
          detail={(e) => {
            const m = accuracy.get(e.id);
            return `${e.label} · last score ${pct(m?.accuracy)} · ${ago(m?.submitted_at)}`;
          }}
        />
      ) : (
        <p className="note !mt-0">{prog.data?.attempts?.length ? "No scored exercise left to revisit among your recent attempts." : "Missed questions will appear here after practice."}</p>
      )}

      <div className="analytics single">
        <section className="panel" aria-labelledby="errors-title">
          <h2 id="errors-title">Error profile</h2>
          <p className="note !-mt-2 mb-4">Last 30 days</p>
          {!prog.data?.weaknesses.length ? (
            <p className="text-sm text-dim">No errors recorded yet.</p>
          ) : (
            <div className="profilelist">
              {prog.data.weaknesses.map((w) => (
                <div key={w.tag}>
                  <div className="between">
                    <b>{w.label}</b>
                    <span title={`${count(w.errors, "error")} out of ${w.opportunities} opportunities`}>
                      {pct(w.rate)} · {w.errors}/{w.opportunities}
                    </span>
                  </div>
                  <Bar value={w.rate} />
                  <small>
                    {[...w.task_types.map((t) => TASK_LABEL[t]), ...(w.sources ?? []).filter((x) => x !== "traps").map((x) => (x === "vocabulary" ? "Vocabulary reviews" : x))].join(", ")} · {ago(w.last_seen)}
                  </small>
                </div>
              ))}
            </div>
          )}
        </section>
        <TrapProfile traps={prog.data?.traps} />
      </div>
    </>
  );
}

interface TrapRow {
  trap: string;
  label: string;
  hint: string;
  falls: number;
  opportunities: number;
  rate: number | null;
  task_types: TaskType[];
  last_seen: string | null;
}

/** Fall rate per trap on annotated multiple-choice questions and Build a Sentence items ("hard" exercises), last 30 days. */
function TrapProfile({ traps }: { traps: TrapRow[] | undefined }) {
  return (
    <section className="panel" aria-labelledby="traps-title">
      <h2 id="traps-title">Trap profile</h2>
      <p className="note !-mt-2 mb-4">
        Last 30 days. How often you chose a distractor built on each trap (an option, or a chunk in Build a Sentence), out of the items that offered it. Only exercises with annotated traps count (internal taxonomy, not an ETS classification).
      </p>
      {!traps?.length ? (
        <p className="text-sm text-dim">No annotated item answered yet. Try Practice with “Hard only”.</p>
      ) : (
        <div className="profilelist">
          {traps.map((t) => (
            <div key={t.trap}>
              <div className="between">
                <b>{t.label}</b>
                <span title={`${count(t.falls, "fall")} out of ${t.opportunities} opportunities`}>
                  {pct(t.rate)} · {t.falls}/{t.opportunities}
                </span>
              </div>
              <Bar value={t.rate} />
              <small>{t.hint}</small>
              <small>{t.task_types.map((x) => TASK_LABEL[x]).join(", ") || "—"}</small>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
