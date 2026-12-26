import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useApi } from "../lib/useApi";
import { useRouter } from "../lib/router";
import { findItems, type FinderItem } from "../lib/finder";
import { TASK_ORDER } from "../lib/format";
import { TASK_LABEL } from "../../../shared/schema";
import { IconArrowUpRight, IconBook, IconLayers, IconLibrary, IconGrid, type IconComponent } from "./icons";
import { Modal } from "./studio";

const ICON: Record<FinderItem["group"], IconComponent> = { page: IconGrid, task: IconLayers, exercise: IconBook, word: IconLibrary };

/** Search over what the profile can open: pages, task types, exercises, and the vocabulary bank with its personal cards. */
export function Finder({ user, pages, close }: { user: string; pages: FinderItem[]; close: () => void }) {
  const { navigate } = useRouter();
  const [query, setQuery] = useState("");
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(query.trim()), 160);
    return () => window.clearTimeout(id);
  }, [query]);
  const exercises = useApi<Array<{ id: string; title: string; label: string }>>("/api/exercises");
  const words = useApi<{ entries: Array<{ id: string; headword: string; translation_fr: string | null }> }>(settled.length > 1 ? `/api/users/${user}/vocab/entries?q=${encodeURIComponent(settled)}` : null);
  const items = useMemo<FinderItem[]>(
    () => [
      ...pages,
      ...TASK_ORDER.map((t) => ({ id: t, label: TASK_LABEL[t], detail: "Task type", to: `/u/${user}/practice/${t}`, group: "task" as const })),
      ...(words.data?.entries ?? []).map((w) => ({ id: w.id, label: w.headword, detail: w.translation_fr ?? "Personal card", to: `/u/${user}/vocab/entry/${w.id}`, group: "word" as const })),
      ...(exercises.data ?? []).map((e) => ({ id: e.id, label: e.title, detail: e.label, to: `/u/${user}/drill/${e.id}`, group: "exercise" as const })),
    ],
    [pages, words.data, exercises.data, user],
  );
  const matches = findItems(items, query);
  const open = (m: FinderItem | undefined) => {
    if (!m) return;
    close();
    navigate(m.to);
  };
  // Arrow keys move through the field and the results; Tab works too.
  const arrows = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const stops = [...e.currentTarget.querySelectorAll<HTMLElement>("input, button")];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    stops[(at + (e.key === "ArrowDown" ? 1 : -1) + stops.length) % stops.length]?.focus();
  };
  const searching = query.trim() !== settled || words.loading || exercises.loading;
  return (
    <Modal title="Search" close={close}>
      <div onKeyDown={arrows}>
        <input
          className="field"
          placeholder="Find a page, task, exercise or word…"
          aria-label="Search pages, tasks, exercises and words"
          value={query}
          autoComplete="off"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              open(matches[0]);
            }
          }}
        />
        {matches.map((m) => {
          const Icon = ICON[m.group];
          return (
            <button key={`${m.group}:${m.id}`} type="button" className="row" onClick={() => open(m)}>
              <Icon />
              <span className="grow">
                {m.label}
                {m.group !== "page" && <small>{m.detail}</small>}
              </span>
              <IconArrowUpRight />
            </button>
          );
        })}
        {!matches.length && <p role="status">{searching ? "Searching…" : "No results found."}</p>}
      </div>
    </Modal>
  );
}
