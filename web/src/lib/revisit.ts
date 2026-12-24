/** Exercises whose latest scored attempt was not perfect, weakest first (Focus page). */
export function toRevisit<T extends { exercise_id: string; accuracy: number | null; submitted_at: string }>(attempts: T[]): T[] {
  const latest = new Map<string, T>();
  for (const a of attempts) {
    const seen = latest.get(a.exercise_id);
    if (!seen || a.submitted_at > seen.submitted_at) latest.set(a.exercise_id, a);
  }
  return [...latest.values()].filter((a) => a.accuracy != null && a.accuracy < 1).sort((a, b) => a.accuracy! - b.accuracy! || b.submitted_at.localeCompare(a.submitted_at));
}
