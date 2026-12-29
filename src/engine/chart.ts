import type { AspectSet, BodyId, Chart, ChartInput, Point } from "./types";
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

function pointsAt(sky: Sky, jd: number, system: string) {
  const a = sky.angles(jd, system);
  const bodies: Point[] = [...BODIES, "node", "southnode"].map((id) => { const b = sky.body(id as BodyId, jd); return { id: id as BodyId, lon: b.lon, decl: b.decl, retro: b.speed < 0 }; });
  const angles: Point[] = (["asc", "ds", "mc", "ic"] as const).map((id) => ({ id, ...a[id], retro: false }));
  return { points: [...bodies.slice(0, 11), ...angles, ...bodies.slice(11)], angles: a };
}

export function computeChart(swe: Swe, input: ChartInput, aspects: AspectSet): Chart {
  const jd = julianDay(swe, input.date, input.time, input.offset);
  const sky = new Sky(swe, input.zodiac, input.lat, input.lon, input.observer, input.nodes);
  const { points, angles } = pointsAt(sky, jd, "P"), later = pointsAt(sky, jd + 1e-4, "P").points;
  const asc = angles.asc.lon, segs = input.zodiac.segments;
  let cusps: number[];
  if (input.houses === "equal") cusps = Array.from({ length: 12 }, (_, i) => mod(asc + i * 30));
  else if (input.houses === "whole") { const k = indexAt(asc, segs); cusps = segs.map((_, i) => segs[(i + k) % segs.length].start); }
  else cusps = angles.cusps;
  return {
    jd, points, cusps, zero: sky.zero(jd), housesFellBack: input.houses === "placidus" && !angles.ok,
    aspects: findAspects(points, later, aspects), parallels: findParallels(points, aspects.declinationOrb),
  };
}
export const houseOf = (lon: number, cusps: number[]) => {
  let best = 0, d = 361;
  cusps.forEach((c, i) => { const k = mod(lon - c); if (k < d) { d = k; best = i; } });
  return best + 1;
};
