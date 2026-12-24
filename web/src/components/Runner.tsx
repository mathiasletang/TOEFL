import { useEffect, useState, type ReactNode } from "react";
import type { AnswerCount } from "../lib/answers";
import { count } from "../lib/format";
import { IconX } from "./icons";
import { Modal } from "./studio";

/** Full-screen frame of the exercises, the simulations and the daily session: a thin bar and no navigation. */
export function Runner({ onExit, leave, title, right, progress, children }: { onExit: () => void; leave?: ReactNode; title: ReactNode; right?: ReactNode; progress?: ReactNode; children: ReactNode }) {
  // `leave`: what happens to the work in progress, asked before going out. Without it, Exit is immediate.
  const [asking, setAsking] = useConfirm(leave == null);
  return (
    <div className="runner">
      <div className="runtop">
        <header className="runbar">
          <button type="button" className="line exit" onClick={() => (leave != null ? setAsking(true) : onExit())}>
            <IconX /> Exit
          </button>
          <div className="runtitle">{title}</div>
          <div className="runright">{right}</div>
        </header>
        {progress}
      </div>
      <main className="work">{children}</main>
      {asking && (
        <Confirm title="Leave this exercise?" action="Leave" close={() => setAsking(false)} onConfirm={onExit}>
          {leave}
        </Confirm>
      )}
    </div>
  );
}

export function Meter({ fraction, label }: { fraction: number; label: string }) {
  const p = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
  return (
    <div className="meter" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p}>
      <b style={{ width: `${p}%` }} />
    </div>
  );
}

/** Bar under an exercise: what is answered so far on the left, the actions on the right. */
export function Dock({ answers, children }: { answers?: AnswerCount; children?: ReactNode }) {
  return (
    <div className="finish dock">
      <div className="answerstats">
        {answers?.unit === "words" ? (
          <span>{count(answers.done, "word")}</span>
        ) : (
          answers && (
            <>
              <div className="dots" aria-hidden>
                {Array.from({ length: answers.total }, (_, i) => (
                  <span key={i} className={i < answers.done ? "filled" : ""} />
                ))}
              </div>
              <span>
                {answers.done} / {answers.total} {answers.unit}
              </span>
            </>
          )
        )}
      </div>
      {children && <div className="line">{children}</div>}
    </div>
  );
}

/** Confirmation dialog for the actions that cannot be undone. */
export function Confirm({ title, children, action, danger, onConfirm, close }: { title: string; children: ReactNode; action: string; danger?: boolean; onConfirm: () => void; close: () => void }) {
  return (
    <Modal title={title} close={close}>
      <p>{children}</p>
      <div className="between">
        <button type="button" className="secondary" data-autofocus onClick={close}>
          Go back
        </button>
        <button
          type="button"
          className={danger ? "secondary danger" : "primary"}
          onClick={() => {
            close();
            onConfirm();
          }}
        >
          {action}
        </button>
      </div>
    </Modal>
  );
}

/** Closes a pending confirmation when its reason disappears (time is up, answer already sent). */
export function useConfirm(stale: boolean) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (stale) setOpen(false);
  }, [stale]);
  return [open && !stale, setOpen] as const;
}
