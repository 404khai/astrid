/** The lens's displacement map (ADR 0033 amendment, fifth pass).
 *
 * Aave's technique for liquid glass in the browser, in our own code: instead of
 * a renderer, an SVG `feDisplacementMap` bends live DOM through a normal map
 * that describes the lens's own shape. Red is the horizontal push, green the
 * vertical, and nothing moves outside the lens — the map is neutral (128,128)
 * wherever the glass is flat.
 *
 * The map is generated from the shape, once per shape: generating it costs a
 * pass over the pixels plus a PNG encode, so it happens when the capsule opens,
 * closes or settles at a new width — never on a keystroke frame.
 */

export type LensSpec = {
  width: number;
  height: number;
  /** The capsule's own corner radius: the curvature comes from the shape. */
  radius: number;
  /** How far in from the edge the glass still bends, in px. */
  depth: number;
  /** Falloff exponent — higher keeps the bend tighter to the rim. */
  curvature: number;
  /** Peak displacement at the very edge, in px (the filter's `scale`). */
  splay: number;
};

const CACHE = new Map<string, string>();

/** Signed distance to a rounded rectangle, and its outward normal. */
function edge(x: number, y: number, w: number, h: number, r: number) {
  const hx = w / 2;
  const hy = h / 2;
  const qx = Math.abs(x - hx) - (hx - r);
  const qy = Math.abs(y - hy) - (hy - r);
  const mx = Math.max(qx, 0);
  const my = Math.max(qy, 0);
  const outside = Math.hypot(mx, my);
  const dist = outside + Math.min(Math.max(qx, qy), 0) - r;
  // Normal by finite difference of the distance field: cheap and exact enough.
  const e = 0.5;
  const dx = sdf(x + e, y, w, h, r) - sdf(x - e, y, w, h, r);
  const dy = sdf(x, y + e, w, h, r) - sdf(x, y - e, w, h, r);
  const len = Math.hypot(dx, dy) || 1;
  return { dist, nx: dx / len, ny: dy / len };
}

function sdf(x: number, y: number, w: number, h: number, r: number) {
  const qx = Math.abs(x - w / 2) - (w / 2 - r);
  const qy = Math.abs(y - h / 2) - (h / 2 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** The map as a PNG data URL, cached by shape. Null if there is no canvas. */
export function generateLensMap(spec: LensSpec): string | null {
  const w = Math.max(8, Math.round(spec.width));
  const h = Math.max(8, Math.round(spec.height));
  const r = Math.min(spec.radius, h / 2, w / 2);
  const key = `${w}x${h}:${r}:${spec.depth}:${spec.curvature}:${spec.splay}`;
  const hit = CACHE.get(key);
  if (hit) return hit;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: false });
  if (!ctx) return null;
  const image = ctx.createImageData(w, h);
  const data = image.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const { dist, nx, ny } = edge(x + 0.5, y + 0.5, w, h, r);
      // 1 at the rim, 0 `depth` px inside it: the bend lives at the edge, which
      // is what makes a capsule read as a lens rather than a puddle.
      const t = dist >= 0 ? 0 : 1 - Math.min(1, -dist / spec.depth);
      const push = Math.pow(t, spec.curvature);
      const i = (y * w + x) * 4;
      data[i] = 128 + Math.round(nx * push * 127);
      data[i + 1] = 128 + Math.round(ny * push * 127);
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const url = canvas.toDataURL("image/png");
  CACHE.set(key, url);
  return url;
}

/** The capsule's lens parameters: Aave's defaults, tuned for a 44 px pill. */
export function lensSpec(width: number, height: number): LensSpec {
  return {
    width,
    height,
    radius: height / 2,
    depth: Math.max(12, Math.min(18, height * 0.36)),
    curvature: 1.5,
    splay: 12,
  };
}
