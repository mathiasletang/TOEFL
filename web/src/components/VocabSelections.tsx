import { useState } from "react";
import type { VocabSelection } from "../../../shared/vocab";
import { api } from "../lib/api";
import { useProfiles } from "../lib/profiles";
import type { BankRow } from "../lib/vocabBank";
import { IconArrowRight } from "./icons";
import { Toggle, useToast } from "./studio";

/** The targeted selections of the bank: study one as flashcards, list it, or put it first in the daily session. */
export function VocabSelections({
  user,
  rows,
  selections,
  active,
  study,
  show,
}: {
  user: string;
  rows: BankRow[];
  selections: Record<VocabSelection, { label: string; note: string }>;
  active: "" | VocabSelection;
  study: (words: BankRow[]) => void;
  show: (selection: "" | VocabSelection) => void;
}) {
  const { profiles, reload } = useProfiles();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const focus = profiles?.find((p) => p.id === user)?.vocab_focus ?? null;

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
