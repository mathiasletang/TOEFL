import { addDays } from "./today";

/** One row per local day and section (server/analytics.ts, `activity`). */
export interface ActivityRow {
  date: string;
  section: string;
  attempts: number;
  ms: number;
  raw: number;
  max: number;
}
export type Period = "week" | "all";

export function summarize(rows: ActivityRow[], period: Period, today: string) {
  const from = addDays(today, -6);
  const kept = period === "week" ? rows.filter((r) => r.date >= from && r.date <= today) : rows;
  const sum = (list: ActivityRow[], k: "attempts" | "ms" | "raw" | "max") => list.reduce((a, r) => a + r[k], 0);
  /** Share of the points won on automatically scored tasks; null without any. */
  const accuracy = (list: ActivityRow[]) => (sum(list, "max") ? sum(list, "raw") / sum(list, "max") : null);
  return {
    attempts: sum(kept, "attempts"),
    ms: sum(kept, "ms"),
    days: new Set(kept.map((r) => r.date)).size,
    accuracy: accuracy(kept),
    bySection: (s: string) => accuracy(kept.filter((r) => r.section === s)),
    /** The last 7 days, today included, whatever the period. */
    week: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(from, i);
      return { date, attempts: sum(rows.filter((r) => r.date === date), "attempts") };
    }),
  };
}

/** Local calendar day of an ISO timestamp. */
export function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
