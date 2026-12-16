import { useEffect, useMemo, useState, type RefObject } from "react";
import { generateLensMap, lensSpec } from "./lens";

/** The capsule, bent by its own lens (ADR 0033 amendment, fifth pass).
 *
 * One `feDisplacementMap` over the pill's light — the catch-light, the rim and a
 * faint chromatic fringe — so its edges refract instead of being painted lines.
 * The map is rebuilt only when the shape settles: opening, closing, or 140 ms
 * after the last keystroke that resized the field, never on a typing frame.
 * The desktop behind the panel is still the host's `NSGlassEffectView`; a page
 * cannot sample it, so the page bends the light it owns.
 */
export function useLensShape(pill: RefObject<HTMLElement | null>, on: boolean) {
  const [shape, setShape] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = pill.current;
    if (!on || !el) return;
    let settle: number | undefined;
    const commit = () => {
      const box = el.getBoundingClientRect();
      setShape((prev) =>
        Math.abs(prev.width - box.width) < 0.5 && Math.abs(prev.height - box.height) < 0.5
          ? prev
          : { width: Math.round(box.width), height: Math.round(box.height) },
      );
    };
    commit();
    const observer = new ResizeObserver(() => {
      clearTimeout(settle);
      // Reshaping is the expensive half of the technique; moving is cheap. So
      // the map waits for the width to stop moving, then lands in one frame.
      settle = window.setTimeout(commit, 140);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearTimeout(settle);
    };
  }, [on, pill]);
  return shape;
}

/** The filter itself, plus the two light layers it bends. */
export function LensFilter({ width, height }: { width: number; height: number }) {
  const map = useMemo(() => {
    if (width < 8 || height < 8) return null;
    const spec = lensSpec(width, height);
    const url = generateLensMap(spec);
    // The shape is part of the URL so WebKit never serves a cached filter for a
    // map that has changed underneath it.
    return url ? `${url}#${width}x${height}` : null;
  }, [width, height]);
  if (!map) return null;
  const spec = lensSpec(width, height);
  return (
    <svg className="pr-lens-defs" aria-hidden="true" width="0" height="0" focusable="false">
      <defs>
        <filter
          id="pr-lens"
          x="0"
          y="0"
          width="100%"
          height="100%"
          filterUnits="objectBoundingBox"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feImage href={map} x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="map" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="map"
            scale={spec.splay}
            xChannelSelector="R"
            yChannelSelector="G"
            result="bent"
          />
        </filter>
        {/* The fringe: the same map pushed a fifth further, so the edge splits
            into its channels the way a thick rim does. */}
        <filter
          id="pr-lens-fringe"
          x="0"
          y="0"
          width="100%"
          height="100%"
          filterUnits="objectBoundingBox"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feImage href={map} x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="map" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="map"
            scale={spec.splay * 1.2}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}
