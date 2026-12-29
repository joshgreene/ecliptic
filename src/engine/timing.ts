// Returns, Moon phases, eclipses, void of course times, profections, and charts for two people.
import type { AspectId, AspectSet, BodyId, Chart, ChartInput, CrossAspect, Eclipse, MoonResult, Phase, Point, PointId, Return, SignId, Void, Zodiac } from "./types";
import { ANGLE, MAJOR, findAspects, findParallels, separation } from "./aspects";
import { chartAt, computeChart, cuspsFor } from "./chart";
import { Sky, type Swe } from "./swe";
import { bodyMover, crossings, solve, track } from "./transits";
import { indexAt, mod, norm180 } from "./zodiac";

/** Every time a body comes back to a longitude. Outer planets can cross three times in one return. */
export function findReturns(sky: Sky, body: BodyId, lon: number, from: number, to: number): Return[] {
  const m = bodyMover(sky, body), slow = !["moon", "sun", "mercury", "venus", "mars"].includes(body);
  return crossings({ ...m, step: slow ? 5 : m.step }, track({ ...m, step: slow ? 5 : m.step }, from, to).samples, lon).map((c) => ({ jd: c.jd, retro: !c.forward })).sort((a, b) => a.jd - b.jd);
}

const PHASES = ["new", "first quarter", "full", "last quarter"] as const;
/** Times when `f`, which only ever grows, passes each target. */
function passes(f: (jd: number) => number, targets: number[], from: number, to: number, step: number) {
  const out: { jd: number; target: number }[] = [];
  let a = from, fa = f(a);
  while (a < to) {
    const b = Math.min(a + step, to), fb = f(b);
    for (const t of targets) { const x = norm180(fa - t), y = norm180(fb - t); if (x < 0 && y >= 0 && x > -90 && y < 90) out.push({ jd: solve((j) => norm180(f(j) - t), a, b, x, y), target: t }); }
    a = b; fa = fb;
  }
  return out.sort((x, y) => x.jd - y.jd);
}

const SEEN: BodyId[] = ["sun", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
/** Moon events are worked out from the Earth's centre, so they are the same everywhere. */
export function moonEvents(swe: Swe, zodiac: Zodiac, from: number, to: number, want: { phases?: boolean; eclipses?: boolean; voids?: boolean }): MoonResult {
  const sky = new Sky(swe, zodiac, 0, 0, "geocentric", "true"), segs = zodiac.segments, moon = (jd: number) => sky.motion("moon", jd).lon;
  const out: MoonResult = { phases: [], eclipses: [], voids: [] };
  if (want.phases) out.phases = passes((jd) => mod(moon(jd) - sky.motion("sun", jd).lon), [0, 90, 180, 270], from, to, 1).map(({ jd, target }): Phase => ({ jd, phase: PHASES[target / 90], lon: moon(jd) }));
  if (want.eclipses) {
    const bits = (f: number): Eclipse["type"] => f & swe.SE_ECL_ANNULAR_TOTAL ? "hybrid" : f & swe.SE_ECL_TOTAL ? "total" : f & swe.SE_ECL_ANNULAR ? "annular" : f & swe.SE_ECL_PENUMBRAL ? "penumbral" : "partial";
    for (const which of ["sun", "moon"] as const) for (let t = from; ;) {
      const r = which === "sun" ? swe.sol_eclipse_when_glob(t, swe.SEFLG_SWIEPH, 0, false) : swe.lun_eclipse_when(t, swe.SEFLG_SWIEPH, 0, false);
      if (r.retflag < 0) throw new Error(r.serr);
      const jd = r.tret[0]; if (jd > to) break;
      if (jd >= from) out.eclipses.push({ jd, of: which, type: bits(r.retflag), lon: moon(jd) });
      t = jd + 20;
    }
    out.eclipses.sort((a, b) => a.jd - b.jd);
  }
  if (want.voids) {
    // Start early enough to hold the whole of the sign the Moon is in at the start.
    const a = from - 5, b = to + 5, into = passes(moon, segs.map((s) => s.start), a, b, 0.5);
    const hits = SEEN.flatMap((body) => MAJOR.flatMap((type) => { const g = ANGLE[type]; return passes((jd) => mod(moon(jd) - sky.motion(body, jd).lon), g % 180 ? [g, 360 - g] : [g], a, b, 0.5).map((h) => ({ jd: h.jd, body, type })); })).sort((x, y) => x.jd - y.jd);
    for (let i = 1; i < into.length; i++) {
      const start = into[i - 1].jd, end = into[i].jd, last = hits.filter((h) => h.jd >= start && h.jd < end).at(-1), v = last?.jd ?? start;
      const enters = segs[indexAt(mod(into[i].target + 1e-6), segs)].sign, leaves = segs[indexAt(mod(into[i].target - 1e-6), segs)].sign;
      if (end > from && v < to) out.voids.push({ from: v, to: end, leaves, enters, ...(last ? { last: { body: last.body, type: last.type as AspectId } } : {}) });
    }
  }
  return out;
}

/** One house for each year of life. The last birthday that counts is the last solar return. */
export function profection(chart: Chart, zodiac: Zodiac, at: number, birthdays: number[]) {
  if (!chart.cusps.length) return undefined;
  const past = birthdays.filter((j) => j <= at + 1e-6), age = past.length, n = chart.cusps.length, start = past.at(-1) ?? chart.jd, end = birthdays.find((j) => j > at + 1e-6);
  const month = end ? Math.min(11, Math.floor((at - start) / (end - start) * 12)) : 0, sign = (h: number): SignId => zodiac.segments[indexAt(chart.cusps[h], zodiac.segments)].sign;
  const h = age % n, k = (h + month) % n;
  return { age, house: h + 1, sign: sign(h), monthHouse: k + 1, monthSign: sign(k), start, end };
}

export function crossAspects(a: Point[], b: Point[], set: AspectSet): CrossAspect[] {
  const node = (id: PointId) => id === "node" || id === "southnode", out: CrossAspect[] = [];
  for (const p of a) for (const q of b) for (const r of set.rules) {
    if (!r.on) continue;
    const orb = Math.abs(separation(p.lon, q.lon) - r.angle);
    if (orb <= (node(p.id) || node(q.id) ? Math.min(r.orb, set.nodeOrb) : r.orb)) out.push({ a: p.id, b: q.id, type: r.id, orb });
  }
  return out.sort((x, y) => x.orb - y.orb);
}
/** Halfway between two longitudes, the short way round. */
export const midpoint = (a: number, b: number) => mod(a + norm180(b - a) / 2);

export type Pair = { a: Chart; b: Chart; between: CrossAspect[]; composite: Chart; /** Needs both birth times. */ davison?: Chart; davisonPlace: { lat: number; lon: number } };
/** Both charts use the first person's zodiac, houses, viewpoint and nodes, or they couldn't be compared. */
export function pair(swe: Swe, one: ChartInput, two: ChartInput, set: AspectSet): Pair {
  const a = computeChart(swe, one, set), b = computeChart(swe, { ...two, zodiac: one.zodiac, houses: one.houses, observer: one.observer, nodes: one.nodes }, set);
  // Someone with no birth time has no angles, so neither does the pair. Their Moon could be anywhere along its day, so it makes no aspects here.
  const timed = !one.unknownTime && !two.unknownTime, moonless = (l: Point[], i: ChartInput) => i.unknownTime ? l.filter((p) => p.id !== "moon") : l;
  const points = a.points.flatMap((p): Point[] => { const q = b.points.find((x) => x.id === p.id); return q ? [{ id: p.id, lon: midpoint(p.lon, q.lon), decl: (p.decl + q.decl) / 2, retro: false }] : []; }), firm = timed ? points : points.filter((p) => p.id !== "moon");
  // The Descendant and lower Midheaven are kept opposite, whichever way round their own midpoints fell.
  if (timed) for (const [x, y] of [["asc", "ds"], ["mc", "ic"]]) { const p = points.find((q) => q.id === x)!, q = points.find((r) => r.id === y)!; q.lon = mod(p.lon + 180); }
  const cusps = !timed ? [] : cuspsFor(one.houses, points.find((p) => p.id === "asc")!.lon, a.cusps.map((c, i) => midpoint(c, b.cusps[i] ?? c)), one.zodiac.segments);
  const composite: Chart = { jd: (a.jd + b.jd) / 2, points, cusps, zero: a.zero, housesFellBack: false, aspects: findAspects(firm, firm, set), parallels: findParallels(firm, set.declinationOrb) };
  const lat = (one.lat + two.lat) / 2, lon = norm180(one.lon + norm180(two.lon - one.lon) / 2);
  return { a, b, between: crossAspects(moonless(a.points, one), moonless(b.points, two), set), composite, ...(timed ? { davison: chartAt(swe, (a.jd + b.jd) / 2, { ...one, lat, lon }, set) } : {}), davisonPlace: { lat, lon } };
}
