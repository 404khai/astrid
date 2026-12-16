/** The presence's face: Astrid as an AstroNaut — the mark from `astronaut.mark.json`
 * drawn by the studio's own renderer, so she moves in the docs' visual language.
 * At rest she is the idle mood: blinking, drifting her gaze, and following the
 * system pointer wherever it goes (the ask surface replays it). While Astrid
 * works, the mood is the agent state (see `moods` in main.tsx), and the mark
 * system animates it. Without a readable mark file she falls back to the
 * original logo, so the surface never goes blank. */
import { useEffect, useRef, useState } from "react";
import { AstridLogo, type EyeExpression } from "../components/AstridLogo";
import { Astrid } from "../studio/Astrid";
import type { Mood } from "../studio/faces";
import { ASTRONAUT } from "./mark";
import "../studio/mark.css";

/** The plain logo only needs to look busy, not right: moods it cannot show
 * become the nearest eye expression. */
const FALLBACK_EYES: Partial<Record<Mood, EyeExpression>> = {
  thinking: "solving",
  confused: "solving",
  puzzling: "solving",
  calculating: "solving",
  searching: "searching",
  scanning: "searching",
  orbiting: "working",
  catching: "working",
  loading: "working",
  error: "working",
  glitch: "working",
  syncing: "connecting",
  ringing: "listening",
  hearing: "listening",
  voice: "listening",
  nervous: "listening",
  posting: "composing",
};

/** Reduce Motion, followed live: the mark system only reads it at mount, so a
 * change while a mood is playing has to reach the renderer as a new `animate`. */
function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return reduced;
}

/** Eyes follow the pointer: travel in the mark's 512 box, easing off at the edges. */
const GAZE = { x: 16, y: 12 };

function useGaze(tracking: boolean) {
  const host = useRef<HTMLSpanElement>(null);
  const [look, setLook] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!tracking) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const rest = () => setLook((l) => (l.x === 0 && l.y === 0 ? l : { x: 0, y: 0 }));
    const follow = (event: PointerEvent) => {
      const el = host.current;
      if (!el || event.pointerType !== "mouse" || reduced.matches) return;
      const box = el.getBoundingClientRect();
      const next = {
        x: Math.round(Math.tanh((event.clientX - box.left - box.width / 2) / 180) * GAZE.x * 10) / 10,
        y: Math.round(Math.tanh((event.clientY - box.top - box.height / 2) / 180) * GAZE.y * 10) / 10,
      };
      setLook((l) => (l.x === next.x && l.y === next.y ? l : next));
    };
    addEventListener("pointermove", follow, { passive: true });
    document.addEventListener("pointerleave", rest);
    addEventListener("blur", rest);
    return () => {
      removeEventListener("pointermove", follow);
      document.removeEventListener("pointerleave", rest);
      removeEventListener("blur", rest);
    };
  }, [tracking]);
  return [host, look] as const;
}

export function AstroNaut({
  mood = "idle",
  size = 28,
  tracking = false,
}: {
  /** One of the mark system's moods; the animated ones play their own motion. */
  mood?: Mood;
  /** Width in points; the mark keeps its own aspect. */
  size?: number;
  /** Follow the pointer with her eyes (at rest only). */
  tracking?: boolean;
}) {
  const atRest = mood === "idle";
  const reduced = useReducedMotion();
  const [host, look] = useGaze(tracking && atRest);
  if (!ASTRONAUT) return <AstridLogo animated={!atRest} tracking={tracking} expression={atRest ? undefined : FALLBACK_EYES[mood] ?? "idle"} />;
  return (
    <span className="astronaut" ref={host} aria-hidden="true">
      <Astrid
        top={ASTRONAUT.top}
        bottom={ASTRONAUT.bottom}
        eyes={ASTRONAUT.eyes}
        shape={ASTRONAUT.shape}
        form={ASTRONAUT.form}
        corners={ASTRONAUT.corners}
        fluffy={ASTRONAUT.fluffy}
        middle={ASTRONAUT.middle}
        mood={mood}
        blink={atRest}
        look={atRest ? look : undefined}
        animate={!reduced}
        size={size}
      />
    </span>
  );
}
