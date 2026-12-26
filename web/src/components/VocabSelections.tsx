import { useState } from "react";
import type { VocabSelection } from "../../../shared/vocab";
import { api } from "../lib/api";
import { useProfiles } from "../lib/profiles";
import type { BankRow } from "../lib/vocabBank";
import { IconArrowRight, IconFlag } from "./icons";
import { Toggle, useToast } from "./studio";

/** The targeted selections of the bank: study one as flashcards, list it, or put it first in the daily session. */
export function VocabSelections({
  user,
  rows,
  selections,
  active,
  hardShown,
  study,
  show,
  showHard,
}: {
  user: string;
  rows: BankRow[];
  selections: Record<VocabSelection, { label: string; note: string }>;
  active: "" | VocabSelection;
  hardShown: boolean;
  study: (words: BankRow[]) => void;
  show: (selection: "" | VocabSelection) => void;
  showHard: (on: boolean) => void;
}) {
  const { profiles, reload } = useProfiles();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const focus = profiles?.find((p) => p.id === user)?.vocab_focus ?? null;

  const hard = rows.filter((r) => r.hard);

  const putFirst = async (id: VocabSelection, on: boolean) => {
    setBusy(true);
    try {
      await api.patch(`/api/users/${user}`, { vocab_focus: on ? id : null });
      await reload();
      toast(on ? `New words now come from “${selections[id].label}” first` : "New words are back in the normal order");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="selections-title">
      <div className="sectionhead">
        <h2 id="selections-title">Targeted selections</h2>
      </div>
      <div className="selections">
        <article className="panel">
          <div className="between">
            <h3>My hard words</h3>
            <span className="tag">
              {hard.length} word{hard.length === 1 ? "" : "s"}
            </span>
          </div>
          <p>
            The words you really don't know, picked by you. Press the flag <IconFlag size={16} className="inline align-[-2px]" title="flag" /> on any word to add it here.
          </p>
          <div className="line">
            <button type="button" className="primary" disabled={!hard.length} onClick={() => study(hard)} aria-label="Study my hard words">
              Study <IconArrowRight />
            </button>
            <button type="button" className="secondary" aria-pressed={hardShown} disabled={!hard.length && !hardShown} onClick={() => showHard(!hardShown)} aria-label={hardShown ? "Show all words" : "See the list: my hard words"}>
              {hardShown ? "Show all words" : "See the list"}
            </button>
          </div>
          <div className="first">Press the flag again once you know a word.</div>
        </article>
        {(Object.keys(selections) as VocabSelection[]).map((id) => {
          const words = rows.filter((r) => r.selections.includes(id));
          const left = words.filter((r) => r.status !== "known");
          const { label, note } = selections[id];
          return (
            <article className="panel" key={id}>
              <div className="between">
                <h3>{label}</h3>
                <span className="tag">{words.length} words</span>
              </div>
              <p>{note}</p>
              <div className="line">
                <button type="button" className="primary" disabled={!words.length} onClick={() => study(left.length ? left : words)} aria-label={`Study ${label}`}>
                  Study <IconArrowRight />
                </button>
                <button type="button" className="secondary" aria-pressed={active === id} onClick={() => show(active === id ? "" : id)} aria-label={`${active === id ? "Show all words" : "See the list"}: ${label}`}>
                  {active === id ? "Show all words" : "See the list"}
                </button>
              </div>
              <div className="between first">
                <span>First in the daily session</span>
                <Toggle value={focus === id} change={(on) => !busy && void putFirst(id, on)} label={`${label}: first in the daily session`} />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
