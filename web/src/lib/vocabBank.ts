import type { VocabSelection } from "../../../shared/vocab";
import { fold } from "./finder";

/** Row of GET /api/users/:id/vocab/entries. */
export interface BankRow {
  id: string;
  card_id: string | null;
  headword: string;
  kind: string;
  pos: string | null;
  cefr: string | null;
  tier: string;
  category: string | null;
  definition: string | null;
  translation_fr: string | null;
  status: "new" | "known" | "learning" | "mature";
  in_deck: boolean;
  due: boolean;
  transparent_fr: number | null;
  transparent: boolean;
  selections: VocabSelection[];
  hard: boolean;
}

export interface BankFilter {
  scope: "all" | "deck" | "known" | "hard";
  q: string;
  tier: string;
  cefr: string;
  category: string;
  status: "" | "new" | "learning" | "mature" | "due";
  transparent: "" | "1" | "0";
  selection: "" | VocabSelection;
}
export const NO_FILTER: BankFilter = { scope: "all", q: "", tier: "", cefr: "", category: "", status: "", transparent: "", selection: "" };

/** A word marked as known in the triage has a card too, but it is not something to study. */
export const inDeck = (r: Pick<BankRow, "in_deck" | "status">) => r.in_deck && r.status !== "known";

/** Change of a row when its flag is set or removed: a hard word is no longer a known one. */
export const markHard = (r: Pick<BankRow, "status">, on: boolean): Partial<BankRow> => (on && r.status === "known" ? { hard: on, status: "new" } : { hard: on });

export function filterBank(rows: BankRow[], f: BankFilter): BankRow[] {
  const q = fold(f.q);
  return rows.filter(
    (r) =>
      (f.scope === "all" || (f.scope === "known" ? r.status === "known" : f.scope === "hard" ? r.hard : inDeck(r))) &&
      (!f.tier || r.tier === f.tier) &&
      (!f.cefr || r.cefr === f.cefr) &&
      (!f.category || r.category === f.category) &&
      (!f.status || (f.status === "due" ? r.due : r.status === f.status)) &&
      (!f.transparent || r.transparent === (f.transparent === "1")) &&
      (!f.selection || r.selections.includes(f.selection)) &&
      (!q || fold(`${r.headword} ${r.translation_fr ?? ""} ${r.definition ?? ""}`).includes(q)),
  );
}

export function shuffle<T>(list: T[], random: () => number = Math.random): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Direction of a horizontal swipe: 1 = next (to the left), -1 = previous, 0 = a tap or a vertical scroll. */
export function swipe(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) <= 55 || Math.abs(dx) <= Math.abs(dy) * 1.25) return 0;
  return dx > 0 ? -1 : 1;
}
