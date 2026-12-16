import { useEffect, useRef, useState, type RefObject } from "react";
import { Astrid } from "../studio/Astrid";
import { faceAt, type Mood } from "../studio/faces";
import "./mood-mark.css";

/** The mark's brand colours, as the studio ships them. */
const ARCH = ["#4459F9", "#1A32EC", "#4459F9"];
const EYES = "#00F7D5";

type Listener = (t: number) => void;
const listeners = new Set<Listener>();
let frame = 0;
let base = 0;

function loop(now: number) {
  const t = (now - base) / 1000;
  listeners.forEach((fn) => fn(t));
  frame = requestAnimationFrame(loop);
}

/** One clock for every mark on the page: a single rAF commit drives them all, and it stops with the last one. */
function subscribeMood(fn: Listener) {
  if (!listeners.size) {
    base = performance.now();
    frame = requestAnimationFrame(loop);
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) cancelAnimationFrame(frame);
  };
}

function reduceQuery() {
  return matchMedia("(prefers-reduced-motion: reduce)");
}

/** Seconds of shared mark time while the mark is live; 0 holds the resting face. */
function useMoodTime(on: boolean) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!on) {
      setT(0);
      return;
    }
    return subscribeMood(setT);
  }, [on]);
  return t;
}

/** Marks animate only while they are near the viewport, so a long page never pays for the ones below it. */
function useNearViewport(ref: RefObject<HTMLElement | null>) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { rootMargin: "140px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return seen;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => reduceQuery().matches);
  useEffect(() => {
    const query = reduceQuery();
    const change = () => setReduced(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return reduced;
}

/** Astrid's face in a mood: the mark itself says what it is doing, in place of a state orb. */
export function AstridMood({
  mood,
  size = 32,
  title,
  animate = true,
}: {
  mood: Mood;
  size?: number;
  title?: string;
  animate?: boolean;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const near = useNearViewport(box);
  const reduced = useReducedMotion();
  const live = animate && near && !reduced;
  const t = useMoodTime(live);
  return (
    <span className="mood-mark" ref={box} style={{ width: size, height: size }}>
      <Astrid
        top={ARCH}
        bottom={ARCH}
        eyes={EYES}
        shape="arches"
        mood={mood}
        face={live ? faceAt(mood, t) : undefined}
        size={size}
        title={title}
      />
    </span>
  );
}
