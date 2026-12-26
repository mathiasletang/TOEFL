import { useEffect, useRef, useState } from "react";
import { createKnot } from "../lib/mesh";
import { IconPause, IconPlay } from "./icons";
import { IconBtn } from "./studio";

const FRAME_MS = 32;

/**
 * Silver sculpture of the Today cover. It turns by itself, leans towards a mouse pointer and can be
 * dragged; it stops at once with the pause button and sleeps when off screen or in a hidden tab.
 */
export function Art({ still }: { still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const frozen = paused || still;
  const running = useRef(!frozen);
  const wake = useRef<(() => void) | null>(null);
  useEffect(() => {
    running.current = !frozen;
    wake.current?.();
  }, [frozen]);

  useEffect(() => {
    const cv = canvas.current!;
    const scene = cv.closest<HTMLElement>(".cover") ?? cv;
    const draw = createKnot(cv);
    let frame = 0;
    let previous = 0;
    let time = 0;
    let visible = true;
    let dirty = true;
    // Lean towards the pointer: current value and target. Drag: accumulated turn.
    let px = 0, py = 0, tx = 0, ty = 0, spin = 0, lift = 0;
    let grab: { spin: number; lift: number; x: number; y: number } | null = null;

    const update = (now: number) => {
      frame = 0;
      if ((!running.current && !dirty) || !visible || document.hidden || !cv.clientWidth) return;
      const auto = running.current && !grab;
      if (dirty || now - previous > FRAME_MS) {
        if (auto) {
          time += Math.min(65, now - previous) * 0.00031;
          px += (tx - px) * 0.13;
          py += (ty - py) * 0.13;
        }
        previous = now;
        draw(0.35 + 0.35 * Math.sin(time) + spin + px * 0.38, -0.22 + 0.29 * Math.sin(time * 0.71) + lift + py * 0.29, 0.44 + 0.16 * Math.sin(0.7 * time));
        dirty = false;
      }
      if (auto) request();
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const redraw = () => {
      dirty = true;
      request();
    };
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const move = (e: PointerEvent) => {
      if (grab) {
        spin = grab.spin + (e.clientX - grab.x) * 0.011;
        lift = grab.lift + (e.clientY - grab.y) * 0.011;
        redraw();
      } else if (running.current && e.pointerType === "mouse") {
        const r = cv.getBoundingClientRect();
        tx = clamp((2 * (e.clientX - r.left)) / r.width - 1);
        ty = clamp((2 * (e.clientY - r.top)) / r.height - 1);
        request();
      }
    };
    const leave = () => {
      tx = ty = 0;
      request();
    };
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return;
      grab = { spin, lift, x: e.clientX, y: e.clientY };
      cv.setPointerCapture(e.pointerId);
    };
    const release = () => {
      grab = null;
      request();
    };
    const size = new ResizeObserver(redraw);
    const sight = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      request();
    });
    size.observe(cv);
    sight.observe(cv);
    wake.current = request;
    scene.addEventListener("pointermove", move);
    scene.addEventListener("pointerleave", leave);
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("lostpointercapture", release);
    document.addEventListener("visibilitychange", request);
    request();
    return () => {
      cancelAnimationFrame(frame);
      wake.current = null;
      size.disconnect();
      sight.disconnect();
      scene.removeEventListener("pointermove", move);
      scene.removeEventListener("pointerleave", leave);
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("lostpointercapture", release);
      document.removeEventListener("visibilitychange", request);
    };
  }, []);

  return (
    <div className="art">
      <div className="orbits" aria-hidden>
        <div />
        <div />
        <div />
      </div>
      <canvas ref={canvas} title="Drag to rotate" aria-hidden />
      {!still && (
        <IconBtn label={paused ? "Animate sculpture" : "Pause animation"} className="freeze" onClick={() => setPaused(!paused)}>
          {paused ? <IconPlay fill="currentColor" /> : <IconPause fill="currentColor" />}
        </IconBtn>
      )}
    </div>
  );
}
