import { useState, type CSSProperties, type ReactNode } from "react";
import type { TaskType } from "../../../shared/schema";
import { ago, clock, count, pct } from "../lib/format";
import { Link } from "../lib/router";
import { IconChevronRight, IconLayers, SECTION_ICON } from "./icons";
import { More } from "./studio";

/** Row of GET /api/exercises?userId=…: no answers, only what a list needs. */
export interface ExerciseRow {
  id: string;
  task_type: TaskType;
  label: string;
  section: string;
  difficulty: string;
  title: string;
  items: number;
  hard: boolean;
  /** Part of the Expert space. */
  expert: boolean;
  drill_seconds: number | null;
  attempts: number;
  best: number | null;
  last: string | null;
}

const history = (e: ExerciseRow) => (e.attempts ? `${e.attempts}× · ${e.best == null ? "self-review" : `best ${pct(e.best)}`} · ${ago(e.last)}` : null);

export function ExerciseRows({ list, href, detail, first = 18 }: { list: ExerciseRow[]; href: (e: ExerciseRow) => string; detail?: (e: ExerciseRow) => ReactNode; first?: number }) {
  const [shown, setShown] = useState(first);
  return (
    <div className="exlist">
      {list.slice(0, shown).map((e, i) => {
        const Icon = SECTION_ICON[e.section] ?? IconLayers;
        const past = history(e);
        return (
          <Link key={e.id} to={href(e)} className="row drill" style={{ "--i": Math.min(i % 24, 7) } as CSSProperties} title={`${e.id} · ${e.difficulty}${e.hard || e.expert ? " · traps annotated" : ""}`}>
            <span className="glyph">
              <Icon size={19} />
            </span>
            <span className="grow">
              <b>{e.title.charAt(0).toUpperCase() + e.title.slice(1)}</b>
              <small>
                {detail?.(e) ?? (
                  <>
                    {e.label} · {count(e.items, "item")}
                    {past && ` · ${past}`}
                  </>
                )}
              </small>
            </span>
            <span className="tag">{e.expert ? "Expert" : e.hard ? "Hard" : e.difficulty}</span>
            <span className="drilltime" title={e.drill_seconds ? "Training time limit" : undefined}>
              {e.drill_seconds ? clock(e.drill_seconds) : "Oral"}
            </span>
            <span className="launch">
              <IconChevronRight size={17} />
            </span>
          </Link>
        );
      })}
      <More shown={shown} set={setShown} total={list.length} />
    </div>
  );
}
