/** Reading page: long texts at three levels, where a click on any word shows its translation. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { lexiconKeys, LIBRARY_LEVEL_LABEL, LIBRARY_LEVELS, segment, type Gloss, type LexiconWord, type LibraryLevel, type Meanings, type Segment } from "../../../shared/library";
import { api } from "../lib/api";
import { fold } from "../lib/finder";
import { Link } from "../lib/router";
import { useApi } from "../lib/useApi";
import { IconArrowLeft, IconArrowRight, IconArrowUpRight, IconBook, IconCheck, IconX } from "../components/icons";
import { Empty, IconBtn, SearchBox, SectionHead, Tabs, Toggle } from "../components/studio";
import { ErrorBox, PageTitle, Spinner } from "../components/ui";
import { Sound } from "../components/words";

interface Row {
  id: string;
  level: LibraryLevel;
  topic: string;
  title: string;
  words: number;
  read_at: string | null;
}

const LEVEL_NOTE: Record<LibraryLevel, string> = {
  c1plus: "Dense texts of about 1,150 words, on concrete subjects.",
  c2: "Around 1,300 words, with longer arguments and more idiomatic language.",
  expert: "Around 1,500 words: irony, allusion and complex sentences, as in essays written for native readers.",
};

export function Library({ user }: { user: string }) {
  const [level, setLevel] = useState<LibraryLevel>(() => LIBRARY_LEVELS.find((l) => l === new URLSearchParams(window.location.search).get("level")) ?? "c1plus");
  const [topic, setTopic] = useState("");
  const [text, setText] = useState("");
  const [unread, setUnread] = useState(false);
  const { data, error } = useApi<Row[]>(`/api/users/${user}/library`);
  useEffect(() => window.history.replaceState(null, "", `${window.location.pathname}?level=${level}`), [level]);
  const all = useMemo(() => data?.filter((t) => t.level === level) ?? [], [data, level]);
  const topics = useMemo(() => [...new Set((data ?? []).map((t) => t.topic))].sort(), [data]);
  const list = all.filter((t) => (!topic || t.topic === topic) && (!unread || !t.read_at) && (!text || fold(`${t.title} ${t.topic}`).includes(fold(text))));
  const next = all.find((t) => !t.read_at);
  const reset = () => {
    setTopic("");
    setText("");
    setUnread(false);
  };
  return (
    <>
      <PageTitle
        title="Reading"
        sub="Texts to meet as many words as possible. Click any word to see its translation."
        right={<Tabs label="Level" items={LIBRARY_LEVELS} value={level} set={setLevel} names={LIBRARY_LEVEL_LABEL} />}
      />
      {error ? <ErrorBox error={error} /> : null}
      <SectionHead title={`${LIBRARY_LEVEL_LABEL[level]} texts`} tag={data ? `${all.filter((t) => t.read_at).length} of ${all.length} read` : null}>
        {next && (
          <Link to={`/u/${user}/library/${next.id}`} className="primary">
            Next text <IconArrowRight />
          </Link>
        )}
      </SectionHead>
      <p className="note !mt-0 mb-5">{LEVEL_NOTE[level]} Levels are our own estimate, not an official rating.</p>
      <div className="filterbar">
        <SearchBox label="Search texts" value={text} set={setText} />
        <select className="field" aria-label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="">All topics</option>
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <div className="line">
          Unread only <Toggle value={unread} change={setUnread} label="Unread only" />
        </div>
      </div>
      {!data && !error && <Spinner />}
      {data && !list.length && <Empty reset={reset}>No text in this selection</Empty>}
      <div className="exlist">
        {list.map((t, i) => (
          <Link key={t.id} to={`/u/${user}/library/${t.id}`} className="row drill" style={{ "--i": Math.min(i, 7) } as CSSProperties}>
            <span className="glyph">{t.read_at ? <IconCheck size={19} /> : <IconBook size={19} />}</span>
            <span className="grow">
              <b>{t.title}</b>
              <small>
                {t.topic} · {t.words} words{t.read_at && " · read"}
              </small>
            </span>
            <span className="launch">
              <IconArrowUpRight size={17} />
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}

interface TextDetail {
  id: string;
  level: LibraryLevel;
  topic: string;
  title: string;
  paragraphs: string[];
  glosses: Gloss[];
  words: Record<string, LexiconWord>;
  meanings: Record<string, Meanings>;
  word_count: number;
  read_at: string | null;
  next: { id: string; title: string } | null;
}

interface Picked {
  paragraph: number;
  start: number;
  text: string;
  gloss: Gloss | null;
  word: LexiconWord | null;
  meanings: Meanings | null;
  x: number;
  y: number;
}

export function LibraryReader({ user, textId }: { user: string; textId: string }) {
  const url = `/api/users/${user}/library/${textId}`;
  const { data, error, setData } = useApi<TextDetail>(url);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [marked, setMarked] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);
  const article = useRef<HTMLElement>(null);
  const parts = useMemo(() => (data ? [data.title, ...data.paragraphs].map((p) => segment(p, data.glosses)) : []), [data]);

  useEffect(() => {
    if (!picked) return;
    const card = article.current?.querySelector(".wordcard")?.getBoundingClientRect();
    const word = article.current?.querySelector(".picked")?.getBoundingClientRect();
    if (card && word) {
      // On a phone the card stays at the bottom of the screen: keep the word above it. Elsewhere, bring the whole card into view.
      const by = window.innerWidth <= 570 ? word.bottom + 14 - card.top : Math.min(card.bottom + 14 - window.innerHeight, word.top - 90);
      if (by > 0) window.scrollBy({ top: by, behavior: "smooth" });
    }
    const key = (e: KeyboardEvent) => e.key === "Escape" && setPicked(null);
    const away = (e: Event) => !(e.target as HTMLElement).closest?.("[data-word], .wordcard") && setPicked(null);
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", away);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", away);
    };
  }, [picked]);

  if (error) return <ErrorBox error={error} />;
  if (!data) return <Spinner />;

  const onClick = (e: MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-word]");
    if (!el || !article.current) return;
    const [paragraph, index] = el.dataset.word!.split(":").map(Number) as [number, number];
    const s = parts[paragraph + 1]![index]!;
    const box = article.current.getBoundingClientRect();
    const at = [...el.getClientRects()].find((r) => e.clientY >= r.top && e.clientY <= r.bottom) ?? el.getBoundingClientRect();
    setPicked({
      paragraph,
      start: s.start,
      text: s.text,
      gloss: s.gloss != null ? data.glosses[s.gloss]! : null,
      word: s.word ? (data.words[lexiconKeys(s.text)[0]!] ?? null) : null,
      meanings: s.gloss != null ? (data.meanings[data.glosses[s.gloss]!.form.toLowerCase()] ?? null) : null,
      x: at.left - box.left,
      y: at.bottom - box.top,
    });
  };
  const render = (list: Segment[], paragraph: number) =>
    list.map((s, i) =>
      s.gloss == null && !s.word ? (
        s.text
      ) : (
        <span key={i} data-word={`${paragraph}:${i}`} className={`${s.gloss != null ? "hardword" : ""} ${picked?.paragraph === paragraph && picked.start === s.start ? "picked" : ""}`}>
          {s.text}
        </span>
      ),
    );
  const toggleRead = async () => {
    try {
      const r = data.read_at ? await api.del<{ read_at: string | null }>(`${url}/read`) : await api.put<{ read_at: string | null }>(`${url}/read`);
      setFailed(null);
      setData({ ...data, read_at: r.read_at });
    } catch (e) {
      setFailed(e);
    }
  };

  return (
    <div className="reader">
      <Link to={`/u/${user}/library?level=${data.level}`} className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-dim hover:text-text">
        <IconArrowLeft size={16} /> All texts
      </Link>
      <div className="between readerbar">
        <div className="line">
          <span className="tag">{LIBRARY_LEVEL_LABEL[data.level]}</span>
          <span className="note">
            {data.topic} · {data.word_count} words
          </span>
        </div>
        <div className="line note">
          Show hard words <Toggle value={marked} change={setMarked} label="Show hard words" />
        </div>
      </div>
      <article ref={article} lang="en" className={marked ? "marked" : ""} onClick={onClick}>
        <h1>{render(parts[0]!, -1)}</h1>
        <p className="note">Read it once without clicking, then go back to the words you did not know.</p>
        {data.paragraphs.map((_, i) => (
          <p key={i} className="reading">
            {render(parts[i + 1]!, i)}
          </p>
        ))}
        {picked && <WordCard key={`${picked.paragraph}:${picked.start}`} url={url} at={picked} width={article.current?.clientWidth ?? 600} close={() => setPicked(null)} />}
      </article>
      <div className="line readerend">
        <button type="button" className={data.read_at ? "secondary" : "primary"} onClick={toggleRead}>
          <IconCheck /> {data.read_at ? "Read: mark as unread" : "I have read it"}
        </button>
        {data.next && (
          <Link to={`/u/${user}/library/${data.next.id}`} className="secondary">
            Next: {data.next.title} <IconArrowRight />
          </Link>
        )}
      </div>
      {failed ? <ErrorBox error={failed} /> : null}
      <details className="wordlist">
        <summary>Hard words of this text ({data.glosses.length})</summary>
        <dl>
          {data.glosses.map((g, i) => (
            <div key={i}>
              <dt>{g.form}</dt>
              <dd>
                <b lang="fr">{g.fr}</b>
                <span>{g.sense}</span>
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

const CARD = 330;
function WordCard({ url, at, width, close }: { url: string; at: Picked; width: number; close: () => void }) {
  const [state, setState] = useState<{ message: string; done: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ created: boolean; headword: string }>(`${url}/words`, { paragraph: at.paragraph, start: at.start });
      setState({ message: r.created ? `“${r.headword}” is in your deck.` : `“${r.headword}” was already in your deck.`, done: true });
    } catch (e) {
      setState({ message: e instanceof Error ? e.message : "The word could not be saved.", done: false });
    }
    setBusy(false);
  };
  const known = at.gloss ?? at.word;
  const base = at.word && at.word.base.toLowerCase() !== at.text.toLowerCase() ? at.word.base : null;
  return (
    <div className="wordcard" role="dialog" aria-label={at.text} style={{ "--x": `${Math.max(0, Math.min(at.x - 20, width - CARD))}px`, "--y": `${at.y + 8}px` } as CSSProperties}>
      <div className="between">
        <div className="line">
          <strong>{at.text}</strong>
          <Sound word={at.text} />
        </div>
        <IconBtn label="Close" onClick={close}>
          <IconX />
        </IconBtn>
      </div>
      {base && <p className="note">from “{base}”</p>}
      {known ? (
        <p className="fr" lang="fr">
          {known.fr}
        </p>
      ) : (
        <p>Proper name: no translation.</p>
      )}
      {at.gloss ? (
        <p>
          <span className="note">In this text: </span>
          {at.gloss.sense}
        </p>
      ) : (
        known && <p className="note">Usual meanings</p>
      )}
      {at.meanings && (
        <div className="meanings">
          <p className="note">
            {at.meanings.senses.length} meanings of “{at.meanings.base}”
          </p>
          <ol>
            {at.meanings.senses.map((m) => (
              <li key={m.fr}>
                <b lang="fr">{m.fr}</b>
                <span>{m.example}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <div aria-live="polite">{state && <p className="note">{state.message}</p>}</div>
      {known && !state?.done && (
        <button type="button" className="primary" disabled={busy} onClick={save}>
          Add to my vocabulary
        </button>
      )}
    </div>
  );
}
