/// <reference lib="webworker" />
import initSwe3 from "swe3wasm";
import { contacts, type Contact } from "./adjust";
import { chartAt, computeChart, julianDay } from "./chart";
import { Progression } from "./progress";
import { skyAt, spots, type SkyResult, type Spot } from "./space";
import { Sky, type Swe } from "./swe";
import { findReturns, moonEvents, pair, profection, type Pair } from "./timing";
import { findTransits } from "./transits";
import type { AspectSet, BodyId, Chart, ChartInput, MoonResult, Point, PointId, Return, TransitQuery, TransitResult, Zodiac } from "./types";

type Frame = Pick<ChartInput, "zodiac" | "lat" | "lon" | "observer" | "nodes">;
export type Place = { lat: number; lon: number };
/** Every calculation the screens can ask for, with what each one gives back. */
export type Jobs = {
  chart: [{ input: ChartInput; aspects: AspectSet }, Chart];
  chartAt: [{ jd: number; input: ChartInput; aspects: AspectSet }, Chart];
  transits: [{ query: TransitQuery }, TransitResult];
  positions: [{ days: number[]; bodies: BodyId[] } & Frame, Point[][]];
  moon: [{ zodiac: Zodiac; from: number; to: number; phases?: boolean; eclipses?: boolean; voids?: boolean }, MoonResult];
  life: [{ input: ChartInput; at: number; aspects: AspectSet; progressed: PointId[]; arc: PointId[] }, { progressed: Point[]; arc: Point[]; year?: { age: number; house: number; sign: string; monthHouse: number } }];
  returns: [{ input: ChartInput; body: BodyId; from: number; to: number; place: Place }, { returns: Return[]; lon: number }];
  sky: [{ jd: number; input: ChartInput; bodies: BodyId[]; day: number }, SkyResult];
  spots: [{ input: ChartInput; bodies: BodyId[]; stars: boolean }, { spots: Spot[]; gst: number; jd: number }];
  contacts: [{ input: ChartInput; aspects: AspectSet; days: number[] }, Contact[][]];
  pair: [{ one: ChartInput; two: ChartInput; aspects: AspectSet }, Pair];
};
export type Job = { [K in keyof Jobs]: { kind: K } & Jobs[K][0] }[keyof Jobs];
const skyOf = (swe: Swe, f: Frame) => new Sky(swe, f.zodiac, f.lat, f.lon, f.observer, f.nodes);

function work(swe: Swe, job: Job): unknown {
  switch (job.kind) {
    case "chart": return computeChart(swe, job.input, job.aspects);
    case "chartAt": return chartAt(swe, job.jd, job.input, job.aspects);
    case "transits": return findTransits(swe, job.query);
    case "positions": { const sky = skyOf(swe, job); return job.days.map((jd) => job.bodies.map((b): Point => { const p = sky.body(b, jd); return { id: b, lon: p.lon, decl: p.decl, retro: p.speed < 0 }; })); }
    case "moon": return moonEvents(swe, job.zodiac, job.from, job.to, job);
    case "life": {
      const chart = computeChart(swe, job.input, job.aspects), sky = skyOf(swe, job.input), p = new Progression(sky, chart.jd);
      const days = findReturns(sky, "sun", chart.points.find((q) => q.id === "sun")!.lon, chart.jd + 10, Math.max(chart.jd + 11, job.at + 370)).map((r) => r.jd);
      return { progressed: p.points(job.progressed, "progressed", job.at), arc: p.points(job.arc, "arc", job.at), year: profection(chart, job.input.zodiac, job.at, days) };
    }
    case "returns": {
      const birth = julianDay(swe, job.input.date, job.input.time, job.input.offset), lon = skyOf(swe, job.input).body(job.body, birth).lon;
      return { returns: findReturns(skyOf(swe, { ...job.input, ...job.place }), job.body, lon, Math.max(job.from, birth + 5), job.to), lon };
    }
    case "sky": return skyAt(swe, job.jd, job.input, job.bodies, job.day);
    case "spots": { const jd = julianDay(swe, job.input.date, job.input.time, job.input.offset); return { jd, ...spots(swe, jd, job.input, job.bodies, job.stars) }; }
    case "contacts": return contacts(swe, job.input, job.aspects, job.days);
    case "pair": return pair(swe, job.one, job.two, job.aspects);
  }
}
const engine = initSwe3();
// Tells the page which files the engine loaded, so they can be stored for use offline.
engine.then(() => self.postMessage({ files: [self.location.href, ...performance.getEntriesByType("resource").map((r) => r.name)] }), () => {});
self.onmessage = async (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data;
  try { self.postMessage({ id, result: work(await engine, job) }); } catch (err) { self.postMessage({ id, error: err instanceof Error ? err.message : String(err) }); }
};
