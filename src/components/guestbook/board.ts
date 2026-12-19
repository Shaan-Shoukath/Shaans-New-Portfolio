import type { GuestbookStroke } from "@/lib/types";

/**
 * Guestbook board rules, shared by the drawing pad, the wall, the API and the
 * admin. Strokes live in a fixed 320x200 board space with integer coords, so a
 * doodle looks the same on any screen and the JSON stays small.
 */
export const BOARD_W = 320;
export const BOARD_H = 200;
export const MAX_STROKES = 200;
export const MAX_POINTS = 4000;
export const NAME_MAX = 40;
export const NOTE_MAX = 140;

/** Whiteboard markers. The board is white in both themes, so these stay fixed. */
export const MARKERS = [
  { name: "Black", value: "#1b1d1a" },
  { name: "Orange", value: "#e2541a" },
  { name: "Blue", value: "#2457c5" },
  { name: "Green", value: "#1d7a46" },
] as const;
export const WIDTHS = [2, 4, 8] as const;

export const MARKER_VALUES: readonly string[] = MARKERS.map((m) => m.value);

/** Points flattened as [x,y,x,y,…] → a smooth SVG path (quadratic curves through midpoints). */
export function strokePath(p: number[]): string {
  if (p.length < 2) return "";
  if (p.length < 6) {
    // A dot or a straight segment.
    const [x0, y0] = p;
    const x1 = p[2] ?? x0;
    const y1 = p[3] ?? y0;
    return `M${x0} ${y0}L${x1} ${y1}`;
  }
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) {
    const mx = (p[i] + p[i + 2]) / 2;
    const my = (p[i + 1] + p[i + 3]) / 2;
    d += `Q${p[i]} ${p[i + 1]} ${mx} ${my}`;
  }
  d += `L${p[p.length - 2]} ${p[p.length - 1]}`;
  return d;
}

export function pointCount(strokes: GuestbookStroke[]): number {
  return strokes.reduce((n, s) => n + s.p.length / 2, 0);
}

/** "18 Dec 2026", fixed to IST so server and client agree. */
export function markDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}
