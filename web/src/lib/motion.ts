import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** "Reduce motion", remembered per profile in localStorage. The system preference is honoured in CSS on top of it. */
const key = (user: string) => `toefl.still.${user}`;
const EVENT = "toefl-still";

export function readStill(user: string | null): boolean {
  try {
    return !!user && localStorage.getItem(key(user)) === "1";
  } catch {
    return false;
  }
}

/** The .still class on <html> switches every transition and animation off (web/src/studio.css). */
export function applyStill(on: boolean) {
  document.documentElement.classList.toggle("still", on);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: on }));
}

export function useStill(user: string): [boolean, (on: boolean) => void] {
  const [still, setStill] = useState(() => readStill(user));
  useEffect(() => {
    setStill(readStill(user));
    const on = (e: Event) => setStill((e as CustomEvent<boolean>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [user]);
  return [
    still,
    (on) => {
      try {
        localStorage.setItem(key(user), on ? "1" : "0");
      } catch {
        /* storage unavailable: the choice lasts until the page is reloaded */
      }
      applyStill(on);
    },
  ];
}

/** Growth of a control for a pointer at (px, py): 1 when it is far, up to about 1.16 for a small one under the pointer. */
export function magnify(box: { left: number; top: number; right: number; bottom: number }, w: number, h: number, px: number, py: number): number {
  const reach = 78;
  const dx = Math.abs(px - (box.left + box.right) / 2);
  const dy = Math.abs(py - (box.top + box.bottom) / 2);
  const dist = Math.hypot(Math.max(0, dx - w * 0.45), Math.max(0, dy - h * 0.4));
  if (!w || dist > reach) return 1;
  const growth = Math.min(0.158, (w > 300 ? 5 : w > 200 ? 7 : 11) / w) * (h > 90 ? 0.67 : 1);
  return 1 + growth * (1 - dist / reach) ** 2;
}

/** Controls that grow near the pointer: buttons, and the links drawn as buttons. Inline links stay still. */
const MAGNETS = "button:not(:disabled), a:is(.btn, .start, .primary, .secondary, .textlink, .iconbtn, .skill, .row, .task, .navlink)";

/** Sets --zoom on the controls close to a mouse pointer. Off for touch, reduced motion and the .still setting. */
export function useMagnify() {
  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    let frame = 0;
    let px = 0;
    let py = 0;
    let hot = new Set<HTMLElement>();
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      for (const el of hot) el.style.removeProperty("--zoom");
      hot.clear();
    };
    const tick = () => {
      frame = 0;
      const next = new Map<HTMLElement, string>();
      const root = document.querySelector("dialog[open]") ?? document;
      for (const el of root.querySelectorAll<HTMLElement>(MAGNETS)) {
        const r = el.getBoundingClientRect();
        if (!r.width || r.top > py + 90 || r.bottom < py - 90 || r.left > px + 90 || r.right < px - 90) continue;
        const z = magnify(r, el.offsetWidth, el.offsetHeight, px, py);
        if (z > 1) next.set(el, z.toFixed(4));
      }
      for (const el of hot) if (!next.has(el)) el.style.removeProperty("--zoom");
      for (const [el, z] of next) el.style.setProperty("--zoom", z);
      hot = new Set(next.keys());
    };
    const move = (e: PointerEvent) => {
      if (!mq.matches || e.pointerType !== "mouse" || document.documentElement.classList.contains("still")) return;
      px = e.clientX;
      py = e.clientY;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", reset, true);
    window.addEventListener("blur", reset);
    window.addEventListener(EVENT, reset);
    document.addEventListener("pointerleave", reset);
    mq.addEventListener("change", reset);
    return () => {
      reset();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", reset, true);
      window.removeEventListener("blur", reset);
      window.removeEventListener(EVENT, reset);
      document.removeEventListener("pointerleave", reset);
      mq.removeEventListener("change", reset);
    };
  }, []);
}

/** Slides the ::before of a container (class "tracking") under its pressed or current child. */
export function useIndicator<T extends HTMLElement>(value: unknown) {
  const container = useRef<T>(null);
  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const place = () => {
      const chosen = root.querySelector<HTMLElement>("[aria-pressed=true], [aria-checked=true], [aria-current=page]");
      if (!chosen?.offsetWidth) return root.classList.remove("tracking");
      root.style.setProperty("--pin-left", `${chosen.offsetLeft}px`);
      root.style.setProperty("--pin-top", `${chosen.offsetTop}px`);
      root.style.setProperty("--pin-width", `${chosen.offsetWidth}px`);
      root.style.setProperty("--pin-height", `${chosen.offsetHeight}px`);
      root.classList.add("tracking");
    };
    const ro = new ResizeObserver(place);
    ro.observe(root);
    for (const el of root.children) ro.observe(el);
    place();
    return () => ro.disconnect();
  }, [value]);
  return container;
}
