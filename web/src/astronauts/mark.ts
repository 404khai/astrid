// Reading `astrid/mark@1` JSON with the studio's own rules (stops are hex lists, unknown values
// fall back), plus the built-in AstroNaut clan and the Astrid mark for the illustration gallery.
import { FORMS, type Corners, type Form } from "../studio/forms";
import { MOODS, parseStops, type Mood } from "../studio/faces";

export type Shape = "arches" | "full" | "dual";

export interface Astronaut {
  name: string;
  mood: Mood;
  form: Form;
  corners: Corners;
  fluffy: boolean;
  shape: Shape;
  top: string[];
  bottom: string[];
  eyes: string;
  middle: string[];
}

/** "4459F9, 1A32EC" or ["#4459F9", "#1A32EC"] → stop colours; null when unreadable. */
function stops(value: unknown): string[] | null {
  if (typeof value === "string") return parseStops(value);
  if (Array.isArray(value) && value.length && value.every((s) => typeof s === "string")) return parseStops(value.join(","));
  return null;
}

/** A mark, or null when it has no arch colours or eyes (nothing to draw). */
export function readMark(raw: unknown): Astronaut | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const top = stops(o.top ?? o.arch);
  const eyes = stops(o.eyes);
  if (!top || !eyes || eyes.length !== 1) return null;
  return {
    name: typeof o.name === "string" && o.name.trim() ? o.name.trim().slice(0, 40) : "AstroNaut",
    mood: MOODS.includes(o.mood as Mood) ? (o.mood as Mood) : "idle",
    form: FORMS.includes(o.form as Form) ? (o.form as Form) : "classic",
    corners: o.corners === "sharp" ? "sharp" : "curved",
    fluffy: o.fluffy === true,
    shape: o.shape === "full" || o.shape === "dual" ? o.shape : "arches",
    top,
    bottom: stops(o.bottom) ?? top,
    eyes: eyes[0],
    middle: stops(o.middle) ?? ["#121212"],
  };
}

const clanFiles = import.meta.glob<{ default: unknown }>("../../../goblins/*.goblin.json", { eager: true });
const astridFile = import.meta.glob<{ default: unknown }>("../presence/astronaut.mark.json", { eager: true });

export interface GalleryMark { id: string; mark: unknown }

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

/** The built-in clan in goblins/, in file order (01-grub … 12-hob). */
export const CLAN: Astronaut[] = Object.entries(clanFiles)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, mod]) => readMark(mod.default))
  .filter((m): m is Astronaut => m !== null);

/** Astrid's own mark, the same JSON the presence wears. */
export const ASTRID: Astronaut | null = readMark(Object.values(astridFile)[0]?.default);

export { byName };
