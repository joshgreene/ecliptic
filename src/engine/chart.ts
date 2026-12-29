import { STARS, STAR_IDS } from "./stars";
import type { AspectSet, BodyId, Chart, ChartInput, HouseSystem, Point, Segment } from "./types";
import { findAspects, findParallels } from "./aspects";
import { Sky, type Swe } from "./swe";
import { indexAt, mod } from "./zodiac";

export const BODIES: BodyId[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "chiron"];

/** Julian day (UT1) for a clock time and its offset from UTC. */
export function julianDay(swe: Swe, date: string, time: string, offset: number) {
  const [y, m, d] = date.split("-").map(Number), [h, mi, s = 0] = time.split(":").map(Number);
  if (![y, m, d, h, mi, s, offset].every(Number.isFinite)) throw new Error("The date or time is incomplete.");
  if (y < 1200 || y > 2399) throw new Error("Dates from 1200 to 2399 are supported.");
  const u = new Date(Date.UTC(2000, m - 1, d, h, mi, s)); u.setUTCFullYear(y, m - 1, d);
  const t = new Date(u.getTime() - offset * 1000);
  const r = swe.utc_to_jd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes(), t.getUTCSeconds(), swe.SE_GREG_CAL);
  if (r.retflag < 0) throw new Error(r.serr);
  return r.dret[1];
}

const CODE: Partial<Record<HouseSystem, string>> = { placidus: "P", koch: "K", porphyry: "O", regiomontanus: "R", campanus: "C", alcabitius: "B", topocentric: "T", morinus: "M", "equal-mc": "D" };
/** House cusps for any system. `quadrant` holds the twelve cusps the engine gave for this system. */
export function cuspsFor(system: HouseSystem, asc: number, quadrant: number[], segs: Segment[]) {
  if (system === "equal") return Array.from({ length: 12 }, (_, i) => mod(asc + i * 30));
  if (system === "whole") { const k = indexAt(asc, segs); return segs.map((_, i) => segs[(i + k) % segs.length].start); }
  return quadrant;
}
export const EXTRA: BodyId[] = ["ceres", "pallas", "juno", "vesta", "pholus", "lilith"];
export const houseCode = (h: HouseSystem) => CODE[h] ?? "P";

export function pointsAt(sky: Sky, jd: number, system: string, extra: BodyId[] = []) {
  const a = sky.angles(jd, system);
  const bodies: Point[] = [...BODIES, "node", "southnode", ...extra].map((id) => { const b = sky.body(id as BodyId, jd); return { id: id as BodyId, lon: b.lon, decl: b.decl, retro: b.speed < 0 }; });
  const angles: Point[] = (["asc", "ds", "mc", "ic"] as const).map((id) => ({ id, ...a[id], retro: false }));
  return { points: [...bodies.slice(0, 11), ...angles, ...bodies.slice(11)], angles: a };
}

export const computeChart = (swe: Swe, input: ChartInput, aspects: AspectSet) => chartAt(swe, julianDay(swe, input.date, input.time, input.offset), input, aspects);
export function chartAt(swe: Swe, jd: number, input: Omit<ChartInput, "date" | "time" | "offset">, aspects: AspectSet): Chart {
  const sky = new Sky(swe, input.zodiac, input.lat, input.lon, input.observer, input.nodes);
  const { points, angles } = pointsAt(sky, jd, houseCode(input.houses), aspects.bodies), later = pointsAt(sky, jd + 1e-4, "O", aspects.bodies).points;
  const cusps = cuspsFor(input.houses, angles.asc.lon, angles.cusps, input.zodiac.segments);
  return {
    jd, points, cusps, zero: sky.zero(jd), housesFellBack: input.houses in CODE && !angles.ok,
    aspects: findAspects(points, later, aspects), parallels: findParallels(points, aspects.declinationOrb),
    ...(aspects.stars ? { stars: STAR_IDS.map((id) => { const e = sky.star(STARS[id], jd), q = sky.star(STARS[id], jd, true); return { id, lon: mod(e[0] - sky.zero(jd)), lat: e[1], decl: q[1] }; }) } : {}),
  };
}
export const houseOf = (lon: number, cusps: number[]) => {
  let best = 0, d = 361;
  cusps.forEach((c, i) => { const k = mod(lon - c); if (k < d) { d = k; best = i; } });
  return best + 1;
};
