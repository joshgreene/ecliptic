import type { Segment, SignId, Zodiac } from "./types";
import iau from "./iau.json";

export const mod = (x: number, n = 360) => ((x % n) + n) % n;
/** Signed difference in (-180, 180]. */
export const norm180 = (x: number) => { const d = mod(x); return d > 180 ? d - 360 : d; };

export const SIGNS13: SignId[] = ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "ophiuchus", "sagittarius", "capricorn", "aquarius", "pisces"];
const EQUAL12: Segment[] = SIGNS13.filter((s) => s !== "ophiuchus").map((sign, i) => ({ sign, start: i * 30 }));

export const ZODIACS: Zodiac[] = [
  {
    id: "iau", name: "Astronomical constellations", version: 1,
    fiducial: { kind: "ayanamsha", mode: 18 }, // J2000, the frame the crossings are given in
    segments: iau as Segment[],
    note: "Where the ecliptic crosses the official constellation borders.",
  },
  { id: "fagan-bradley", name: "Sidereal, Fagan-Bradley", version: 1, fiducial: { kind: "ayanamsha", mode: 0 }, segments: EQUAL12 },
  { id: "lahiri", name: "Sidereal, Lahiri", version: 1, fiducial: { kind: "ayanamsha", mode: 1 }, segments: EQUAL12 },
  { id: "tropical", name: "Tropical", version: 1, fiducial: { kind: "tropical" }, segments: EQUAL12 },
];

export function indexAt(lon: number, segments: Segment[]) {
  let best = 0, d = 361;
  segments.forEach((s, i) => { const k = mod(lon - s.start); if (k < d) { d = k; best = i; } });
  return best;
}
export const widthOf = (segments: Segment[], i: number) => mod(segments[(i + 1) % segments.length].start - segments[i].start) || 360;

/** Position inside the sign. Minutes are cut off, not rounded, as printed charts do. */
export function place(lon: number, segments: Segment[]) {
  const i = indexAt(lon, segments), m = Math.floor(mod(lon - segments[i].start) * 60 + 1e-7);
  return { index: i, sign: segments[i].sign, deg: Math.floor(m / 60), min: m % 60 };
}
/** The neighbouring sign, when a position sits within `limit` degrees of it. */
export function nearBoundary(lon: number, segments: Segment[], limit = 1) {
  const i = indexAt(lon, segments), into = mod(lon - segments[i].start), left = widthOf(segments, i) - into;
  if (into < limit && into <= left) return { sign: segments[mod(i - 1, segments.length)].sign, by: into };
  if (left < limit) return { sign: segments[(i + 1) % segments.length].sign, by: left };
  return undefined;
}
/** Returns what is wrong with a table, or null if it can be used. */
export function checkSegments(segments: Segment[]): string | null {
  if (segments.length < 2) return "A zodiac needs at least two signs.";
  if (segments.some((s) => !Number.isFinite(s.start) || s.start < 0 || s.start >= 360)) return "Every start must be from 0 up to 360.";
  let total = 0;
  for (let i = 0; i < segments.length; i++) {
    const w = mod(segments[(i + 1) % segments.length].start - segments[i].start);
    if (w === 0) return "Two signs start at the same place.";
    total += w;
  }
  return Math.abs(total - 360) < 1e-6 ? null : "The signs are out of order. Each one must start after the one before it.";
}
