/** Building blocks of the studio interface, shared by every page. Styles: web/src/studio.css. */
import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useIndicator } from "../lib/motion";
import { Link } from "../lib/router";
import { cap, count, SECTION_LABEL, SECTION_ORDER } from "../lib/format";
import { IconArrowUpRight, IconChevronDown, IconSearch, IconTextSearch, IconX, SECTION_ICON } from "./icons";

export function IconBtn({ label, className = "", children, ...props }: { label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" title={label} aria-label={label} className={`iconbtn ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Logo() {
  return (
    <span className="brand">
      <svg viewBox="0 0 36 32" fill="currentColor" aria-hidden>
        <path d="M1 4h34l-4.8 7H1zM1 13.5h23L19 20.5H1zM1 23h12L8 30H1z" />
      </svg>
      TOEFL<span>iBT</span>
    </span>
  );
}

/** Native modal dialog: Escape and a click outside close it, the page behind does not scroll, the focus returns where it was. */
export function Modal({ title, close, className = "", children }: { title: string; close: () => void; className?: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!d.open) d.showModal();
    (d.querySelector<HTMLElement>("[data-autofocus]") ?? d.querySelector<HTMLElement>("input"))?.focus();
    return () => {
      document.body.style.overflow = overflow;
      d.close();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className={`dialog ${className}`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="modal">
        <div className="between">
          <h2>{title}</h2>
          <IconBtn label="Close" onClick={close}>
            <IconX />
          </IconBtn>
        </div>
        {children}
      </div>
    </dialog>
  );
}

const ToastCtx = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef(0);
  const toast = useCallback((m: string) => {
    setMessage(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 3200);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      {/* popover: shown above an open dialog as well */}
      <div aria-live="polite" role="status">
        {message && <ToastBubble key={message}>{message}</ToastBubble>}
      </div>
    </ToastCtx.Provider>
  );
}
function ToastBubble({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => ref.current?.showPopover?.(), []);
  return (
    <div ref={ref} popover="manual" className="toast">
      {children}
    </div>
  );
}

/** Segmented control with a sliding indicator. */
export function Tabs<T extends string>({ items, value, set, label, names }: { items: readonly T[]; value: T | null; set: (v: T) => void; label: string; names?: Partial<Record<T, string>> }) {
  const ref = useIndicator<HTMLDivElement>(value);
  return (
    <div className="pills" ref={ref} role="group" aria-label={label}>
      {items.map((x) => (
        <button key={x} type="button" aria-pressed={value === x} onClick={() => set(x)}>
          {names?.[x] ?? cap(x)}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ value, change, label }: { value: boolean; change: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-label={label} aria-checked={value} onClick={() => change(!value)} className="switch">
      <span />
    </button>
  );
}

export function Gauge({ fraction, size, children }: { fraction: number; size: number; children: ReactNode }) {
  const f = Math.max(0, Math.min(1, fraction));
  return (
    <div className="gauge" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" aria-hidden>
        <circle r="53" cx="60" cy="60" fill="none" stroke="var(--line)" strokeWidth="6" />
        <circle r="53" cx="60" cy="60" fill="none" stroke="currentColor" strokeWidth="6" pathLength={100} strokeDasharray="100" strokeDashoffset={100 - f * 100} strokeLinecap={f ? "round" : "butt"} />
      </svg>
      <div>{children}</div>
    </div>
  );
}

export function SearchBox({ value, set, label }: { value: string; set: (v: string) => void; label: string }) {
  return (
    <div className="searchbox">
      <IconSearch size={17} />
      <input aria-label={label} placeholder={label} value={value} onChange={(e) => set(e.target.value)} />
      {value && (
        <IconBtn label="Clear search" onClick={() => set("")}>
          <IconX />
        </IconBtn>
      )}
    </div>
  );
}

export function Empty({ children, reset }: { children: ReactNode; reset?: () => void }) {
  return (
    <div className="emptystate">
      <IconTextSearch size={24} />
      <h3>{children}</h3>
      {reset && (
        <button type="button" className="secondary" onClick={reset}>
          Clear filters
        </button>
      )}
    </div>
  );
}

export function More({ shown, set, total, step = 24 }: { shown: number; set: (n: number) => void; total: number; step?: number }) {
  if (shown >= total) return null;
  return (
    <button type="button" className="secondary more" onClick={() => set(shown + step)}>
      Load more <IconChevronDown />
    </button>
  );
}

const LINES = 38;
/** Line drawing of a skill (or of the review queue): one shape repeated along a turn. */
export const Sculpture = memo(function Sculpture({ type }: { type: string }) {
  return (
    <svg className={`sculpture ${type}`} viewBox="-78 -78 156 156" aria-hidden fill="none" stroke="currentColor">
      {Array.from({ length: LINES }, (_, i) => {
        const t = i / (LINES - 1);
        const a = t * 2 * Math.PI;
        if (type === "reading") return <rect key={i} x="-37" y="-46" width="74" height="92" rx="6" transform={`translate(${(t - 0.5) * 47} ${9 * Math.cos(a / 2)}) rotate(${t * 55 - 36})`} />;
        if (type === "listening") return <ellipse key={i} cx={(t - 0.5) * 96} cy={Math.sin(a) * 16} rx={15 + 7 * Math.sin(a)} ry={37 + 13 * Math.cos(a * 2)} transform="rotate(-20)" />;
        if (type === "writing") return <rect key={i} x="-46" y="-46" width="92" height="92" rx="17" transform={`rotate(${t * 115}) scale(${1 - 0.71 * t})`} />;
        if (type === "speaking") return <ellipse key={i} cx="39" cy="0" rx="24" ry="38" transform={`rotate(${t * 360})`} />;
        return <ellipse key={i} rx={60 - t * 42} ry={60 - t * 42} cy={Math.sin(a) * 12} cx={14 * Math.cos(a)} transform={`rotate(${t * 160})`} />;
      })}
    </svg>
  );
});

/** The four skill cards: links on Today, a filter on Practice. */
export function SectionTiles({ counts, selected, choose, href }: { counts: Record<string, number> | null; selected?: string | null; choose?: (s: string) => void; href?: (s: string) => string }) {
  return (
    <div className="four tiles">
      {SECTION_ORDER.map((s) => {
        const Icon = SECTION_ICON[s]!;
        const inner = (
          <>
            <Sculpture type={s} />
            <Icon size={21} />
            <strong>{SECTION_LABEL[s]}</strong>
            <small>{counts ? count(counts[s] ?? 0, "exercise") : "…"}</small>
          </>
        );
        return href ? (
          <Link key={s} to={href(s)} className="skill">
            {inner}
          </Link>
        ) : (
          <button key={s} type="button" className="skill" onClick={() => choose?.(s)} aria-pressed={selected === s}>
            {inner}
          </button>
        );
      })}
    </div>
  );
}

/** Dark panel with a title, a call to action and a drawing on the right. */
export function Spotlight({ kicker, title, children, art }: { kicker: ReactNode; title: ReactNode; children?: ReactNode; art?: ReactNode }) {
  return (
    <section className="ink spotlight">
      <div>
        <div className="kicker line">{kicker}</div>
        <h2>{title}</h2>
        {children}
      </div>
      {art}
    </section>
  );
}

export function SectionHead({ title, tag, children }: { title: ReactNode; tag?: ReactNode; children?: ReactNode }) {
  return (
    <div className="sectionhead between">
      <div className="line">
        <h2>{title}</h2>
        {tag != null && <span className="tag">{tag}</span>}
      </div>
      {children}
    </div>
  );
}

export const MoreLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="textlink">
    {children} <IconArrowUpRight size={16} />
  </Link>
);
