import { useEffect, useRef, useState } from "react";
import { Astrid, type Shape } from "../studio/Astrid";
import type { Corners, Form } from "../studio/forms";
import "../studio/mark.css";

/**
 * Astrid's logo, as one `astrid/mark@1` object (docs › AstroNauts) drawn by the studio's own renderer:
 * the classic form, curved corners, dual, so the plate carries its eye window in the ground's colour.
 */
export const SITE_MARK = {
  form: "classic" as Form,
  shape: "dual" as Shape,
  corners: "curved" as Corners,
  eyeCorners: "sharp" as Corners,
  top: ["#4459F9", "#1A32EC", "#4459F9"],
  bottom: ["#4459F9", "#1A32EC", "#4459F9"],
  eyes: "#00F7D5",
  middle: ["#121212"],
};

/**
 * The corporate mark: the logo everywhere the site shows its own name. `tracking` lets the eyes follow
 * the pointer, bounded so they stay inside the window; `animated` blinks. Both stop under Reduce Motion.
 */
export function SiteMark({ tracking = false, animated = false, size = 48 }: { tracking?: boolean; animated?: boolean; size?: number }) {
  const [look, setLook] = useState({ x: 0, y: 0 });
  // the eyes wander on their own while nobody is pointing at them, and follow once someone is
  const [wandered, setWandered] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const aim = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (!tracking) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const reset = () => {
      aim.current = { x: 0, y: 0 };
      setLook({ x: 0, y: 0 });
      setWandered(false);
    };
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || reduced.matches || !svg.current) return;
      const bounds = svg.current.getBoundingClientRect();
      const dx = event.clientX - (bounds.left + bounds.width / 2);
      const dy = event.clientY - (bounds.top + bounds.height / 2);
      // the mark's own box is 512 wide with the eyes at 61 x 101, so a small bounded nudge reads as a glance
      const next = { x: Math.tanh(dx / 180) * 26, y: Math.tanh(dy / 180) * 22 };
      if (Math.abs(next.x - aim.current.x) < 0.5 && Math.abs(next.y - aim.current.y) < 0.5) return;
      aim.current = next;
      setLook(next);
      setWandered(true);
    };
    window.addEventListener("pointermove", follow, { passive: true });
    document.addEventListener("pointerleave", reset);
    window.addEventListener("blur", reset);
    reduced.addEventListener("change", reset);
    return () => {
      window.removeEventListener("pointermove", follow);
      document.removeEventListener("pointerleave", reset);
      window.removeEventListener("blur", reset);
      reduced.removeEventListener("change", reset);
      reset();
    };
  }, [tracking]);
  return <Astrid {...SITE_MARK} mood="idle" size={size} look={look} blink={animated} svgRef={svg} className="astrid-logo site-mark" eyesClass={animated && !wandered ? "glance" : undefined} />;
}
