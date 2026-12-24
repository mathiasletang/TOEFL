import type { ReactNode } from "react";
import { formatClock } from "../lib/timer";
import { IconAlert, IconCheck, IconClock, IconInfo } from "./icons";

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-8 text-sm text-dim" role="status">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ring border-t-text" />
      {label}
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-tile border border-ring bg-pill px-4 py-3 text-sm font-semibold text-text" role="alert">
      <IconAlert />
      <span className="min-w-0 flex-1">{msg}</span>
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "ok"; children: ReactNode }) {
  // Black and white: a warning is told apart by its icon, its weight and a stronger border; "ok" is green with a check.
  const cls = tone === "info" ? "border-line bg-pill text-muted" : "border-ring bg-pill text-text font-semibold";
  const Icon = tone === "warn" ? IconAlert : tone === "ok" ? IconCheck : IconInfo;
  return (
    <div className={`flex gap-2.5 rounded-tile border px-4 py-3 text-[13px] leading-relaxed ${cls}`}>
      <Icon size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function TimerBadge({ remaining, total, label }: { remaining: number | null; total?: number | null; label?: string }) {
  const low = remaining != null && remaining <= 30000;
  const frac = remaining != null && total ? Math.max(0, Math.min(1, remaining / total)) : null;
  return (
    <div className="flex items-center gap-3" aria-live="off">
      {label && <span className="label">{label}</span>}
      <div className={`line stopwatch ${low ? "low" : ""}`} role="timer">
        {low ? <IconAlert size={16} title="Less than 30 seconds left" /> : <IconClock size={16} />}
        {formatClock(remaining)}
      </div>
      {frac != null && (
        <div className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-line sm:block">
          <div className="h-full rounded-full bg-accent" style={{ width: `${frac * 100}%` }} />
        </div>
      )}
    </div>
  );
}

export function ConfidenceTag({ c }: { c: string }) {
  const map: Record<string, string> = { insufficient: "text-dim", low: "text-text", medium: "text-muted" };
  return <span className={`text-[11px] font-semibold ${map[c] ?? ""}`}>{c === "insufficient" ? "not enough data" : `${c} confidence`}</span>;
}

/** The value is always printed next to the bar. */
export function Bar({ value, max = 1 }: { value: number | null; max?: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-line">
      {value != null && <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(0, Math.min(1, value / max)) * 100}%` }} />}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

export function PageTitle({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="heading inner">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {right}
    </div>
  );
}
