import { useEffect, useRef, type RefObject } from "react";

/** The send control leaving the pill (Khai's reference: one body of glass pulled
 * apart — the pill, a short fat neck, and a full-height lobe, never a small orb
 * emerging on its own).
 *
 * The silhouette is one explicit closed path — the pill's end, a concave bridge
 * into a waist, then a circle of the pill's height — because a goo filter cannot
 * make a neck that fat without also blobbing the pill's corners. A single spring
 * runs it: the lobe's centre travels out, the neck holds while the material
 * stretches, then pinches to nothing and the lobe settles with a short damped
 * overshoot. The real button rides the same value, so the glass and the control
 * can never disagree. Interruptible at any point, including mid-pinch.
 */
const HEIGHT = 52;
const RADIUS = HEIGHT / 2;
/** How far the lobe's centre is drawn inside its resting place at rest, in px:
 * deep enough that its glass sits under the pill's cap. */
const PULL = 62;
/** Waist thickness at its widest, as a fraction of the lobe's height: a short fat
 * neck, not a stem. */
const WAIST = 0.85;


type Blob = {
  zone: RefObject<HTMLDivElement | null>;
  pill: RefObject<HTMLDivElement | null>;
  button: RefObject<HTMLButtonElement | null>;
  ready: boolean;
};

export function SendBlob({ zone, pill, button, ready }: Blob) {
  const svg = useRef<SVGSVGElement>(null);
  const body = useRef<SVGPathElement>(null);
  const glintTop = useRef<SVGCircleElement>(null);
  const glintBottom = useRef<SVGCircleElement>(null);
  const lobeFill = useRef<SVGRadialGradientElement>(null);
  const axis = useRef<SVGGElement>(null);
  const rim = useRef<SVGPathElement>(null);
  const rimFade = useRef<SVGLinearGradientElement>(null);

  // The spring lives across renders: it is one continuous body being pulled and
  // let go, so a re-render must never restart it from the target.
  const spring = useRef({ v: 0, vel: 0 });

  useEffect(() => {
    const value = spring.current;
    const target = ready ? 1 : 0;
    let raf = 0;
    let last = performance.now();

    const paint = () => {
      // Reduce Motion: the control simply appears where it belongs, no membrane.
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const zoneEl = zone.current;
      const pillEl = pill.current;
      const host = svg.current;
      if (!zoneEl || !pillEl || !host) return;
      const pillRect = pillEl.getBoundingClientRect();
      const p = pillRect.width;
      // The body is drawn on the pill's own axis, whatever height the zone has.
      const mid = pillRect.top + pillRect.height / 2 - zoneEl.getBoundingClientRect().top;
      axis.current?.setAttribute("transform", `translate(0 ${mid.toFixed(2)})`);
      const v = Math.min(1.15, Math.max(-0.05, value.v));
      // The control's own layout centre, measured from the element: the transform
      // we last wrote is the only part of its rect that is not layout. The lobe
      // rides that centre, so it is concentric with the button at rest and there
      // is nothing to drift back at the end.
      const rect = button.current?.getBoundingClientRect();
      const written = Number.parseFloat(button.current?.style.transform.slice(11) ?? "") || 0;
      const layoutC = rect ? rect.x + rect.width / 2 - written - zoneEl.getBoundingClientRect().x : p + 36;
      const cx = layoutC - PULL * (1 - v);
      const gap = cx - RADIUS - p;
      // The neck lives in the open gap and lets go over every pixel of it but the
      // first, so it is gone exactly when the lobe reaches its resting distance.
      const endGap = Math.max(3, layoutC - RADIUS - p);
      const pinch = Math.min(1, Math.max(0, (gap - 1) / (endGap - 1)));
      // The neck leaves the pill at nearly its full height and only lets go in the
      // last moments of the gap: the material stretches, it does not taper early.
      const w = Math.max(1, RADIUS * WAIST * (1 - Math.pow(pinch, 5)));
      // One body, one outline. The bridge leaves the pill exactly where its
      // rounded end is already at full height (the cap's centre), so the two
      // silhouettes are tangent there and no corner shows; it dips to the waist,
      // then flares up into the lobe and follows its circle round, so the rim
      // runs unbroken along the whole body.
      const pillHalf = 22;
      const x0 = p - pillHalf;
      // The waist is placed in the open gap, never under the lobe, so the part of
      // the neck that can actually be seen is the neck itself.
      const xw = p + Math.max(1.5, gap * 0.45);
      const sin = Math.min(0.86, Math.max(0.08, (w + 5) / RADIUS));
      const cos = Math.sqrt(1 - sin * sin);
      const bx = cx - RADIUS * cos;
      const by = RADIUS * sin;
      const run = Math.max(1, bx - xw);
      const d = [
        `M${x0},${-pillHalf}`,
        `C${x0 + run * 0.4},${-pillHalf} ${xw - run * 0.2},${-w} ${xw},${-w}`,
        `C${xw + run * 0.4},${-w} ${bx - run * 0.42 * cos},${-by + run * 0.42 * sin} ${bx},${-by}`,
        `A${RADIUS},${RADIUS} 0 1 1 ${bx},${by}`,
        `C${bx - run * 0.42 * cos},${by + run * 0.42 * sin} ${xw + run * 0.4},${w} ${xw},${w}`,
        `C${xw - run * 0.2},${w} ${x0 + run * 0.4},${pillHalf} ${x0},${pillHalf}`,
        "Z",
      ].join(" ");
      body.current?.setAttribute("d", d);
      rim.current?.setAttribute("d", d);
      // The rim only lights the part of the body outside the pill, so no doubled
      // edge shows along the glass it grew out of.
      rimFade.current?.setAttribute("x1", String(p - 26));
      rimFade.current?.setAttribute("x2", String(p - 2));
      // The lobe is the control's own glass: its last few pixels take the send
      // button's blue, so a lit ring shows around the button when it pulls away,
      // and the neck's dark glass blends into it.
      lobeFill.current?.setAttribute("cx", String(cx));
      lobeFill.current?.setAttribute("cy", "0");
      lobeFill.current?.setAttribute("r", String(RADIUS * 1.02));
      glintTop.current?.setAttribute("cx", String(xw + 4));
      glintTop.current?.setAttribute("cy", String(-w));
      glintBottom.current?.setAttribute("cx", String(xw + 4));
      glintBottom.current?.setAttribute("cy", String(w));
      // One value, two objects: the control sits exactly where the glass is.
      if (button.current) {
        const offset = cx - layoutC;
        button.current.style.transform = still ? "none" : `translateX(${offset.toFixed(2)}px)`;
        // The control is part of the capsule at rest: it waits inside the pill's
        // right end and the first keystroke pulls it out. Nothing pops in.
        button.current.style.opacity = "1";
      }
      // Merged inside the pill, or a settled separate capsule: no body to draw.
      host.style.opacity = still || v < 0.02 || pinch >= 1 ? "0" : "1";
    };

    const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
      last = now;
      const k = still() ? 600 : 220; // stiffness: a soft, glassy pull rather than a snap
      const c = still() ? 60 : 20; // damping: a small, damped overshoot, never a wobble
      const a = -k * (value.v - target) - c * value.vel;
      value.vel += a * dt;
      value.v += value.vel * dt;
      paint();
      if (Math.abs(value.v - target) < 0.002 && Math.abs(value.vel) < 0.02) {
        value.v = target;
        paint();
        return;
      }
      raf = requestAnimationFrame(step);
    };
    paint();
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ready, zone, pill, button]);

  return (
    <svg className="pr-blob" ref={svg} aria-hidden="true" preserveAspectRatio="none">
      <defs>
        <radialGradient id="pr-blob-fill" ref={lobeFill} gradientUnits="userSpaceOnUse" cx="0" cy="0" r={RADIUS}>
          <stop offset="0" stopColor="#4a5cf8" />
          <stop offset="0.82" stopColor="#4656f4" />
          <stop offset="0.9" stopColor="#98a3bb" />
          <stop offset="1" stopColor="#aab4c8" />
        </radialGradient>
        <linearGradient id="pr-blob-rim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="rgba(255,255,255,0.62)" />
          <stop offset="0.5" stopColor="rgba(255,255,255,0.2)" />
          <stop offset="1" stopColor="rgba(255,255,255,0.4)" />
        </linearGradient>
        <linearGradient id="pr-blob-rim-fade" ref={rimFade} gradientUnits="userSpaceOnUse" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <mask id="pr-blob-rim-mask" maskUnits="userSpaceOnUse" x="-200" y="-120" width="1200" height="240">
          <rect x="-200" y="-120" width="1200" height="240" fill="url(#pr-blob-rim-fade)" />
        </mask>
        <radialGradient id="pr-blob-glint">
          <stop offset="0" stopColor="rgba(255,255,255,0.4)" />
          <stop offset="1" stopColor="rgba(255,255,255,0)" />
        </radialGradient>
      </defs>
      <g ref={axis}>
        <path ref={body} fill="url(#pr-blob-fill)" opacity="0.78" mask="url(#pr-blob-rim-mask)" />
        <path
          ref={rim}
          fill="none"
          stroke="url(#pr-blob-rim)"
          strokeWidth="1"
          mask="url(#pr-blob-rim-mask)"
        />
        <circle ref={glintTop} r={6} fill="url(#pr-blob-glint)" opacity="0.45" />
        <circle ref={glintBottom} r={6} fill="url(#pr-blob-glint)" opacity="0.45" />
      </g>
    </svg>
  );
}
