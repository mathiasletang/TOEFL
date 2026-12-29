import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { api } from "../lib/api";
import { useApi } from "../lib/useApi";
import { Link, useRouter } from "../lib/router";
import { Spinner, ErrorBox, Notice, PageTitle, Bar, Kbd } from "../components/ui";
import { speakText, browserSpeechAvailable, type Playback } from "../lib/audio";
import { Recording, recordingSupported, browserRecognitionSupported, releaseMicrophone } from "../lib/recorder";
import { cap, pct } from "../lib/format";
import { useIndicator } from "../lib/motion";
import { filterBank, inDeck, markHard, NO_FILTER, shuffle, type BankFilter, type BankRow } from "../lib/vocabBank";
import { Flashcards } from "../components/Flashcards";
import { Empty, Gauge, More, SearchBox, Tabs } from "../components/studio";
import { DeckButton, HardButton, Sound } from "../components/words";
import { VocabSelections } from "../components/VocabSelections";
import { useConfig } from "../lib/config";
import type { VocabEntry, VocabSelection } from "../../../shared/vocab";
import type { Format } from "../../../shared/vocabSrs";
import { IconArrowLeft, IconArrowRight, IconArrowUpRight, IconBookmark, IconCheck, IconCircleCheck, IconClock, IconDot, IconLayers, IconSpeaker, IconX } from "../components/icons";

// ---------------------------------------------------------------- shared bits

interface Summary {
  due: number;
  new_left: number;
  new_per_day: number;
  introduced_today: number;
  reviewed_today: number;
  learned: number;
  next_due_at: string | null;
}
interface Meta {
  tiers: Record<string, { label: string; note: string }>;
  categories: Record<string, string>;
  selections: Record<VocabSelection, { label: string; note: string }>;
  formats: Record<string, string>;
  mature_interval_days: number;
  production_share_min: number;
  challenge: { words: number; seconds: number };
  triage: { verify_every: number; verify_after_days: number };
  note: string;
}
interface CardView {
  id: string;
  entry_id: string | null;
  personal: boolean;
  origin: string;
  status: "new" | "known" | "learning" | "mature";
  due: boolean;
  due_at: string | null;
  interval_days: number;
  lapses: number;
  review_count: number;
  source_sentence: string | null;
  translation_fr: string | null;
  sense: string | null;
  source_exercise_id: string | null;
}

const TIER_LABEL = (meta: Meta | null, tier: string) => (tier === "personal" ? "Personal" : (meta?.tiers[tier]?.label ?? tier));
const STATUS_CLS: Record<string, string> = { new: "text-dim", known: "border-ring bg-pill text-text", learning: "border-ring bg-pill text-text", mature: "border-accent bg-accent text-on-accent" };
const ORIGIN_LABEL: Record<string, string> = { scheduled: "Daily introduction", manual: "Added by you", harvest_ctw: "Missed in Complete the Words", harvest_question: "Missed vocabulary question", library: "Saved from a text" };

function useMeta() {
  return useApi<Meta>("/api/vocab/meta").data;
}

function VocabNav({ user, active, live }: { user: string; active: "bank" | "triage" | "session" | "stats"; live?: Summary | null }) {
  const fetched = useApi<Summary>(`/api/users/${user}/vocab/summary`).data;
  const summary = live ?? fetched;
  const tabs = [
    ["bank", "Bank", `/u/${user}/vocab`],
    ["triage", "Triage", `/u/${user}/vocab/triage`],
    ["session", "Daily session", `/u/${user}/vocab/session`],
    ["stats", "Stats", `/u/${user}/vocab/stats`],
  ] as const;
  const ref = useIndicator<HTMLElement>(`${active}${!!summary}`);
  return (
    <nav className="pills" ref={ref} aria-label="Vocabulary">
      {tabs.map(([key, label, to]) => (
        <Link key={key} to={to} aria-current={active === key ? "page" : undefined}>
          {label}
          {key === "session" && summary && summary.due + summary.new_left > 0 && <span className="badge">{summary.due + summary.new_left}</span>}
        </Link>
      ))}
    </nav>
  );
}

function SpeakButton({ text, url, label = "Listen" }: { text: string; url?: string | null; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const play = async () => {
    setBusy(true);
    setError(null);
    try {
      await speakText(text, url).done;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Audio unavailable");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button className="btn btn-ghost px-2 py-0.5 text-xs" onClick={play} disabled={busy} aria-label={`${label}: ${text}`}>
        {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ring border-t-text" aria-hidden /> : <IconSpeaker size={16} />} {label}
      </button>
      {error && <span className="text-xs font-semibold text-text">{error}</span>}
    </>
  );
}

/** Full content of a bank entry. `audio` is "tts" when the server can synthesize it. */
function EntryCard({ entry, audio, compact }: { entry: VocabEntry; audio?: string; compact?: boolean }) {
  const url = (key: string) => (audio === "tts" ? `/api/vocab/audio/${entry.id}/${key}` : null);
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="headword">{entry.headword}</span>
        <span className="font-mono text-lg text-dim">{entry.ipa}</span>
        <SpeakButton text={entry.headword} url={url("headword")} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <span className="chip">{entry.pos}</span>
        <span className="chip">CEFR {entry.cefr} (estimate)</span>
        <span className="chip">{entry.register}</span>
        {entry.kind !== "word" && <span className="chip">{entry.kind.replace(/_/g, " ")}</span>}
      </div>
      <p>{entry.definition}</p>
      <p className="text-muted">
        <span className="label mr-2">French</span>
        {entry.translation_fr}
      </p>
      {entry.false_friend_fr && (
        <Notice tone="warn">
          False friend: it does not mean “{entry.false_friend_fr.trap}”. {entry.false_friend_fr.correct}
        </Notice>
      )}
      {entry.spelling_trap && <Notice tone="warn">Spelling: {entry.spelling_trap}</Notice>}
      <div className="space-y-1.5">
        <div className="flex items-start gap-2">
          <span className="label mt-1 w-20 shrink-0">Academic</span>
          <span className="reading text-lg">{entry.example_academic}</span>
          {!compact && <SpeakButton text={entry.example_academic} url={url("academic")} label="" />}
        </div>
        <div className="flex items-start gap-2">
          <span className="label mt-1 w-20 shrink-0">Spoken</span>
          <span className="reading text-lg">{entry.example_spoken}</span>
          {!compact && <SpeakButton text={entry.example_spoken} url={url("spoken")} label="" />}
        </div>
      </div>
      {entry.example_interview && (
        <div className="flex items-start gap-2">
          <span className="label mt-1 w-20 shrink-0">Interview</span>
          <span className="reading text-lg">{entry.example_interview}</span>
        </div>
      )}
      {entry.example_discussion && (
        <div className="flex items-start gap-2">
          <span className="label mt-1 w-20 shrink-0">Discussion</span>
          <span className="reading text-lg">{entry.example_discussion}</span>
        </div>
      )}
      {entry.usage_note && <Notice>{entry.usage_note}</Notice>}
      {entry.collocations.length > 0 && (
        <div>
          <span className="label mr-2">Collocations</span>
          {entry.collocations.join(" · ")}
        </div>
      )}
      {entry.word_family.length > 0 && (
        <div>
          <span className="label mr-2">Word family</span>
          {entry.word_family.map((f) => `${f.form} (${f.pos})`).join(" · ")}
        </div>
      )}
      {entry.synonyms.length > 0 && (
        <div>
          <span className="label mr-2">Close in meaning</span>
          {entry.synonyms.join(" · ")}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- bank

const SCOPES = ["all", "deck", "hard", "known"] as const;

export function VocabBank({ user }: { user: string }) {
  const meta = useMeta();
  const { navigate } = useRouter();
  const { data, error, reload, setData } = useApi<{ total: number; entries: BankRow[] }>(`/api/users/${user}/vocab/entries`);
  const [f, setFilter] = useState<BankFilter>(NO_FILTER);
  const [shown, setShown] = useState(24);
  const [open, setOpen] = useState<{ ids: string[]; at: number } | null>(null);
  const change = (patch: Partial<BankFilter>) => {
    setFilter((x) => ({ ...x, ...patch }));
    setShown(24);
  };
  const reset = (patch: Partial<BankFilter> = {}) => change({ ...NO_FILTER, ...patch });

  const rows = useMemo(() => data?.entries ?? [], [data]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const list = useMemo(() => filterBank(rows, f), [rows, f]);
  const total = rows.length;
  const known = rows.filter((r) => r.status === "known").length;
  const deck = rows.filter(inDeck).length;
  const due = rows.filter((r) => r.due).length;
  const learned = total ? (known + rows.filter((r) => r.status === "mature").length) / total : 0;
  const topics = Object.entries(meta?.categories ?? {});

  const update = (id: string, patch: Partial<BankRow>) => setData((d) => d && { ...d, entries: d.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  // The pack keeps its order while words are sorted from the cards.
  const study = (words: BankRow[]) => setOpen({ ids: shuffle(words).map((r) => r.id), at: 0 });
  const launch = () => study(list);

  return (
    <>
      <PageTitle
        title="Vocabulary"
        sub={total ? `Explore ${total.toLocaleString("en-US")} original words and expressions${topics.length ? ` across ${topics.length} topics` : ""}.` : "Loading the word bank…"}
        right={<VocabNav user={user} active="bank" />}
      />
      <div className="vhero">
        <section className="ink spotlight">
          <div>
            <div className="kicker line">
              <IconLayers size={17} /> Flashcards
            </div>
            <h2>
              Study your <i>deck.</i>
            </h2>
            <button type="button" className="start" disabled={!list.length} onClick={launch}>
              Start practice <IconArrowRight />
            </button>
          </div>
          <button type="button" className="stack" disabled={!list.length} onClick={launch} aria-label="Shuffle and study the selected words">
            <span />
            <span />
            <span>
              <i>Aa</i>
              <small>EN&nbsp; → &nbsp;FR</small>
            </span>
          </button>
        </section>
        <section className="panel vocabstat" aria-labelledby="collection-title">
          <h2 id="collection-title">My collection</h2>
          <div className="line">
            <div title="Known in the triage, or mature in your reviews">
              <Gauge fraction={learned} size={94}>
                <b>{Math.round(100 * learned)}%</b>
              </Gauge>
            </div>
            <div>
              <button type="button" onClick={() => reset({ scope: "known" })}>
                <IconCircleCheck size={17} /> Known <b>{known}</b>
              </button>
              <button type="button" onClick={() => reset({ scope: "deck" })}>
                <IconBookmark size={17} /> In deck <b>{deck}</b>
              </button>
              <button type="button" onClick={() => navigate(`/u/${user}/vocab/session`)} title="Open the daily session">
                <IconClock size={17} /> Due <b>{due}</b>
              </button>
            </div>
          </div>
        </section>
      </div>

      {meta && data && <VocabSelections user={user} rows={rows} selections={meta.selections} active={f.selection} hardShown={f.scope === "hard"} study={study} show={(selection) => reset({ selection })} showHard={(on) => reset({ scope: on ? "hard" : "all" })} />}

      <div className="sectionhead between libtitle">
        <div className="line">
          <h2>Word bank</h2>
          {data && <span className="tag">{list.length.toLocaleString("en-US")}</span>}
        </div>
        <Tabs label="Words shown" items={SCOPES} value={f.scope} set={(scope) => change({ scope })} names={{ deck: "In deck", hard: "Hard words" }} />
      </div>
      <div className="filterbar">
        <SearchBox label="Search in English or French" value={f.q} set={(q) => change({ q })} />
        <select className="field" aria-label="Topic" value={f.category} onChange={(e) => change({ category: e.target.value })}>
          <option value="">All topics</option>
          {topics.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <select className="field" aria-label="Selection" value={f.selection} onChange={(e) => change({ selection: e.target.value as BankFilter["selection"] })}>
          <option value="">All selections</option>
          {Object.entries(meta?.selections ?? {}).map(([k, s]) => (
            <option key={k} value={k}>
              {s.label}
            </option>
          ))}
        </select>
        <select className="field" aria-label="CEFR level" value={f.cefr} onChange={(e) => change({ cefr: e.target.value })}>
          <option value="">All levels</option>
          {["B2", "C1", "C2"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select className="field" aria-label="Tier" value={f.tier} onChange={(e) => change({ tier: e.target.value })} title={f.tier ? meta?.tiers[f.tier]?.note : undefined}>
          <option value="">All tiers</option>
          {["core", "extended", "mastery", "personal"].map((t) => (
            <option key={t} value={t}>
              {TIER_LABEL(meta, t)}
            </option>
          ))}
        </select>
        <select className="field" aria-label="Status" value={f.status} onChange={(e) => change({ status: e.target.value as BankFilter["status"] })}>
          <option value="">Any status</option>
          <option value="new">New</option>
          <option value="learning">Learning</option>
          <option value="mature">Mature</option>
          <option value="due">Due now</option>
        </select>
        <select className="field" aria-label="French cognates" value={f.transparent} onChange={(e) => change({ transparent: e.target.value as BankFilter["transparent"] })} title="Words a French speaker understands on sight. They are introduced last.">
          <option value="">Any word</option>
          <option value="1">French cognates only</option>
          <option value="0">No French cognates</option>
        </select>
      </div>
      {error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : !data ? (
        <Spinner />
      ) : list.length ? (
        <div className="lexicon" key={JSON.stringify(f)}>
          {list.slice(0, shown).map((w, j) => (
            <article className="lexeme" key={w.id} style={{ "--i": Math.min(j % 24, 7) } as CSSProperties}>
              <button type="button" className="wordbtn" onClick={() => setOpen({ ids: list.map((r) => r.id), at: j })}>
                <span className="line">
                  {w.cefr && <span className="tag">{w.cefr}</span>}
                  {w.pos ?? "personal"}
                  {w.transparent && <span title="Transparent for French speakers: introduced last">≈ FR</span>}
                  {w.status === "known" && <IconCircleCheck size={15} title="Known" />}
                </span>
                <b>{w.headword}</b>
                <small>
                  {w.category ? (meta?.categories[w.category] ?? cap(w.category)) : "Personal card"}
                  {w.due ? " · due" : w.status === "learning" || w.status === "mature" ? ` · ${w.status}` : ""}
                </small>
                <IconArrowUpRight size={17} />
              </button>
              <div className="marks">
                <HardButton user={user} id={w.id} word={w.headword} on={w.hard} onChange={(on) => update(w.id, markHard(w, on))} />
                {w.tier !== "personal" && w.status !== "known" && <DeckButton user={user} id={w.id} on={inDeck(w)} onChange={(on) => update(w.id, { in_deck: on, status: "new" })} />}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty reset={() => reset()}>
          {f.scope === "deck" && !deck ? "Bookmark words to build your deck." : f.scope === "hard" && !rows.some((r) => r.hard) ? "Press the flag on a word you really don't know to put it here." : f.scope === "known" && !known ? "Mark a word as known from its flashcard or in the triage." : f.tier === "personal" ? "No personal cards yet. Words you miss or click on correction screens appear here." : "No words in this selection"}
        </Empty>
      )}
      <More shown={shown} set={setShown} total={list.length} />
      <p className="note">Tiers and CEFR levels are internal conventions of this app. “Essentials” is an internal high-yield selection, not an official list.</p>
      {open && <Flashcards user={user} pack={open.ids.flatMap((id) => byId.get(id) ?? [])} initial={open.at} categories={meta?.categories ?? {}} update={update} close={() => setOpen(null)} />}
    </>
  );
}

interface EntryDetail {
  entry: VocabEntry | null;
  personal: { headword: string; source_sentence: string | null; translation_fr: string | null; sense: string | null } | null;
  card: CardView | null;
  hard: boolean;
  exercises: Array<{ id: string; task_type: string; task_label: string; title: string }>;
  audio: string;
}

/** Translation and sense kept with a word saved from a text of the Reading page. */
function PersonalMeaning({ of }: { of: { translation_fr: string | null; sense: string | null } }) {
  if (!of.translation_fr) return null;
  return (
    <p className="mt-2 text-lg">
      <b lang="fr">{of.translation_fr}</b>
      {of.sense && <span className="block text-dim">{of.sense}</span>}
    </p>
  );
}

export function VocabEntryPage({ user, entryId }: { user: string; entryId: string }) {
  const meta = useMeta();
  const { data, error, loading, reload, setData } = useApi<EntryDetail>(`/api/users/${user}/vocab/entries/${entryId}`);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return null;
  const c = data.card;
  const add = async () => {
    await api.post(`/api/users/${user}/vocab/cards`, { entryId });
    await reload();
  };
  return (
    <div className="space-y-5">
      <div className="text-sm">
        <Link to={`/u/${user}/vocab`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-dim hover:text-text">
          <IconArrowLeft size={16} /> Vocabulary bank
        </Link>
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="card p-6">
          {data.entry ? (
            <>
              <div className="mb-3 flex flex-wrap gap-1.5">
                <span className="chip">{TIER_LABEL(meta, data.entry.tier)} · internal tier</span>
                <span className="chip">{meta?.categories[data.entry.category] ?? data.entry.category}</span>
              </div>
              <EntryCard entry={data.entry} audio={data.audio} />
            </>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="flex items-baseline gap-3">
                <span className="headword">{data.personal!.headword}</span>
                <SpeakButton text={data.personal!.headword} />
              </div>
              <span className="chip">Personal card, not in the bank</span>
              <PersonalMeaning of={data.personal!} />
              {data.personal!.source_sentence ? <p className="reading text-lg">{data.personal!.source_sentence}</p> : <p className="text-dim">No source sentence was saved with this word.</p>}
            </div>
          )}
        </div>
        <div className="space-y-4">
          <div className="card space-y-2 p-4 text-lg">
            <div className="between">
              <div className="label">My progress</div>
              <HardButton user={user} id={entryId} word={data.entry?.headword ?? data.personal!.headword} on={data.hard} onChange={(hard) => (setData({ ...data, hard }), void reload())} />
            </div>
            {c ? (
              <>
                <div>
                  <span className={`chip ${STATUS_CLS[c.status]}`}>{c.status}</span> <span className="text-dim">{ORIGIN_LABEL[c.origin] ?? c.origin}</span>
                </div>
                <div className="text-muted">
                  {c.review_count} review{c.review_count === 1 ? "" : "s"} · {c.lapses} lapse{c.lapses === 1 ? "" : "s"} · interval {c.interval_days} d
                </div>
                <div className="text-muted">{c.review_count === 0 ? "Waiting in your queue." : c.due ? "Due now." : `Next review ${c.due_at ? new Date(c.due_at).toLocaleDateString() : "—"}.`}</div>
              </>
            ) : (
              <>
                <p className="text-dim">Not studied yet. It will be introduced in order, or you can add it now.</p>
                <button className="btn btn-primary py-1.5 text-xs" onClick={add}>
                  + Add to my deck
                </button>
              </>
            )}
            <Link to={`/u/${user}/vocab/session`} className="btn mt-1 w-full py-1.5 text-xs">
              Today's session
            </Link>
          </div>
          <div className="card space-y-2 p-4 text-lg">
            <div className="label">In the exercise bank</div>
            {data.exercises.length === 0 ? (
              <p className="text-dim">This word does not appear in any exercise yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {data.exercises.map((x) => (
                  <li key={x.id}>
                    <Link to={`/u/${user}/drill/${x.id}?mode=practice`} className="text-text hover:underline">
                      {x.title}
                    </Link>
                    <div className="text-xs text-dim">{x.task_label}</div>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-dim">Found automatically by matching word forms in the exercise texts.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- daily session

interface NextCard {
  card: (CardView & { phase: "review" | "new" | "verify"; tier: string; cefr: string | null; hard: boolean }) | null;
  seed: number;
  question: { format: Format; input: "choice" | "typed" | "none"; instruction: string; prompt: string; detail?: string; options?: string[]; speak?: string; firstLetter?: string } | null;
  audio_url: string | null;
  summary: Summary;
}
interface ReviewResult {
  correct: boolean;
  near_miss: boolean;
  expected: string;
  given: string;
  error_label: string | null;
  format: Format;
  verification: "passed" | "failed" | null;
  card: CardView;
  entry: VocabEntry | null;
  headword: string;
  summary: Summary;
}

function dueText(c: CardView): string {
  if (!c.due_at) return "";
  const ms = Date.parse(c.due_at) - Date.now();
  if (ms < 3600000) return `Back in about ${Math.max(1, Math.round(ms / 60000))} min.`;
  const d = Math.round(ms / 86400000);
  return `Next review in ${d} day${d === 1 ? "" : "s"}.`;
}

/** `onFinished` (session mode): no page header, and a Continue button once nothing is left for today. */
export function VocabSession({ user, onFinished }: { user: string; onFinished?: () => void }) {
  const meta = useMeta();
  const cfg = useConfig();
  const [cur, setCur] = useState<NextCard | null>(null);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [done, setDone] = useState(0);
  const [right, setRight] = useState(0);
  const shownAt = useRef(performance.now());
  const playback = useRef<Playback | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const n = await api.post<NextCard>(`/api/users/${user}/vocab/next?audio=${browserSpeechAvailable() ? 1 : 0}`);
      setCur(n);
      setResult(null);
      setText("");
      shownAt.current = performance.now();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }, [user]);
  useEffect(() => {
    void load();
    return () => playback.current?.cancel();
  }, [load]);

  const q = cur?.question ?? null;
  const play = useCallback(() => {
    if (!q?.speak) return;
    playback.current?.cancel();
    playback.current = speakText(q.speak, cur?.audio_url);
    playback.current.done.catch(() => undefined);
  }, [q, cur]);
  useEffect(() => {
    if (q?.format === "dictation" && !result) play();
    if (q?.input === "typed" && !result) inputRef.current?.focus();
  }, [q, result, play]);
  useEffect(() => {
    if (result) nextRef.current?.focus();
  }, [result]);

  const submit = useCallback(
    async (payload: { choice?: number; text?: string }) => {
      if (!cur?.card || !q || busy || result) return;
      setBusy(true);
      try {
        const r = await api.post<ReviewResult>(`/api/users/${user}/vocab/reviews`, { cardId: cur.card.id, format: q.format, seed: cur.seed, elapsedMs: Math.round(performance.now() - shownAt.current), ...payload });
        setResult(r);
        setDone((d) => d + 1);
        if (r.correct) setRight((x) => x + 1);
      } catch (e) {
        setError(e);
      } finally {
        setBusy(false);
      }
    },
    [cur, q, busy, result, user],
  );

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (result || !q || q.input !== "choice") return;
      const i = "1234".indexOf(e.key);
      if (i >= 0 && q.options && i < q.options.length) void submit({ choice: i });
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [q, result, submit]);

  const summary = result?.summary ?? cur?.summary ?? null;
  return (
    <div>
      {onFinished ? (
        summary && <div className="mb-4 text-center text-xs font-semibold text-dim">{summary.due} due · {summary.new_left} new left · {summary.reviewed_today} reviewed today</div>
      ) : (
        <>
          <PageTitle
            title="Daily session"
            sub={
              <>
                Due reviews first, then today's new words. Spacing is an internal SM-2-style schedule.
                {summary && <b className="mt-1 block font-semibold">{summary.due} due · {summary.new_left} new left · {summary.reviewed_today} reviewed today</b>}
              </>
            }
            right={<VocabNav user={user} active="session" live={summary} />}
          />
        </>
      )}
      {error != null && <ErrorBox error={error} onRetry={load} />}
      {!cur && !error && <Spinner />}
      {cur && !cur.card && <SessionEnd user={user} summary={cur.summary} done={done} right={right} onRecheck={load} onFinished={onFinished} />}
      {cur?.card && q && (
        <div className="mx-auto max-w-2xl">
          <div className="card p-6">
            <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
              <span className={`chip ${cur.card.phase === "new" ? "border-ring bg-pill text-text" : cur.card.phase === "verify" ? "border-ring bg-pill text-text" : ""}`}>
                {cur.card.phase === "new" ? "New word" : cur.card.phase === "verify" ? "Check: a word you marked as known" : "Review"}
              </span>
              <span className="chip">{meta?.formats[q.format] ?? q.format}</span>
              <span className="chip">{TIER_LABEL(meta, cur.card.tier)}{cur.card.cefr ? ` · ${cur.card.cefr}` : ""}</span>
              {cur.card.origin.startsWith("harvest") && <span className="chip border-ring bg-pill text-text">{ORIGIN_LABEL[cur.card.origin]}</span>}
            </div>
            <p className="mb-3 text-sm text-dim">{q.instruction}</p>
            {q.format === "dictation" ? (
              <button className="btn mb-4" onClick={play}>
                <IconSpeaker size={16} /> Play again
              </button>
            ) : (
              <div className={`mb-2 ${q.prompt.length > 60 ? "reading" : "text-2xl font-semibold"}`}>{q.prompt}</div>
            )}
            {q.detail && <div className="mb-4 text-sm text-dim">{q.detail}</div>}

            {q.input === "choice" && (
              <div className="mt-4 space-y-2">
                {q.options!.map((o, i) => {
                  const picked = result && result.given === o;
                  const isAnswer = result && result.expected === o;
                  return (
                    <button
                      key={i}
                      disabled={!!result || busy}
                      onClick={() => submit({ choice: i })}
                      className={`flex min-h-11 w-full items-start gap-3 rounded-btn border px-4 py-3 text-left text-sm text-text disabled:cursor-default ${isAnswer ? "border-ok bg-ok-soft" : picked ? "border-bad bg-bad-soft" : "border-line bg-bg hover:border-ring hover:bg-pill"}`}
                    >
                      <Kbd>{i + 1}</Kbd>
                      <span className="min-w-0 flex-1">{o}</span>
                      {isAnswer && (
                        <span className="flex items-center gap-1 text-xs font-semibold text-ok">
                          <IconCheck size={15} /> answer
                        </span>
                      )}
                      {picked && !isAnswer && (
                        <span className="flex items-center gap-1 text-xs font-semibold text-bad">
                          <IconX size={15} /> your choice
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            {q.input === "typed" && (
              <form
                className="mt-4 flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit({ text: (q.firstLetter ?? "") + text });
                }}
              >
                {q.firstLetter && <span className="font-mono text-lg font-semibold">{q.firstLetter}</span>}
                <input
                  ref={inputRef}
                  className="input flex-1 font-mono"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  disabled={!!result}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder={q.firstLetter ? "rest of the word" : "type your answer"}
                  aria-label="Your answer"
                />
                {!result && (
                  <button className="btn btn-primary" disabled={busy}>
                    Check
                  </button>
                )}
              </form>
            )}
            {q.input === "none" && !result && (
              <button className="btn btn-primary mt-4" disabled={busy} onClick={() => submit({})}>
                Got it, continue
              </button>
            )}
            {q.input === "typed" && !result && (
              <button className="mt-2 text-xs text-dim hover:text-text" onClick={() => submit({ text: "" })} disabled={busy}>
                I don't know
              </button>
            )}
          </div>

          {result && (
            <div className="card mt-4 p-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className={`text-sm font-semibold ${result.correct ? "text-ok" : "text-bad"}`}>
                  {result.verification === "passed"
                    ? "Confirmed: this word stays out of your deck"
                    : result.verification === "failed"
                      ? "Not quite: this word goes back into your deck"
                      : q.input === "none"
                        ? "Saved to your rotation"
                        : result.correct
                          ? "Correct"
                          : result.near_miss
                            ? "Almost: check the spelling"
                            : "Not quite"}
                  {!result.correct && result.error_label && <span className="ml-2 font-normal text-dim">({result.error_label})</span>}
                </div>
                <div className="line">
                  <HardButton key={cur.card.id} user={user} id={cur.card.entry_id ?? cur.card.id} word={result.headword} on={cur.card.hard} onChange={(hard) => (setCur((c) => c && { ...c, card: c.card && { ...c.card, hard } }), nextRef.current?.focus())} />
                  <button ref={nextRef} className="btn btn-primary" onClick={load} disabled={busy}>
                    Next <Kbd>Enter</Kbd>
                  </button>
                </div>
              </div>
              {!result.correct && (
                <p className="mb-3 text-sm">
                  {result.given ? (
                    <>
                      You answered <span className={`text-bad ${q.input === "typed" ? "font-mono" : ""}`}>{result.given}</span>.{" "}
                    </>
                  ) : null}
                  Expected: <span className={`font-semibold ${q.input === "typed" ? "font-mono" : ""}`}>{result.expected}</span>
                </p>
              )}
              <p className="mb-4 text-xs text-dim">{dueText(result.card)}</p>
              {result.entry ? (
                <EntryCard entry={result.entry} audio={cfg?.providers.tts.configured ? "tts" : "browser"} compact />
              ) : (
                <div className="text-sm">
                  <span className="text-lg font-semibold">{result.headword}</span> <span className="chip ml-2">personal card</span>
                  <PersonalMeaning of={result.card} />
                  {result.card.source_sentence && <p className="reading mt-2 text-lg">{result.card.source_sentence}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SessionEnd({ user, summary, done, right, onRecheck, onFinished }: { user: string; summary: Summary; done: number; right: number; onRecheck: () => void; onFinished?: () => void }) {
  const soon = summary.next_due_at && Date.parse(summary.next_due_at) - Date.now() < 3600000 ? summary.next_due_at : null;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="card p-6">
        <div className="text-lg font-semibold">{summary.reviewed_today > 0 ? "Session complete" : "Nothing to review right now"}</div>
        <p className="mt-1 text-sm text-muted">
          {done > 0 && `${right}/${done} correct in this sitting. `}
          {summary.reviewed_today} review{summary.reviewed_today === 1 ? "" : "s"} today · {summary.introduced_today} new word{summary.introduced_today === 1 ? "" : "s"} introduced (limit {summary.new_per_day}, adjustable in Settings).
        </p>
        {soon && (
          <p className="mt-2 text-sm text-muted">
            A missed card comes back at {new Date(soon).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.{" "}
            <button className="font-semibold text-text underline underline-offset-4" onClick={onRecheck}>
              Check again
            </button>
          </p>
        )}
        {onFinished ? (
          <button className="btn btn-primary mt-4" onClick={onFinished}>
            Continue
          </button>
        ) : (
          <div className="mt-4 flex gap-2">
            <Link to={`/u/${user}/vocab/stats`} className="btn">
              See stats
            </Link>
            <Link to={`/u/${user}`} className="btn btn-ghost">
              Today
            </Link>
          </div>
        )}
      </div>
      {summary.reviewed_today > 0 && <Challenge user={user} />}
    </div>
  );
}

// ---------------------------------------------------------------- production challenge

interface ChallengeProposal {
  words: Array<{ card_id: string; headword: string; definition: string | null; translation_fr: string | null }>;
  seconds: number;
  ai_configured: boolean;
  stt_configured: boolean;
}
interface ChallengeResult {
  id: string;
  mode: string;
  text: string;
  text_source: string;
  words: Array<{ card_id: string; headword: string; present: boolean | null }>;
  feedback: { words: Array<{ headword: string; used: boolean; meaning_correct: boolean; natural: boolean; comment: string }>; overall_comment: string; improved_version: string } | null;
  feedback_error: string | null;
  ai_configured: boolean;
  self_rating: number | null;
}

function Challenge({ user }: { user: string }) {
  const { data, error } = useApi<ChallengeProposal>(`/api/users/${user}/vocab/challenge`);
  const [mode, setMode] = useState<"written" | "spoken">("written");
  const [text, setText] = useState("");
  const [rec, setRec] = useState<Recording | null>(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<ChallengeResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const recRef = useRef<Recording | null>(null);
  useEffect(() => () => {
    void recRef.current?.stop().catch(() => undefined);
    releaseMicrophone();
  }, []);

  const send = useCallback(
    async (body: { mode: "written" | "spoken"; text: string; textSource: string }) => {
      if (!data) return;
      setBusy("Checking…");
      setErr(null);
      try {
        setResult(await api.post<ChallengeResult>(`/api/users/${user}/vocab/challenge`, { cardIds: data.words.map((w) => w.card_id), ...body }));
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Could not submit");
      } finally {
        setBusy(null);
      }
    },
    [data, user],
  );

  const stop = useCallback(async () => {
    const r = recRef.current;
    if (!r || !data) return;
    recRef.current = null;
    setRec(null);
    setBusy("Transcribing…");
    try {
      const out = await r.stop();
      releaseMicrophone();
      let transcript = out.transcript ?? "";
      let source = transcript ? "browser" : "none";
      if (data.stt_configured) {
        try {
          transcript = (await api.upload<{ transcript: string }>(`/api/users/${user}/vocab/challenge/transcribe`, out.blob)).transcript;
          source = transcript ? "server_stt" : "none";
        } catch {
          /* keep the browser transcript, if any */
        }
      }
      await send({ mode: "spoken", text: transcript, textSource: source });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Recording failed");
      setBusy(null);
    }
  }, [data, send, user]);

  useEffect(() => {
    if (!rec) return;
    if (left <= 0) {
      void stop();
      return;
    }
    const t = window.setTimeout(() => setLeft((x) => x - 1), 1000);
    return () => window.clearTimeout(t);
  }, [rec, left, stop]);

  const start = async () => {
    if (!data) return;
    setErr(null);
    try {
      const r = await Recording.start(!data.stt_configured);
      recRef.current = r;
      setLeft(data.seconds);
      setRec(r);
    } catch (e) {
      setErr(e instanceof Error ? `Microphone unavailable: ${e.message}` : "Microphone unavailable");
    }
  };
  const rate = async (rating: number) => {
    if (result) setResult(await api.post<ChallengeResult>(`/api/vocab/challenges/${result.id}/self-rate`, { rating }));
  };

  if (error) return <ErrorBox error={error} />;
  if (!data || data.words.length === 0) return null;
  const canVerifySpeech = data.stt_configured || browserRecognitionSupported();
  return (
    <div className="card p-6">
      <div className="label mb-1">Production challenge</div>
      <p className="text-sm text-muted">
        Use {data.words.length === 1 ? "this word" : `these ${data.words.length} words`} from today's reviews in a {data.seconds}-second spoken answer or in two written sentences.
      </p>
      <ul className="my-3 space-y-1 text-sm">
        {data.words.map((w) => {
          const r = result?.words.find((x) => x.card_id === w.card_id);
          return (
            <li key={w.card_id} className="flex items-baseline gap-2">
              {result && (
                <span className={`flex items-center gap-1 self-center text-xs font-semibold ${r?.present ? "text-ok" : r?.present === false ? "text-bad" : "text-dim"}`}>
                  {r?.present ? <IconCheck size={15} /> : r?.present === false ? <IconX size={15} /> : <IconDot size={15} />}
                  {r?.present ? "used" : r?.present === false ? "missing" : "unchecked"}
                </span>
              )}
              <span className="font-semibold">{w.headword}</span>
              {w.definition && <span className="text-dim">— {w.definition}</span>}
            </li>
          );
        })}
      </ul>
      {!result && (
        <>
          <div className="mb-3 flex gap-1">
            {(["written", "spoken"] as const).map((m) => (
              <button key={m} className={`btn py-1 text-xs ${mode === m ? "border-accent bg-accent text-on-accent hover:opacity-90" : ""}`} onClick={() => setMode(m)} disabled={!!rec || !!busy}>
                {m === "written" ? "Write two sentences" : `Speak for ${data.seconds} s`}
              </button>
            ))}
          </div>
          {mode === "written" ? (
            <>
              <textarea className="input h-28 w-full" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder="Two sentences that use the words above…" aria-label="Your sentences" />
              <button className="btn btn-primary mt-2" disabled={!text.trim() || !!busy} onClick={() => send({ mode: "written", text, textSource: "typed" })}>
                {busy ?? "Check my sentences"}
              </button>
            </>
          ) : !recordingSupported() ? (
            <Notice tone="warn">Recording is not available in this browser. Use the written version.</Notice>
          ) : (
            <>
              {!canVerifySpeech && <Notice tone="warn">No speech-to-text is available (server or browser): the words cannot be verified automatically, so you will self-evaluate.</Notice>}
              {!data.stt_configured && canVerifySpeech && <p className="mb-2 text-xs text-dim">Transcript from this browser's speech recognition (approximate).</p>}
              {rec ? (
                <button className="btn mt-2" onClick={stop}>
                  <IconDot filled size={14} /> Recording… {left} s, stop
                </button>
              ) : (
                <button className="btn btn-primary mt-2" onClick={start} disabled={!!busy}>
                  {busy ?? "Start recording"}
                </button>
              )}
            </>
          )}
        </>
      )}
      {err && <p className="mt-2 text-sm font-semibold text-text">{err}</p>}
      {result && (
        <div className="mt-3 space-y-3 text-sm">
          {result.text ? (
            <div>
              <div className="label mb-1">{result.mode === "spoken" ? `Transcript (${result.text_source === "server_stt" ? "server speech-to-text" : "browser recognition, approximate"})` : "Your text"}</div>
              <p className="reading text-lg">{result.text}</p>
            </div>
          ) : (
            <Notice tone="warn">No transcript was produced, so the words could not be verified. Rate yourself below.</Notice>
          )}
          {result.text && (
            <p className="text-muted">
              {result.words.filter((w) => w.present).length}/{result.words.length} target words found{result.mode === "spoken" ? " in the transcript" : ""} (inflected forms count).
            </p>
          )}
          {result.feedback ? (
            <div className="space-y-2 rounded-btn border border-line bg-pill p-3">
              <div className="label">AI feedback: training comment, not a score</div>
              {result.feedback.words.map((w) => (
                <div key={w.headword}>
                  <span className="font-semibold">{w.headword}</span>{" "}
                  <span className={w.used && w.meaning_correct && w.natural ? "text-ok" : "text-text"}>{!w.used ? "not used" : !w.meaning_correct ? "meaning off" : !w.natural ? "unnatural use" : "good"}</span>
                  <span className="text-muted">: {w.comment}</span>
                </div>
              ))}
              <p>{result.feedback.overall_comment}</p>
              <div>
                <div className="label mb-1">Improved version</div>
                <p className="reading text-lg">{result.feedback.improved_version}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {result.feedback_error ? <Notice tone="warn">AI feedback failed ({result.feedback_error}). Nothing was invented. Rate yourself instead.</Notice> : !result.ai_configured ? <p className="text-xs text-dim">AI feedback is not configured (GEMINI_API_KEY or ANTHROPIC_API_KEY). Self-evaluation:</p> : null}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted">How naturally did you use the words?</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} className={`btn px-2.5 py-1 text-xs ${result.self_rating === n ? "border-accent bg-accent text-on-accent hover:opacity-90" : ""}`} onClick={() => rate(n)}>
                    {n}
                  </button>
                ))}
                <span className="text-xs text-dim">1 = forced · 5 = natural</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- stats

interface Stats {
  by_tier: Record<string, { new: number; known: number; learning: number; mature: number; total: number }>;
  by_status: { new: number; known: number; learning: number; mature: number; total: number };
  window_days: number;
  retention: { reviews: number; correct: number; rate: number | null };
  production_share: number | null;
  reviews_by_day: Array<{ date: string; reviews: number; correct: number }>;
  failing: Array<{ card_id: string; entry_id: string | null; headword: string; lapses: number; recent_fails: number; last_error_label: string | null; status: string; hard: boolean }>;
  leech_threshold: number;
  challenges: number;
  summary: Summary;
}

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="card p-6">
      <div className="label">{label}</div>
      <div className="mt-1 text-3xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-dim">{sub}</div>}
    </div>
  );
}

export function VocabStats({ user }: { user: string }) {
  const meta = useMeta();
  const { data, error, loading, setData } = useApi<Stats>(`/api/users/${user}/vocab/stats`);
  const max = Math.max(1, ...(data?.reviews_by_day.map((d) => d.reviews) ?? [1]));
  return (
    <div>
      <PageTitle title="Statistics" sub="Counts come from your own reviews in this app. Nothing here is an official measure." right={<VocabNav user={user} active="stats" />} />
      {error ? <ErrorBox error={error} /> : loading && !data ? <Spinner /> : null}
      {data && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-4">
            <Stat label="New" value={data.by_status.new} sub={`not studied yet · ${data.by_status.known} marked known in triage`} />
            <Stat label="Learning" value={data.by_status.learning} sub={`interval under ${meta?.mature_interval_days ?? 21} days`} />
            <Stat label="Mature" value={data.by_status.mature} sub={`interval of ${meta?.mature_interval_days ?? 21} days or more`} />
            <Stat
              label={`Retention · ${data.window_days} days`}
              value={pct(data.retention.rate)}
              sub={data.retention.reviews ? `${data.retention.correct}/${data.retention.reviews} reviews correct (first exposures excluded)` : "no reviews yet"}
            />
          </div>
          <div className="card p-6">
            <div className="label mb-3">Words by state and tier</div>
            <div className="overflow-x-auto">
            <table className="w-full min-w-[330px] text-sm">
              <thead>
                <tr className="text-left text-xs text-dim">
                  <th className="pb-2 font-medium">Tier (internal)</th>
                  <th className="font-medium">New</th>
                  <th className="font-medium">Known</th>
                  <th className="font-medium">Learning</th>
                  <th className="font-medium">Mature</th>
                  <th className="w-1/3 font-medium">Studied</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(data.by_tier)
                  .filter(([tier, t]) => tier !== "personal" || t.total > 0)
                  .map(([tier, t]) => (
                    <tr key={tier} className="border-t border-line">
                      <td className="py-2 font-medium">{TIER_LABEL(meta, tier)}</td>
                      <td className="tabular-nums">{t.new}</td>
                      <td className="tabular-nums">{t.known}</td>
                      <td className="tabular-nums">{t.learning}</td>
                      <td className="tabular-nums">{t.mature}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <Bar value={t.learning + t.mature} max={Math.max(1, t.total)} />
                          <span className="w-16 text-right text-xs tabular-nums text-dim">
                            {t.learning + t.mature}/{t.total}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="card p-6">
              <div className="label mb-3">Reviews per day · last {data.window_days} days</div>
              {data.reviews_by_day.length === 0 ? (
                <p className="text-sm text-dim">No reviews yet.</p>
              ) : (
                <div className="flex h-28 items-end gap-1" role="img" aria-label="Reviews per day">
                  {data.reviews_by_day.map((d) => (
                    <div key={d.date} className="flex h-full min-w-[6px] max-w-[28px] flex-1 flex-col justify-end" title={`${d.date}: ${d.correct}/${d.reviews} correct`}>
                      <div className="rounded-t-sm border border-b-0 border-bad bg-bad-soft" style={{ height: `${((d.reviews - d.correct) / max) * 100}%` }} />
                      <div className="bg-accent" style={{ height: `${(d.correct / max) * 100}%` }} />
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-3 text-xs text-dim">
                Filled = correct, outlined red = missed. Production formats: {pct(data.production_share)} of reviews after first exposure (internal floor {pct(meta?.production_share_min ?? 0.6)}). {data.challenges} production challenge{data.challenges === 1 ? "" : "s"}.
              </p>
            </div>
            <div className="card p-6">
              <div className="label mb-3">Words that keep failing</div>
              {data.failing.length === 0 ? (
                <p className="text-sm text-dim">None. A word appears here after {data.leech_threshold} lapses, or {data.leech_threshold} misses in {data.window_days} days.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {data.failing.map((f) => (
                    <li key={f.card_id} className="flex items-center justify-between gap-3">
                      <Link to={`/u/${user}/vocab/entry/${f.entry_id ?? f.card_id}`} className="font-medium hover:text-text hover:underline">
                        {f.headword}
                      </Link>
                      <span className="text-xs text-dim">
                        {f.lapses} lapse{f.lapses === 1 ? "" : "s"} · {f.recent_fails} recent miss{f.recent_fails === 1 ? "" : "es"}
                        {f.last_error_label ? ` · ${f.last_error_label}` : ""}
                      </span>
                      <HardButton user={user} id={f.entry_id ?? f.card_id} word={f.headword} on={f.hard} onChange={(hard) => setData((d) => d && { ...d, failing: d.failing.map((x) => (x.card_id === f.card_id ? { ...x, hard } : x)) })} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <p className="text-xs text-dim">
            {data.summary.next_due_at ? `Next card due ${new Date(data.summary.next_due_at).toLocaleString()}. ` : ""}
            {meta?.note}
          </p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- triage

interface TriageEntry {
  id: string;
  headword: string;
  kind: string;
  pos: string;
  cefr: string;
  tier: string;
  category: string;
  definition: string;
  translation_fr: string;
  example: string;
  transparent_fr: number | null;
  transparent: boolean;
  hard: boolean;
}
interface TriageBatch {
  remaining: number;
  total: number;
  done: number;
  known: number;
  learn: number;
  to_verify: number;
  verify_every: number;
  entries: TriageEntry[];
}

/** Fast sort of upcoming words: J = I know it (never introduced), K = to learn. */
export function VocabTriage({ user }: { user: string }) {
  const meta = useMeta();
  const { data, error, loading, reload, setData } = useApi<TriageBatch>(`/api/users/${user}/vocab/triage`);
  const [i, setI] = useState(0);
  const [reveal, setReveal] = useState(false);
  const [history, setHistory] = useState<Array<{ entry: TriageEntry; decision: "known" | "learn" }>>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const cur = data?.entries[i] ?? null;

  const decide = useCallback(
    async (decision: "known" | "learn") => {
      if (!cur || busy || !data) return;
      setBusy(true);
      setNote(null);
      try {
        const r = await api.post<{ verify_scheduled: boolean }>(`/api/users/${user}/vocab/triage`, { entryId: cur.id, decision });
        setHistory((h) => [...h, { entry: cur, decision }]);
        if (r.verify_scheduled) setNote(`“${cur.headword}” will be checked in a production exercise in ${meta?.triage.verify_after_days ?? 7} days (one known word in ${data.verify_every}).`);
        setData({ ...data, remaining: data.remaining - 1, done: data.done + 1, known: data.known + (decision === "known" ? 1 : 0), learn: data.learn + (decision === "learn" ? 1 : 0) });
        setReveal(false);
        if (i + 1 >= data.entries.length) {
          setI(0);
          await reload();
        } else setI(i + 1);
      } finally {
        setBusy(false);
      }
    },
    [cur, busy, data, user, i, reload, setData, meta],
  );
  const undo = useCallback(async () => {
    const last = history[history.length - 1];
    if (!last || busy) return;
    setBusy(true);
    try {
      await api.del(`/api/users/${user}/vocab/triage/${last.entry.id}`);
      setHistory((h) => h.slice(0, -1));
      setNote(`Undone: “${last.entry.headword}”.`);
      setI(0);
      await reload();
    } finally {
      setBusy(false);
    }
  }, [history, busy, user, reload]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      const k = e.key.toLowerCase();
      if (k === "j") void decide("known");
      else if (k === "k") void decide("learn");
      else if (k === "u") void undo();
      else if (k === " ") {
        e.preventDefault();
        setReveal((r) => !r);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [decide, undo]);

  return (
    <div>
      <PageTitle title="Triage" sub="Triage the words that come next, in your introduction order. Words you would use are never introduced; one in ten is checked later by typing it." right={<VocabNav user={user} active="triage" />} />
      {error != null && <ErrorBox error={error} />}
      {loading && !data && <Spinner />}
      {data && (
        <div className="mx-auto max-w-2xl">
          <div className="mb-1 flex items-center justify-between text-xs text-dim">
            <span>
              {data.done} / {data.total} sorted
            </span>
            <span>{data.total ? Math.round((data.done / data.total) * 100) : 0} %</span>
          </div>
          <div className="mb-3">
            <Bar value={data.done} max={Math.max(1, data.total)} />
          </div>
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-dim">
            <span>{data.remaining} left to triage</span>
            <span>{data.known} known</span>
            <span>{data.learn} to learn</span>
            <span>{data.to_verify} known word(s) awaiting a check</span>
          </div>
          {!cur ? (
            <Notice tone="ok">Nothing left to triage: every word in your introduction order has been sorted or is already in your deck.</Notice>
          ) : (
            <div className="card p-6">
              <div className="mb-3 flex flex-wrap gap-1.5 text-xs">
                <span className="chip">{meta?.categories[cur.category] ?? cur.category}</span>
                <span className="chip">{TIER_LABEL(meta, cur.tier)} · {cur.cefr}</span>
                {cur.transparent && <span className="chip" title={`Similarity with the French translation: ${cur.transparent_fr?.toFixed(2)}`}>≈ French cognate</span>}
              </div>
              <div className="line">
                <span className="headword">{cur.headword}</span>
                <Sound word={cur.headword} />
                <HardButton key={cur.id} user={user} id={cur.id} word={cur.headword} on={cur.hard} onChange={(hard) => setData((d) => d && { ...d, entries: d.entries.map((x) => (x.id === cur.id ? { ...x, hard } : x)) })} />
              </div>
              <div className="mt-1 text-sm text-dim">{cur.pos}</div>
              <p className="reading mt-4 text-lg">{cur.example}</p>
              {reveal ? (
                <div className="mt-4 rounded-btn bg-pill p-3 text-sm">
                  <div>{cur.definition}</div>
                  <div className="mt-1 text-dim">FR : {cur.translation_fr}</div>
                </div>
              ) : (
                <button className="btn btn-ghost mt-4 text-xs text-dim" onClick={() => setReveal(true)}>
                  Show meaning <Kbd>Space</Kbd>
                </button>
              )}
              <div className="mt-6 text-center text-base font-medium">Would you use it spontaneously when speaking?</div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button className="btn justify-center py-3" disabled={busy} onClick={() => decide("known")}>
                  Yes, I would <Kbd>J</Kbd>
                </button>
                <button className="btn btn-primary justify-center py-3" disabled={busy} onClick={() => decide("learn")}>
                  No, learn it <Kbd>K</Kbd>
                </button>
              </div>
              <p className="mt-3 text-xs text-dim">
                Not “do I understand it?”: understanding is not enough. <button className="underline" onClick={undo} disabled={!history.length || busy}>Undo last</button> <Kbd>U</Kbd>
              </p>
            </div>
          )}
          {note && <p className="mt-3 text-sm text-muted">{note}</p>}
        </div>
      )}
    </div>
  );
}
