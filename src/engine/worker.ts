/// <reference lib="webworker" />
import initSwe3 from "swe3wasm";
import { BODIES, computeChart } from "./chart";
import { Sky } from "./swe";
import { findTransits } from "./transits";
import type { AspectSet, BodyId, ChartInput, Point, TransitQuery, Zodiac } from "./types";

export type SkyQuery = { jd: number; zodiac: Zodiac; lat: number; lon: number; observer: ChartInput["observer"]; nodes: ChartInput["nodes"] };
export type Job =
  | { kind: "chart"; input: ChartInput; aspects: AspectSet }
  | { kind: "transits"; query: TransitQuery }
  | { kind: "sky"; query: SkyQuery };

const engine = initSwe3();
self.onmessage = async (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data;
  try {
    const swe = await engine;
    let result: unknown;
    if (job.kind === "chart") result = computeChart(swe, job.input, job.aspects);
    else if (job.kind === "transits") result = findTransits(swe, job.query);
    else {
      const q = job.query, sky = new Sky(swe, q.zodiac, q.lat, q.lon, q.observer, q.nodes);
      result = ([...BODIES, "node"] as BodyId[]).map((b): Point => { const p = sky.body(b, q.jd); return { id: b, lon: p.lon, decl: p.decl, retro: p.speed < 0 }; });
    }
    self.postMessage({ id, result });
  } catch (err) { self.postMessage({ id, error: err instanceof Error ? err.message : String(err) }); }
};
