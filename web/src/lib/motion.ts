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
