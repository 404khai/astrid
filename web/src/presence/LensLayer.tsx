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
  const [shape, setShape] = useState({ width: 0, height: 0, settled: false });
  useEffect(() => {
    const el = pill.current;
    if (!on || !el) return;
    let settle: number | undefined;
    const commit = () => {
      const box = el.getBoundingClientRect();
      setShape((prev) =>
        Math.abs(prev.width - box.width) < 0.5 && Math.abs(prev.height - box.height) < 0.5 && prev.settled
          ? prev
          : { width: Math.round(box.width), height: Math.round(box.height), settled: true },
      );
    };
    // Off for the whole reshape: the lens fades back in once the rect stops
    // moving, so no frame ever bends content against a map for a shape that has
    // already changed (Khai: "the whole presence distorts … before it fixes").
    setShape((prev) => ({ width: prev.width, height: prev.height, settled: false }));
    const observer = new ResizeObserver(() => {
      clearTimeout(settle);
      setShape((prev) => (prev.settled ? { width: prev.width, height: prev.height, settled: false } : prev));
      settle = window.setTimeout(commit, 140);
    });
    observer.observe(el);
    settle = window.setTimeout(commit, 140);
    return () => {
      observer.disconnect();
      clearTimeout(settle);
    };
  }, [on, pill]);
  return shape;
}

/** The filter itself, plus the two light layers it bends.
 *
 * Its region is given in *user units* and pinned to the capsule's own rect: an
 * `objectBoundingBox` region with percentage primitives resolves against the
 * element's user space in WebKit, which stretched the map across the whole panel
 * and smeared everything outside the pill. Explicit pixels cannot do that. */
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
          width={spec.width}
          height={spec.height}
          filterUnits="userSpaceOnUse"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={map}
            x="0"
            y="0"
            width={spec.width}
            height={spec.height}
            preserveAspectRatio="none"
            result="map"
          />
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
          width={spec.width}
          height={spec.height}
          filterUnits="userSpaceOnUse"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={map}
            x="0"
            y="0"
            width={spec.width}
            height={spec.height}
            preserveAspectRatio="none"
            result="map"
          />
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

/** The goo: one blur and one alpha contrast, so shapes that nearly touch fuse
 * into a single body with a meniscus instead of staying two objects. Used for
 * the material that stretches between the pill and the send control. */
export function GooFilter() {
  return (
    <svg className="pr-lens-defs" aria-hidden="true" width="0" height="0" focusable="false">
      <defs>
        <filter id="pr-goo" x="-14%" y="-60%" width="128%" height="220%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="blur" />
          <feColorMatrix
            in="blur"
            type="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
            result="goo"
          />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </defs>
    </svg>
  );
}
