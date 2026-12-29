import type { Aspect, AspectId, AspectSet, Parallel, Point, PointId } from "./types";
import { norm180 } from "./zodiac";

export const ANGLE: Record<AspectId, number> = { conjunction: 0, semisextile: 30, semisquare: 45, sextile: 60, square: 90, trine: 120, sesquisquare: 135, quincunx: 150, opposition: 180 };
/** Hard aspects are tense, sextiles and trines are easy, the rest are neither. */
export const NATURE: Record<AspectId, "tension" | "ease" | "neutral"> = { conjunction: "neutral", semisextile: "neutral", semisquare: "tension", sextile: "ease", square: "tension", trine: "ease", sesquisquare: "tension", quincunx: "neutral", opposition: "tension" };
export const MAJOR: AspectId[] = ["conjunction", "sextile", "square", "trine", "opposition"];

const orb = (id: AspectId, o: number) => ({ id, angle: ANGLE[id], orb: o, on: true });
/** These orbs give the same aspects as the reference chart. The exact settings behind that chart are not known. */
export const DEFAULT_ASPECTS: AspectSet = {
  rules: [orb("conjunction", 7), orb("opposition", 7), orb("trine", 7), orb("square", 6), orb("sextile", 2.5), orb("semisquare", 1.5), orb("sesquisquare", 1.5), orb("quincunx", 1.5), orb("semisextile", 1)],
  nodeOrb: 5, declinationOrb: 1,
};
const isNode = (id: PointId) => id === "node" || id === "southnode";
export const separation = (a: number, b: number) => Math.abs(norm180(a - b));

/** `later` is the same sky a few seconds on, which shows whether an aspect is closing or opening. */
export function findAspects(points: Point[], later: Point[], set: AspectSet): Aspect[] {
  const out: Aspect[] = [];
  points.forEach((a, i) => points.slice(i + 1).forEach((b, k) => {
    const j = i + 1 + k, d = separation(a.lon, b.lon), d2 = separation(later[i].lon, later[j].lon);
    for (const r of set.rules) {
      if (!r.on) continue;
      const limit = isNode(a.id) || isNode(b.id) ? Math.min(r.orb, set.nodeOrb) : r.orb, off = Math.abs(d - r.angle);
      if (off <= limit) out.push({ a: a.id, b: b.id, type: r.id, orb: off, applying: Math.abs(d2 - r.angle) < off });
    }
  }));
  return out.sort((x, y) => x.orb - y.orb);
}
export function findParallels(points: Point[], limit: number): Parallel[] {
  const out: Parallel[] = [];
  points.forEach((a, i) => points.slice(i + 1).forEach((b) => {
    const p = Math.abs(a.decl - b.decl), c = Math.abs(a.decl + b.decl);
    if (p <= limit) out.push({ a: a.id, b: b.id, type: "parallel", orb: p });
    if (c <= limit) out.push({ a: a.id, b: b.id, type: "contraparallel", orb: c });
  }));
  return out.sort((x, y) => x.orb - y.orb);
}
