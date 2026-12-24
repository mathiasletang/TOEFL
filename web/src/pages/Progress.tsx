import { useApi } from "../lib/useApi";
import { Link } from "../lib/router";
import { localDay, summarize, type ActivityRow, type Period } from "../lib/activity";
import { band, count, pct, ago, secs, SECTION_ORDER, SECTION_LABEL } from "../lib/format";
import { More, SectionHead, Tabs } from "../components/studio";
import { Spinner, ErrorBox, PageTitle, Bar, ConfidenceTag } from "../components/ui";
import { BandChart } from "../components/Charts";
import { ERROR_TAG_LABELS } from "../../../shared/errors";
import { TASK_LABEL, type TaskType } from "../../../shared/schema";
import { dayLabel, localToday, type OfficialScore, type ProjectionView } from "../lib/today";
import { api } from "../lib/api";
import { useState, type CSSProperties } from "react";
import { OfficialScoreForm } from "../components/OfficialScoreForm";
import { IconArrowRight, IconArrowUpRight, IconCalendar, IconCheck, IconClock, IconDot, IconLayers, IconTarget, IconX, SECTION_ICON } from "../components/icons";

interface ProgressData {
  /** Absent from servers older than the studio interface. */
  activity?: ActivityRow[];
  projection: ProjectionView;
  metrics: Array<{ task_type: TaskType; label: string; section: string; attempts: number; items: number; recent_accuracy: number | null; ewma: number | null; trend: number | null; mean_seconds_per_item: number | null; target_seconds_per_item: number | null; last_practiced: string | null; timing_violations_7d: number }>;
  weaknesses: Array<{ tag: string; label: string; errors: number; opportunities: number; rate: number }>;
  recommendations: Array<{ task_type: TaskType; label: string; priority: number; reason: string; factors: Record<string, number> }>;
  trends: { projections: Array<{ day: string; overall: number | null; reading: number | null; listening: number | null; writing: number | null; speaking: number | null }> };
  recent_vs_historical: Array<{ task_type: TaskType; label: string; recent: number | null; recent_n: number; earlier: number | null; earlier_n: number }>;
  ready_gate: { ready: boolean; target: number; checks: Array<{ id: string; label: string; status: string; detail: string }>; note: string };
  attempts: Array<{ id: string; task_type: TaskType; exercise_id: string; mode: string; simulation_id: string | null; submitted_at: string; elapsed_ms: number; raw_score: number | null; max_score: number; accuracy: number | null; pending: number; timed_out: number; timing_violation: number; error_tags: string[] }>;
}

export function Progress({ user }: { user: string }) {
  const { data, error, reload } = useApi<ProgressData>(`/api/users/${user}/progress`);
  const [period, setPeriod] = useState<Period>("all");
  const [day, setDay] = useState<string | null>(null);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Spinner />;
  const g = data.ready_gate;
  const now = summarize(data.activity ?? [], period, localToday());
  const busiest = Math.max(1, ...now.week.map((d) => d.attempts));
  const stats = [
    ["Exercises", now.attempts.toLocaleString("en-US"), IconLayers],
    ["Accuracy", pct(now.accuracy), IconTarget],
    ["Time spent", now.ms && now.ms < 60000 ? secs(now.ms) : now.ms >= 36e5 ? `${(now.ms / 36e5).toFixed(1)} h` : `${Math.round(now.ms / 60000)} min`, IconClock],
    ["Active days", String(now.days), IconCalendar],
  ] as const;
  return (
    <>
      <PageTitle
        title="Progress"
        sub="Computed from your stored attempts. Band estimates are internal training projections, not official scores."
        right={<Tabs label="Period" items={["week", "all"] as const} value={period} set={setPeriod} names={{ week: "7 days", all: "All time" }} />}
      />
      <div className="four stats" key={period}>
        {stats.map(([label, value, Icon], i) => (
          <div className="panel stat" key={label} style={{ "--i": i } as CSSProperties}>
            <small className="line">
              <Icon size={17} />
              {label}
            </small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="analytics">
        <section className="panel" aria-labelledby="activity-title">
          <div className="between">
            <h2 id="activity-title">Daily activity</h2>
            <small>Last 7 days</small>
          </div>
          <div className="bars">
            {now.week.map((d) => (
              <button
                key={d.date}
                type="button"
                aria-pressed={d.date === day}
                title={`${dayLabel(d.date, { month: "short", day: "numeric" })} · ${count(d.attempts, "exercise")}. Click to filter the history.`}
                aria-label={`${dayLabel(d.date, { weekday: "long" })}: ${count(d.attempts, "exercise")}`}
                onClick={() => setDay(d.date === day ? null : d.date)}
              >
                <span>{d.attempts}</span>
                <div>
                  <b style={{ height: `${Math.max((d.attempts / busiest) * 100, 2)}%` }} />
                </div>
                <small>{dayLabel(d.date, { weekday: "short" })}</small>
              </button>
            ))}
          </div>
        </section>
        <section className="panel" aria-labelledby="accuracy-title">
          <h2 id="accuracy-title">Section accuracy</h2>
          {SECTION_ORDER.map((s) => {
            const v = now.bySection(s);
            const Icon = SECTION_ICON[s]!;
            return (
              <Link key={s} to={`/u/${user}/practice?section=${s}`} className="accuracy" title={`Practice ${s}`}>
                <Icon size={17} />
                <span>{SECTION_LABEL[s]}</span>
                <div className="meter">
                  <b style={{ width: `${(v ?? 0) * 100}%` }} />
                </div>
                <b>{pct(v)}</b>
              </Link>
            );
          })}
        </section>
      </div>
      <p className="note">Accuracy covers automatically scored questions only: essays and oral answers are left out.</p>

      <SectionHead title="Bands and readiness" />
      <div className="space-y-5">
      <OfficialAnchor user={user} projection={data.projection} />

      <div className="card p-6">
        <div className="mb-3 flex items-center justify-between">
          <h3>Readiness gate — target {band(g.target)}</h3>
          <span className={`chip ${g.ready ? "border-accent bg-accent text-on-accent" : ""}`}>{g.ready ? <IconCheck size={13} /> : <IconX size={13} />}{g.ready ? "READY" : "NOT READY"}</span>
        </div>
        <div className="grid gap-x-8 gap-y-1.5 md:grid-cols-2">
          {g.checks.map((c) => (
            <div key={c.id} className="flex items-start gap-2 text-[13px]">
              <span className={`mt-0.5 ${c.status === "insufficient" ? "text-dim" : "text-text"}`}>
                {c.status === "pass" ? <IconCheck size={16} title="passed" /> : c.status === "fail" ? <IconX size={16} title="not passed" /> : <IconDot size={16} title="no data yet" />}
              </span>
              <span className="flex-1">
                {c.label}
                <span className="ml-2 text-xs text-dim">{c.detail}</span>
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-dim">{g.note}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        {SECTION_ORDER.map((s) => {
          const e = data.projection.sections[s]!;
          return (
            <div key={s} className="card p-5">
              <div className="label">{SECTION_LABEL[s]}</div>
              <div className="text-2xl font-semibold tabular-nums">{band(e.band)}</div>
              <ConfidenceTag c={e.confidence} />
              <p className="mt-1 text-[11px] text-dim">{e.evidence}</p>
            </div>
          );
        })}
      </div>

      <div className="card p-6">
        <h3 className="mb-3">Projected bands over time</h3>
        <BandChart points={data.trends.projections} target={data.projection.target_band} />
      </div>

      <div className="card overflow-x-auto p-5">
        <h3 className="mb-3">Task metrics</h3>
        <table className="w-full min-w-[720px] text-[13px]">
          <thead>
            <tr className="text-left text-xs text-dim">
              <th className="py-1">Task</th>
              <th>Attempts</th>
              <th>Recent (30 items)</th>
              <th className="w-28" />
              <th>EWMA</th>
              <th>Trend</th>
              <th>Speed / item</th>
              <th>Last</th>
            </tr>
          </thead>
          <tbody>
            {data.metrics.map((m) => (
              <tr key={m.task_type} className="border-t border-line">
                <td className="py-1.5">
                  <Link to={`/u/${user}/practice/${m.task_type}`} className="hover:underline">
                    {m.label}
                  </Link>
                </td>
                <td className="tabular-nums">{m.attempts}</td>
                <td className="tabular-nums">{pct(m.recent_accuracy)}</td>
                <td className="pr-5">
                  <Bar value={m.recent_accuracy} />
                </td>
                <td className="tabular-nums">{pct(m.ewma)}</td>
                <td className="tabular-nums">{m.trend == null ? "—" : `${m.trend > 0 ? "+" : ""}${(m.trend * 100).toFixed(0)} pts`}</td>
                <td className={`tabular-nums ${m.mean_seconds_per_item && m.target_seconds_per_item && m.mean_seconds_per_item > m.target_seconds_per_item ? "text-text" : ""}`}>
                  {m.mean_seconds_per_item == null ? "—" : `${m.mean_seconds_per_item.toFixed(0)} s`}
                  {m.target_seconds_per_item ? <span className="text-dim"> / {m.target_seconds_per_item} s</span> : null}
                </td>
                <td className="text-xs text-dim">{ago(m.last_practiced)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-6">
          <h3 className="mb-3">Critical path — where the next hour should go</h3>
          <div className="space-y-2">
            {data.recommendations.slice(0, 6).map((r, i) => (
              <div key={r.task_type} className="text-[13px]">
                <div className="flex justify-between">
                  <span className="font-medium">
                    {i + 1}. {r.label}
                  </span>
                  <span className="tabular-nums text-dim">{(r.priority * 100).toFixed(0)}</span>
                </div>
                <div className="text-xs text-dim">{r.reason}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-dim">priority = 0.40·error frequency + 0.25·recency + 0.20·band impact + 0.15·speed deficit (internal heuristic, not a calibrated probability)</p>
        </div>
        <div className="card p-6">
          <h3 className="mb-3">Recent 14 days vs before</h3>
          <table className="w-full text-[13px]">
            <tbody>
              {data.recent_vs_historical
                .filter((r) => r.recent_n + r.earlier_n > 0)
                .map((r) => (
                  <tr key={r.task_type} className="border-t border-line">
                    <td className="py-1.5">{r.label}</td>
                    <td className="tabular-nums text-dim">{pct(r.earlier)}</td>
                    <td className="text-dim"><IconArrowRight size={14} title="then" /></td>
                    <td className="tabular-nums font-medium">{pct(r.recent)}</td>
                    <td className="text-right text-xs text-dim">
                      n={r.earlier_n}/{r.recent_n}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {data.recent_vs_historical.every((r) => r.recent_n + r.earlier_n === 0) && <p className="text-sm text-dim">No data yet.</p>}
        </div>
      </div>

      </div>
      <History user={user} attempts={data.attempts} day={day} clear={() => setDay(null)} />
    </>
  );
}

function History({ user, attempts, day, clear }: { user: string; attempts: ProgressData["attempts"]; day: string | null; clear: () => void }) {
  const [shown, setShown] = useState(12);
  const list = day ? attempts.filter((a) => localDay(a.submitted_at) === day) : attempts;
  return (
    <>
      <SectionHead title={day ? `History · ${dayLabel(day, { month: "short", day: "numeric" })}` : "History"} tag={list.length}>
        {day && (
          <button type="button" className="textlink" onClick={clear}>
            Clear date <IconX size={15} />
          </button>
        )}
      </SectionHead>
      {!list.length && (
        <div className="panel between flex-wrap">
          <p>{day && attempts.length ? "No exercise that day among your last 100 attempts." : "No exercises completed yet."}</p>
          <Link className="primary" to={`/u/${user}/practice`}>
            Practice <IconArrowRight />
          </Link>
        </div>
      )}
      {list.slice(0, shown).map((a) => (
        <Link key={a.id} className="row" to={`/u/${user}/review/${a.id}`} title="Open the correction">
          <span className="grow">
            {TASK_LABEL[a.task_type]}
            <small>
              {new Date(a.submitted_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · {a.simulation_id ? "simulation" : a.mode} · {secs(a.elapsed_ms)}
              {a.timed_out ? " · auto-submitted" : ""}
            </small>
            {a.error_tags.length > 0 && <small>{a.error_tags.slice(0, 3).map((t) => ERROR_TAG_LABELS[t] ?? t).join(", ")}</small>}
          </span>
          <span className="tabular-nums">{a.raw_score == null ? "Pending" : `${+a.raw_score.toFixed(2)}/${a.max_score}`}</span>
          <IconArrowUpRight />
        </Link>
      ))}
      <More shown={shown} set={setShown} total={list.length} />
      {attempts.length >= 100 && !day && <p className="note">The history shows your last 100 attempts.</p>}
    </>
  );
}

/** Official ETS results entered by the user: the anchor the internal projections can be compared with. */
function OfficialAnchor({ user, projection }: { user: string; projection: ProjectionView }) {
  const { data, error, reload, setData } = useApi<{ scores: OfficialScore[]; note: string }>(`/api/users/${user}/official-scores`);
  const [adding, setAdding] = useState(false);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return null;
  const [latest, ...older] = data.scores;
  const remove = async (id: string) => setData({ ...data, ...(await api.del<{ scores: OfficialScore[] }>(`/api/users/${user}/official-scores/${id}`)) });
  return (
    <div className="card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3>Official ETS anchor</h3>
          <p className="mt-1 text-[13px] text-muted">{latest ? `Test of ${latest.taken_on}, entered from your ETS score report.` : "No official score entered. If you have taken the real test, its four section bands give the projections an anchor."}</p>
        </div>
        <button className="btn" aria-expanded={adding} onClick={() => setAdding(!adding)}>
          {adding ? "Close" : "Add official scores"}
        </button>
      </div>
      {adding && (
        <OfficialScoreForm
          user={user}
          onSaved={() => {
            setAdding(false);
            void reload();
          }}
        />
      )}
      {latest && (
        <table className="mt-4 w-full text-[13px]">
          <thead className="text-left text-dim">
            <tr>
              <th className="py-1 font-semibold"></th>
              {SECTION_ORDER.map((s) => (
                <th key={s} className="font-semibold">{SECTION_LABEL[s]}</th>
              ))}
              <th className="font-semibold">Overall</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            <tr className="border-t border-line">
              <td className="py-2 font-semibold">Official ({latest.taken_on})</td>
              {SECTION_ORDER.map((s) => (
                <td key={s} className="text-lg font-semibold">{band(latest[s])}</td>
              ))}
              <td className="text-lg font-semibold">{band(latest.overall)}</td>
            </tr>
            <tr className="border-t border-line text-muted">
              <td className="py-2">Internal projection now</td>
              {SECTION_ORDER.map((s) => {
                const p = projection.sections[s]?.band ?? null;
                const diff = p == null ? null : p - latest[s];
                return (
                  <td key={s}>
                    {band(p)}
                    {diff != null && diff !== 0 && <span className="ml-1 text-xs text-dim">({diff > 0 ? "+" : ""}{diff.toFixed(1)})</span>}
                  </td>
                );
              })}
              <td>{band(projection.overall.band)}</td>
            </tr>
          </tbody>
        </table>
      )}
      {data.scores.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-dim">
          {[latest!, ...older].map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-2">
              <span>
                {o.taken_on}: R {band(o.reading)} · L {band(o.listening)} · W {band(o.writing)} · S {band(o.speaking)} · overall {band(o.overall)}
              </span>
              <button className="btn btn-ghost text-xs" onClick={() => remove(o.id)} aria-label={`Delete the official score of ${o.taken_on}`}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-dim">{data.note} Internal projections are training estimates, not official scores; the gap between the two rows is only indicative.</p>
    </div>
  );
}
