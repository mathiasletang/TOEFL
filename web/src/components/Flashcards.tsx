import { useCallback, useEffect, useRef, useState } from "react";
import type { VocabEntry } from "../../../shared/vocab";
import { api } from "../lib/api";
import { cap } from "../lib/format";
import { Link } from "../lib/router";
import { inDeck, markHard, swipe, type BankRow } from "../lib/vocabBank";
import { IconArrowRight, IconArrowUpRight, IconCheckAll, IconChevronLeft, IconChevronRight, IconReplay } from "./icons";
import { IconBtn, Modal, useToast } from "./studio";
import { DeckButton, HardButton, Sound } from "./words";

/** Pronunciation and examples are only in the full entry: loaded card by card. */
const details = new Map<string, Promise<VocabEntry | null>>();
function entryOf(user: string, id: string): Promise<VocabEntry | null> {
  if (!details.has(id)) {
    const load = api.get<{ entry: VocabEntry | null }>(`/api/users/${user}/vocab/entries/${id}`).then((r) => r.entry);
    load.catch(() => details.delete(id));
    details.set(id, load);
  }
  return details.get(id)!;
}

/**
 * Free browsing of a list of words: flip, swipe, sort. It does not schedule anything;
 * spaced repetition stays in the daily session.
 */
export function Flashcards({ user, pack, initial, categories, update, close }: { user: string; pack: BankRow[]; initial: number; categories: Record<string, string>; update: (id: string, patch: Partial<BankRow>) => void; close: () => void }) {
  const toast = useToast();
  const [index, setIndex] = useState(initial);
  const [turned, setTurned] = useState(false);
  const [dir, setDir] = useState(1);
  const [busy, setBusy] = useState(false);
  const [entry, setEntry] = useState<VocabEntry | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const w = pack[index]!;
  const many = pack.length > 1;

  useEffect(() => {
    let live = true;
    setEntry(null);
    if (w.tier !== "personal")
      entryOf(user, w.id).then(
        (e) => live && setEntry(e),
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, [user, w.id, w.tier]);

  const move = useCallback(
    (d: number) => {
      if (!many) return;
      setDir(d);
      setTurned(false);
      setIndex((i) => (i + pack.length + d) % pack.length);
    },
    [many, pack.length],
  );
  const flip = useCallback((v?: boolean) => {
    setTurned((t) => v ?? !t);
    // The button just used is on the hidden face now: keep the focus on the card.
    stage.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        move(e.key === "ArrowRight" ? 1 : -1);
      } else if (e.key === " ") {
        // Space presses a button reached with the keyboard; anywhere else it flips the card.
        if ((e.target as HTMLElement).matches?.("button:focus-visible, a:focus-visible")) return;
        e.preventDefault();
        flip();
      }
    };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, [move, flip]);

  // The card follows the finger sideways; a vertical move is left to the browser.
  useEffect(() => {
    const node = stage.current!;
    const drag = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!from.current || !t || e.touches.length !== 1) return;
      const dx = t.clientX - from.current.x;
      const dy = t.clientY - from.current.y;
      if (Math.abs(dx) > Math.abs(dy) * 1.25 && Math.abs(dx) > 5) {
        if (e.cancelable) e.preventDefault();
        node.style.translate = `${Math.max(-54, Math.min(54, dx * 0.32))}px 0`;
      } else if (Math.abs(dy) > 18) {
        from.current = null;
        node.style.translate = "";
      }
    };
    node.addEventListener("touchmove", drag, { passive: false });
    return () => node.removeEventListener("touchmove", drag);
  }, [index]);

  const known = w.status === "known";
  const hadCard = useRef(new Map<string, boolean>());
  const toggleKnown = async () => {
    setBusy(true);
    try {
      if (!known) {
        await api.post(`/api/users/${user}/vocab/triage`, { entryId: w.id, decision: "known" });
        hadCard.current.set(w.id, inDeck(w));
        update(w.id, { status: "known", in_deck: true, hard: false });
      } else if (hadCard.current.get(w.id)) {
        await api.post(`/api/users/${user}/vocab/triage`, { entryId: w.id, decision: "learn" });
        update(w.id, { status: "new", in_deck: true });
      } else {
        await api.del(`/api/users/${user}/vocab/triage/${w.id}`);
        update(w.id, { status: "new", in_deck: false });
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };
  const sortable = w.tier !== "personal" && (w.status === "new" || w.status === "known");
  const deckButton = w.tier !== "personal" && !known && <DeckButton key={w.id} user={user} id={w.id} on={inDeck(w)} onChange={(on) => update(w.id, { in_deck: on, status: "new" })} />;
  const marks = (
    <div className="line marks">
      <HardButton key={w.id} user={user} id={w.id} word={w.headword} on={w.hard} onChange={(on) => update(w.id, markHard(w, on))} />
      {deckButton}
    </div>
  );

  return (
    <Modal title="Flashcards" close={close} className="flash">
      <div className="between position">
        <IconBtn label="Previous card" disabled={!many} onClick={() => move(-1)}>
          <IconChevronLeft />
        </IconBtn>
        <div className="meter" aria-hidden>
          <b style={{ width: `${(100 * (index + 1)) / pack.length}%` }} />
        </div>
        <span>
          {index + 1} / {pack.length}
        </span>
        <IconBtn label="Next card" disabled={!many} onClick={() => move(1)}>
          <IconChevronRight />
        </IconBtn>
      </div>
      <div
        className={`cardmove ${dir < 0 ? "back" : ""}`}
        key={index}
        ref={stage}
        tabIndex={-1}
        data-autofocus
        onTouchStart={(e) => {
          const t = e.touches[0];
          from.current = t && e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchCancel={() => {
          from.current = null;
          stage.current!.style.translate = "";
        }}
        onTouchEnd={(e) => {
          stage.current!.style.translate = "";
          const t = e.changedTouches[0];
          const start = from.current;
          from.current = null;
          const d = t && start ? swipe(t.clientX - start.x, t.clientY - start.y) : 0;
          if (d) move(d);
        }}
      >
        <div className={`flipcard ${turned ? "turned" : ""}`}>
          <div className="face front" inert={turned}>
            <div className="between">
              <div className="line">
                {w.cefr && <span className="tag">{w.cefr}</span>}
                {w.category ? (categories[w.category] ?? cap(w.category)) : "Personal card"}
              </div>
              {marks}
            </div>
            <div className="wordface">
              <i>{w.headword}</i>
              <div className="line">
                {[entry?.ipa, w.pos].filter(Boolean).join(" · ")}
                <Sound word={w.headword} />
              </div>
            </div>
            <button type="button" className="primary" onClick={() => flip(true)}>
              Reveal meaning <IconReplay />
            </button>
          </div>
          <div className="face reverse" inert={!turned} aria-live="polite">
            <div className="between">
              <div className="line">
                <b>{w.headword}</b>
                <Sound word={w.headword} />
              </div>
              {marks}
            </div>
            <h2 lang="fr">{w.translation_fr ?? "Personal card"}</h2>
            <p>{w.definition ? cap(w.definition) : "No source sentence was saved with this word."}</p>
            {entry?.spelling_trap && <p>Spelling: {entry.spelling_trap}</p>}
            {entry?.example_academic && <blockquote>{entry.example_academic}</blockquote>}
            <div className="between faceend">
              <button type="button" className="textlink" onClick={() => flip(false)}>
                <IconReplay size={15} /> See word
              </button>
              <Link to={`/u/${user}/vocab/entry/${w.id}`} className="textlink">
                Full entry <IconArrowUpRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </div>
      <div className="between">
        {sortable ? (
          <button type="button" className="secondary" aria-pressed={known} disabled={busy} onClick={() => void toggleKnown()} title="Known words never come as new cards; one in ten is checked later">
            <IconCheckAll /> {known ? "Known" : "I know this"}
          </button>
        ) : (
          <small>{w.due ? "Due in your daily session" : "Scheduled in your daily session"}</small>
        )}
        <button type="button" className="primary" onClick={() => (many ? move(1) : close())}>
          {many ? "Next" : "Done"} <IconArrowRight />
        </button>
      </div>
      <div className="hints">
        <span>
          <kbd>Space</kbd> Flip
        </span>
        <span>
          <kbd>←</kbd> <kbd>→</kbd> Navigate
        </span>
      </div>
      {many && <small className="swipehint">Swipe to change cards</small>}
    </Modal>
  );
}
