// Trying other birth times: moving the clock, and testing a time against dates in someone's life.
import { ANGLE, separation } from "./aspects";
import { computeChart } from "./chart";
import { Progression } from "./progress";
import { Sky, type Swe } from "./swe";
import type { AspectId, AspectSet, BodyId, ChartInput, Layer, PointId } from "./types";

/** The same chart, some seconds earlier or later. The offset from UTC stays as it was. */
export function shifted(input: ChartInput, sec: number): ChartInput {
  const [y, m, d] = input.date.split("-").map(Number), [h, mi, s = 0] = input.time.split(":").map(Number), t = new Date(Date.UTC(2000, m - 1, d, h, mi, s)); t.setUTCFullYear(y, m - 1, d); t.setTime(t.getTime() + sec * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, "0"), { unknownTime, ...rest } = input;
  return { ...rest, date: `${p(t.getUTCFullYear(), 4)}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}`, time: `${p(t.getUTCHours())}:${p(t.getUTCMinutes())}${t.getUTCSeconds() ? `:${p(t.getUTCSeconds())}` : ""}` };
}
export type Contact = { layer: Layer; id: PointId; type: AspectId; to: PointId; orb: number };
const HARD: AspectId[] = ["conjunction", "square", "opposition"], SLOW: BodyId[] = ["mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "chiron"], TEN: BodyId[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"], AXES: PointId[] = ["asc", "mc"];
/** Close contacts with the Ascendant and Midheaven on each date, since those are what a birth time moves. Dates are taken at noon UTC. */
export function contacts(swe: Swe, input: ChartInput, aspects: AspectSet, days: number[]): Contact[][] {
  const chart = computeChart(swe, input, aspects), sky = new Sky(swe, input.zodiac, input.lat, input.lon, input.observer, input.nodes), p = new Progression(sky, chart.jd);
  const natal = (id: PointId) => chart.points.find((x) => x.id === id)!.lon;
  return days.map((jd) => {
    const out: Contact[] = [], look = (layer: Layer, id: PointId, lon: number, to: PointId) => { const d = separation(lon, natal(to)); for (const type of HARD) { const orb = Math.abs(d - ANGLE[type]); if (orb <= 1) out.push({ layer, id, type, to, orb }); } };
    for (const id of SLOW) { const lon = sky.body(id, jd).lon; for (const a of AXES) look("transit", id, lon, a); }
    for (const x of p.points(TEN, "arc", jd)) for (const a of AXES) look("arc", x.id, x.lon, a);
    for (const x of p.points(["sun", "moon"], "progressed", jd)) for (const a of AXES) look("progressed", x.id, x.lon, a);
    for (const layer of ["arc", "progressed"] as const) for (const x of p.points(AXES, layer, jd)) for (const to of TEN) look(layer, x.id, x.lon, to);
    return out.sort((a, b) => a.orb - b.orb);
  });
}
