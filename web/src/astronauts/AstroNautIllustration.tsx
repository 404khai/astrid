// AstroNaut illustrations: one parametric renderer that draws any `astrid/mark@1` JSON as a
// glossy, inner-lit figure. Geometry comes straight from the studio mark system (forms.ts gives
// the silhouette, window and arches; faces.ts gives each mood's eyes), so every AstroNaut keeps
// its own shape, colours and expression and only the lighting changes.
//
// The glow comes from stacked, purely vector layers: a mark-coloured base, a radial core whose
// hue curves toward light, an inner shadow where the form turns away, a specular rim on the lit
// top-left edge, a bounce light on the bottom edge, a soft outer bloom and a contact shadow.
import { useId, type Ref } from "react";
import { geometry } from "../studio/forms";
import type { Form } from "../studio/forms";
import { FACES, eyePath, type Mood } from "../studio/faces";
import { mixHex, palette } from "./color";
import { readMark } from "./mark";

export interface AstroNautIllustrationProps {
  /** Any `astrid/mark@1` object (raw JSON or already read). */
  mark: unknown;
  size?: number | string;
  /** Overrides the mark's own mood. */
  mood?: Mood;
  /** Draw fluffy marks with their scalloped cloud silhouette (default false: the smooth outline). */
  scallop?: boolean;
  /** Paint the soft studio backdrop inside the SVG (for standalone exports). */
  backdrop?: boolean;
  title?: string;
  className?: string;
  svgRef?: Ref<SVGSVGElement>;
}

const BOX = 512;
const CENTER = { x: 256, y: 262 };
const LIGHT = { x: 246, y: 290 };
const OVERHANG: Partial<Record<Form, number>> = { lynx: 18, crest: 4 };

/** A darker shade of an eye colour, for the unlit ghost eyes. Very dark eyes lighten instead. */
function shade(hex: string): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255];
  const lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  const out = c.map((v) => Math.round(lum < 0.2 ? v + (255 - v) * 0.3 : v * 0.42));
  return "#" + out.map((v) => v.toString(16).padStart(2, "0")).join("");
}

/** Eye path bounding box, for seating the catch-light. */
function pathBounds(d: string): [number, number, number, number] {
  const nums = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    x0 = Math.min(x0, nums[i]); x1 = Math.max(x1, nums[i]);
    y0 = Math.min(y0, nums[i + 1]); y1 = Math.max(y1, nums[i + 1]);
  }
  return Number.isFinite(x0) ? [x0, y0, x1, y1] : [204, 204, 307, 306];
}

/** The mark's top and bottom ramp as stops across the body, top half then bottom half. */
function bodyStops(top: string[], bottom: string[]): { o: number; c: string }[] {
  const spread = (arr: string[], a: number, b: number) =>
    arr.map((c, i) => ({ o: a + ((b - a) * (arr.length === 1 ? 0.5 : i / (arr.length - 1))), c }));
  return top.join() === bottom.join() ? spread(top, 0, 1) : [...spread(top, 0, 0.52), ...spread(bottom, 0.52, 1)];
}

export function AstroNautIllustration({
  mark, size = 512, mood, scallop, backdrop, title, className, svgRef,
}: AstroNautIllustrationProps) {
  const u = "n" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const m = readMark(mark);
  if (!m) return null;
  const scalloped = m.fluffy && scallop === true;
  const g = geometry(m.form, m.corners, scalloped);
  const face = FACES[mood ?? m.mood];
  const p = palette(m.top, m.eyes, m.middle);

  const paths = m.shape === "arches" ? [g.top, g.bottom] : [g.full];
  const visor = mixHex(p.deep, p.middle, 0.5);
  const visorTop = mixHex(visor, p.base, 0.22);
  const visorLow = mixHex(visor, p.edge, 0.55);
  const lift = scalloped ? 9 : 0;
  const shadowY = 438 + lift + (OVERHANG[m.form] ?? 0);
  const stops = bodyStops(m.top, m.bottom);

  const eyes = (["L", "R"] as const).map((side) => {
    const e = face[side];
    const d = eyePath(side, e, 0);
    return { side, e, d, bounds: pathBounds(d), ghosts: (e.ghost ?? []).map((gh) => ({ d: eyePath(side, gh, 0), fill: shade(p.eye) })) };
  });

  return (
    <svg
      ref={svgRef}
      className={`astro-illustration${className ? ` ${className}` : ""}`}
      width={size}
      height={size}
      viewBox={`0 0 ${BOX} ${BOX}`}
      role={title ? "img" : undefined}
      aria-label={title ?? m.name}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        {backdrop && (
          <radialGradient id={`${u}studio`} cx="0.42" cy="0.34" r="0.88">
            <stop offset="0" stopColor="#f7f7f9" />
            <stop offset="0.55" stopColor="#ededf0" />
            <stop offset="1" stopColor="#e0e1e7" />
          </radialGradient>
        )}

        <linearGradient id={`${u}base`} gradientUnits="userSpaceOnUse" x1="150" y1="92" x2="372" y2="424">
          {stops.map((s, i) => <stop key={i} offset={s.o} stopColor={s.c} />)}
        </linearGradient>

        <radialGradient id={`${u}core`} gradientUnits="userSpaceOnUse" cx={CENTER.x} cy={CENTER.y} r="262" fx={LIGHT.x} fy={LIGHT.y}>
          <stop offset="0" stopColor={p.light} />
          <stop offset="0.11" stopColor={p.core} />
          <stop offset="0.26" stopColor={p.core} />
          <stop offset="0.42" stopColor={mixHex(p.core, p.base, 0.72)} />
          <stop offset="0.6" stopColor={p.base} />
          <stop offset="0.82" stopColor={p.deep} />
          <stop offset="1" stopColor={p.edge} />
        </radialGradient>

        <radialGradient id={`${u}edge`} gradientUnits="userSpaceOnUse" cx={CENTER.x} cy={CENTER.y} r="238">
          <stop offset="0.56" stopColor={p.edge} stopOpacity="0" />
          <stop offset="0.82" stopColor={p.edge} stopOpacity="0.08" />
          <stop offset="0.95" stopColor={p.edge} stopOpacity="0.26" />
          <stop offset="1" stopColor={p.edge} stopOpacity="0.55" />
        </radialGradient>

        <linearGradient id={`${u}light`} gradientUnits="userSpaceOnUse" x1="92" y1="96" x2="432" y2="436">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.2" />
          <stop offset="0.26" stopColor="#ffffff" stopOpacity="0.04" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.7" stopColor={p.edge} stopOpacity="0" />
          <stop offset="1" stopColor={p.edge} stopOpacity="0.5" />
        </linearGradient>

        <linearGradient id={`${u}rimFade`} gradientUnits="userSpaceOnUse" x1="92" y1="90" x2="336" y2="330">
          <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="0.42" stopColor="#ffffff" stopOpacity="0.34" />
          <stop offset="0.78" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <mask id={`${u}rimMask`} maskUnits="userSpaceOnUse" x="0" y="0" width={BOX} height={BOX}>
          <rect width={BOX} height={BOX} fill={`url(#${u}rimFade)`} />
        </mask>

        <linearGradient id={`${u}lowFade`} gradientUnits="userSpaceOnUse" x1="140" y1="250" x2="330" y2="452">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.58" stopColor="#ffffff" stopOpacity="0.08" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.7" />
        </linearGradient>
        <mask id={`${u}lowMask`} maskUnits="userSpaceOnUse" x="0" y="0" width={BOX} height={BOX}>
          <rect width={BOX} height={BOX} fill={`url(#${u}lowFade)`} />
        </mask>

        <clipPath id={`${u}bodyClip`}>
          {paths.map((d, i) => <path key={i} d={d} />)}
        </clipPath>

        <linearGradient id={`${u}eye`} gradientUnits="userSpaceOnUse" x1="256" y1="196" x2="256" y2="314">
          <stop offset="0" stopColor={p.eyeLight} />
          <stop offset="0.38" stopColor={p.eye} />
          <stop offset="1" stopColor={p.eyeDeep} />
        </linearGradient>
        {eyes.map(({ side, d }) => (
          <clipPath key={side} id={`${u}clip${side}`}>
            <path d={d} clipRule="evenodd" />
          </clipPath>
        ))}

        {m.shape === "dual" && (
          <>
            <linearGradient id={`${u}win`} gradientUnits="userSpaceOnUse" x1="256" y1="150" x2="256" y2="362">
              <stop offset="0" stopColor={visorTop} />
              <stop offset="0.34" stopColor={visor} />
              <stop offset="0.82" stopColor={visor} />
              <stop offset="1" stopColor={visorLow} />
            </linearGradient>
            <radialGradient id={`${u}eyeGlow`} gradientUnits="userSpaceOnUse" cx="256" cy="258" r="152">
              <stop offset="0" stopColor={p.eye} stopOpacity="0.3" />
              <stop offset="0.55" stopColor={p.eye} stopOpacity="0.09" />
              <stop offset="1" stopColor={p.eye} stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${u}winSheen`} gradientUnits="userSpaceOnUse" x1="140" y1="152" x2="330" y2="300">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.16" />
              <stop offset="0.42" stopColor="#ffffff" stopOpacity="0.025" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`${u}winClip`}><path d={g.window} /></clipPath>
          </>
        )}

        <filter id={`${u}haze`} x="-40%" y="-40%" width="180%" height="180%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="22" />
        </filter>
        <filter id={`${u}bloom`} x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="10" />
        </filter>
        <filter id={`${u}soft`} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id={`${u}fine`} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="1.3" />
        </filter>
        <filter id={`${u}shadow`} x="-30%" y="-120%" width="160%" height="340%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="10" />
        </filter>
        <filter id={`${u}shadowTight`} x="-30%" y="-160%" width="160%" height="420%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <filter id={`${u}eyeglow`} x="-60%" y="-60%" width="220%" height="220%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="8" />
        </filter>
      </defs>

      {backdrop && <rect width={BOX} height={BOX} fill={`url(#${u}studio)`} />}

      <ellipse cx="256" cy={shadowY} rx="150" ry="21" fill="#171a2a" opacity="0.2" filter={`url(#${u}shadow)`} />
      <ellipse cx="256" cy={shadowY - 5} rx="96" ry="9" fill="#12141f" opacity="0.24" filter={`url(#${u}shadowTight)`} />

      <g filter={`url(#${u}haze)`} opacity="0.26">
        {paths.map((d, i) => <path key={i} d={d} fill={p.bloom} />)}
      </g>
      <g filter={`url(#${u}bloom)`} opacity="0.5">
        {paths.map((d, i) => <path key={i} d={d} fill={p.bloom} />)}
      </g>

      <g>
        {paths.map((d, i) => <path key={i} d={d} fill={`url(#${u}base)`} />)}
        {paths.map((d, i) => <path key={i} d={d} fill={`url(#${u}core)`} />)}
        {paths.map((d, i) => <path key={i} d={d} fill={`url(#${u}edge)`} />)}
        {paths.map((d, i) => <path key={i} d={d} fill={`url(#${u}light)`} />)}
      </g>

      <g clipPath={`url(#${u}bodyClip)`} mask={`url(#${u}rimMask)`}>
        {paths.map((d, i) => <path key={i} d={d} fill="none" stroke={p.rim} strokeWidth="12" strokeLinejoin="round" filter={`url(#${u}fine)`} opacity="0.8" />)}
        {paths.map((d, i) => <path key={i} d={d} fill="none" stroke="#ffffff" strokeWidth="3" strokeLinejoin="round" opacity="0.78" />)}
      </g>
      <g clipPath={`url(#${u}bodyClip)`} mask={`url(#${u}lowMask)`}>
        {paths.map((d, i) => <path key={i} d={d} fill="none" stroke={p.light} strokeWidth="16" strokeLinejoin="round" filter={`url(#${u}soft)`} opacity="0.5" />)}
      </g>

      {m.shape === "dual" && (
        <g>
          <path d={g.window} fill={`url(#${u}win)`} />
          <g clipPath={`url(#${u}winClip)`}>
            <path d={g.window} fill={`url(#${u}core)`} opacity="0.66" />
            <path d={g.window} fill={`url(#${u}eyeGlow)`} />
            <path d={g.window} fill={`url(#${u}winSheen)`} />
            <path d={g.window} fill="none" stroke="#000000" strokeWidth="16" opacity="0.5" filter={`url(#${u}soft)`} transform="translate(0 12)" />
            <path d={g.window} fill="none" stroke={p.light} strokeWidth="8" opacity="0.34" filter={`url(#${u}soft)`} transform="translate(0 -9)" />
          </g>
          <path d={g.window} fill="none" stroke={mixHex(p.middle, p.edge, 0.45)} strokeWidth="2.5" opacity="0.7" />
        </g>
      )}

      <g>
        {m.shape !== "dual" && eyes.map(({ side, d }) => (
          <path key={`${side}s`} d={d} fill="#0b0d18" opacity="0.22" filter={`url(#${u}fine)`} transform="translate(0 6)" />
        ))}
        <g filter={`url(#${u}eyeglow)`} opacity={m.shape === "dual" ? 0.35 : 0.6}>
          {eyes.map(({ side, d }) => <path key={side} d={d} fill={p.eye} />)}
        </g>
        {eyes.map(({ side, ghosts }) => ghosts.map((gh, i) => (
          <path key={`${side}g${i}`} d={gh.d} fill={gh.fill} opacity="0.8" />
        )))}
        {eyes.map(({ side, d, bounds: [x0, y0, x1, y1] }) => {
          const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
          const cx = x0 + w * 0.3, cy = y0 + h * 0.22;
          const rx = Math.max(3.2, Math.min(w, h) * 0.17), ry = Math.max(2.6, Math.min(w, h) * 0.12);
          return (
            <g key={side}>
              <path d={d} fill={`url(#${u}eye)`} />
              <g clipPath={`url(#${u}clip${side})`}>
                <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#ffffff" opacity="0.82" filter={`url(#${u}fine)`} transform={`rotate(-24 ${cx} ${cy})`} />
                <ellipse cx={x0 + w * 0.22} cy={y0 + h * 0.58} rx={rx * 0.4} ry={ry * 0.4} fill="#ffffff" opacity="0.34" />
                <path d={d} fill="none" stroke="#000000" strokeWidth="6" opacity="0.18" filter={`url(#${u}fine)`} transform="translate(0 -5)" />
              </g>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
