// Colour maths for the AstroNaut illustrations: hex ⇄ HSL, RGB mixing, and the inner-glow
// palette derived from a mark's own stops (a luminous core hue curved away from the body colour,
// a deeper edge hue where the form turns away, and glossy eye/middle shades).

export type RGB = [number, number, number];
export interface HSL { h: number; s: number; l: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function hexToRgb(hex: string): RGB {
  const s = hex.replace("#", "");
  const full = s.length === 3 ? s.replace(/./g, "$&$&") : s.padEnd(6, "0");
  const n = parseInt(full.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  return "#" + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");
}

export function hexToHsl(hex: string): HSL {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255) as RGB;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s, l };
}

export function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 1);
  l = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const seg = Math.floor(h / 60) % 6;
  const [r, g, b] = seg === 0 ? [c, x, 0] : seg === 1 ? [x, c, 0] : seg === 2 ? [0, c, x] : seg === 3 ? [0, x, c] : seg === 4 ? [x, 0, c] : [c, 0, x];
  return rgbToHex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
}

export function mixHex(a: string, b: string, k: number): string {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k]);
}

/** Where the luminous core's hue sits: curved away from the body hue, toward the hue that reads as light. */
function coreHue(h: number): number {
  if (h < 22) return h + 45;              // reds → golden orange
  if (h < 50) return h + 22;              // oranges → gold
  if (h < 80) return h + 10;              // golds → yellow
  if (h < 155) return h - 34;             // greens → lime
  if (h < 185) return h;                  // teals hold their hue
  if (185 <= h && h < 265) return 195 + (h - 185) * 0.12; // blues → cyan-azure
  if (h < 305) return h + 26;             // violets → pink-violet
  if (h < 345) return h + 8;              // magentas stay pink
  return h + 32;                          // near-reds → orange
}

/** Where the shaded edge's hue sits: the next darker hue along the wheel. */
function deepHue(h: number): number {
  if (h < 75) return h - 16;              // warm → crimson
  if (h < 160) return h + 24;             // green → emerald
  if (h < 200) return h + 16;             // teal → deep blue-teal
  if (h < 265) return h + 20;             // blue → indigo
  if (h < 305) return h - 26;             // violet → indigo
  if (h < 345) return h - 18;             // magenta → deep magenta
  return h - 24;                          // red → crimson
}

export interface Palette {
  /** the mark's richest stop, the body's mid colour */
  base: string;
  /** the hot, saturated centre of the glow */
  core: string;
  /** the palest halo inside the glow, nearly white in the body's light colour */
  light: string;
  /** the shaded body colour */
  deep: string;
  /** the darkest inner-shadow colour at the silhouette */
  edge: string;
  /** near-white tint for the specular rim */
  rim: string;
  /** saturated tint for the soft outer bloom */
  bloom: string;
  eye: string;
  eyeLight: string;
  eyeDeep: string;
  middle: string;
  midLight: string;
  midLift: string;
}

export function palette(top: string[], eyes: string, middle: string[]): Palette {
  const base = top.length >= 2 ? top[1] : top[0];
  const b = hexToHsl(base);
  const e = hexToHsl(eyes);
  const eyeLight = hslToHex(e.h, e.s * 0.8 + 0.1, clamp(e.l + 0.32, 0.72, 0.96));
  const eyeDeep = hslToHex(e.h, e.s, clamp(e.l - 0.16, 0.16, 1));
  const midHex = middle[0] ?? "#121212";
  const mid = hexToHsl(midHex);
  const midLight = hslToHex(mid.h, mid.s, clamp(mid.l + 0.1, 0.12, 0.5));
  const midLift = hslToHex(mid.h, mid.s, clamp(mid.l + 0.05, 0.1, 0.45));

  let core: string, light: string, deep: string, edge: string, rim: string, bloom: string;
  if (b.s < 0.06) {
    // achromatic marks (ink, paper): keep the grey pure, let lightness carry the glow
    const g = (l: number) => hslToHex(0, 0, clamp(l, 0.02, 0.98));
    core = g(b.l + 0.3);
    light = g(b.l + 0.46);
    deep = g(b.l - 0.05);
    edge = g(b.l - 0.09);
    rim = g(0.96);
    bloom = g(b.l + 0.16);
  } else {
    const ch = coreHue(b.h), dh = deepHue(b.h);
    core = hslToHex(ch, clamp(b.s * 0.85 + 0.18, 0, 1), clamp(b.l + 0.22, 0.55, 0.74));
    light = hslToHex(ch + 4, clamp(b.s * 0.55 + 0.15, 0, 0.86), clamp(b.l + 0.38, 0.8, 0.93));
    deep = hslToHex(dh, clamp(b.s + 0.05, 0, 1), clamp(b.l - 0.13, 0.12, 1));
    edge = hslToHex(dh, clamp(b.s + 0.08, 0, 1), clamp(b.l - 0.28, 0.06, 1));
    rim = hslToHex(ch, clamp(b.s * 0.45, 0, 1), 0.96);
    bloom = hslToHex(ch, clamp(b.s * 0.85, 0, 1), clamp(b.l + 0.14, 0.46, 0.78));
  }
  return { base, core, light, deep, edge, rim, bloom, eye: eyes, eyeLight, eyeDeep, middle: midHex, midLight, midLift };
}
