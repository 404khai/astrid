import { StrictMode, useRef } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/space-grotesk/500.css";
import { AstroNautIllustration } from "./AstroNautIllustration";
import { ASTRID, CLAN, readMark } from "./mark";
import "./astronauts.css";

/**
 * AstroNaut illustrations: just the astronauts, rendered by the inner-glow renderer.
 * Every built-in clan mark from goblins/, the Astrid mark, and three studio presets that
 * show off the other shapes (full body, arches) — nothing else on the page.
 */
const CUSTOM = [
  { id: "cherry", mark: { $schema: "astrid/mark@1", name: "Cherry", mood: "happy", form: "round", corners: "curved", shape: "full", top: "F94447, EC1A1D, F94447", bottom: "F94447, EC1A1D, F94447", eyes: "F7C600", middle: "121212" } },
  { id: "ocean", mark: { $schema: "astrid/mark@1", name: "Ocean", mood: "idle", form: "classic", corners: "curved", shape: "arches", top: "4FC3F7, 0277BD, 4FC3F7", bottom: "4FC3F7, 0277BD, 4FC3F7", eyes: "FFE066", middle: "121212" } },
  { id: "lilac", mark: { $schema: "astrid/mark@1", name: "Lilac", mood: "wink", form: "dome", corners: "curved", shape: "full", top: "C9B6FF, 9B7BFF, C9B6FF", bottom: "C9B6FF, 9B7BFF, C9B6FF", eyes: "2A1A5E", middle: "121212" } },
];

const ENTRIES = [
  ...(ASTRID ? [{ id: "astrid", mark: ASTRID as unknown }] : []),
  ...CLAN.map((m) => ({ id: m.name.toLowerCase(), mark: m as unknown })),
  ...CUSTOM,
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** The studio backdrop, also painted under PNG exports. */
function paintBackdrop(ctx: CanvasRenderingContext2D, px: number) {
  const g = ctx.createRadialGradient(px * 0.42, px * 0.34, 0, px * 0.42, px * 0.34, px * 0.88);
  g.addColorStop(0, "#f7f7f9");
  g.addColorStop(0.55, "#ededf0");
  g.addColorStop(1, "#e0e1e7");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, px, px);
}

/** Rasterise one illustration to a high-definition PNG (2048 px) from its live SVG. */
async function savePng(svg: SVGSVGElement, id: string, px = 2048) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(px));
  clone.setAttribute("height", String(px));
  const xml = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("SVG did not load"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    paintBackdrop(ctx, px);
    ctx.drawImage(img, 0, 0, px, px);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${id}-astronaut.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Card({ id, mark, name }: { id: string; mark: unknown; name: string }) {
  const svg = useRef<SVGSVGElement>(null);
  return (
    <figure className="card">
      <button
        type="button"
        className="plate"
        aria-label={`Save ${name} as a PNG`}
        title="Save PNG"
        onClick={() => svg.current && savePng(svg.current, id)}
      >
        <AstroNautIllustration svgRef={svg} mark={mark} size="100%" title={name} />
        <span className="save" aria-hidden="true">PNG</span>
      </button>
      <figcaption>{name}</figcaption>
    </figure>
  );
}

function Gallery() {
  return (
    <main className="gallery">
      {ENTRIES.map(({ id, mark }) => {
        const m = readMark(mark);
        return m ? <Card key={id} id={id} mark={mark} name={m.name} /> : null;
      })}
    </main>
  );
}

const single = new URLSearchParams(location.search).get("single");
const one = single ? ENTRIES.find((e) => e.id === single || slug(e.id) === single) : undefined;

if (one) {
  document.documentElement.classList.add("single");
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <AstroNautIllustration mark={one.mark} size="100%" backdrop />
    </StrictMode>,
  );
} else {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <Gallery />
    </StrictMode>,
  );
}
