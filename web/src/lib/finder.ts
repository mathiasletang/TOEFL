/** Matching used by the search dialog (Ctrl/Cmd+K). Pure, so it can be tested without a browser. */
export interface FinderItem {
  id: string;
  label: string;
  detail: string;
  to: string;
  group: "page" | "task" | "exercise" | "word";
}

export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

/** Every word of the query must appear in the label or the detail; labels starting with the query come first, then the original order. */
export function findItems(items: FinderItem[], query: string, limit = 8): FinderItem[] {
  const q = fold(query);
  if (!q) return items.filter((i) => i.group === "page").slice(0, limit);
  const words = q.split(/\s+/);
  return items
    .flatMap((item, order) => {
      const label = fold(item.label);
      const text = `${label} ${fold(item.detail)}`;
      if (!words.every((w) => text.includes(w))) return [];
      return [{ item, order, rank: label.startsWith(q) ? 0 : label.includes(q) ? 1 : 2 }];
    })
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .slice(0, limit)
    .map((x) => x.item);
}
