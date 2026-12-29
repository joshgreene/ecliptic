import { beforeAll, describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import initSwe3 from "swe3wasm";
import { computeChart, houseOf, julianDay } from "@/engine/chart";
import { DEFAULT_ASPECTS, ANGLE } from "@/engine/aspects";
import { findTransits } from "@/engine/transits";
import { Sky, type Swe } from "@/engine/swe";
import { SIGNS13, ZODIACS, checkSegments, mod, nearBoundary, norm180, place, widthOf } from "@/engine/zodiac";
import type { AspectId, BodyId, ChartInput, PointId, TransitQuery, Zodiac } from "@/engine/types";

let swe: Swe;
beforeAll(async () => { swe = await initSwe3(); });
// An invented table, uneven on purpose.
const UNEVEN: Zodiac = { id: "uneven", name: "Uneven", version: 1, fiducial: { kind: "star", star: "Sheratan", at: 3 }, segments: SIGNS13.map((sign, i) => ({ sign, start: [0, 20, 55, 85, 110, 140, 187, 205, 220, 240, 270, 300, 320][i] })) };
const z = (id: string) => id === "uneven" ? UNEVEN : ZODIACS.find((x) => x.id === id)!;
const base = (over: Partial<ChartInput> = {}): ChartInput => ({ date: "2027-01-01", time: "12:00", offset: 0, lat: 51.4779, lon: 0, zodiac: z("uneven"), houses: "equal", observer: "topocentric", nodes: "true", ...over });

describe("zodiac", () => {
  it("has valid built-in tables", () => { for (const x of [...ZODIACS, UNEVEN]) expect(checkSegments(x.segments), x.id).toBeNull(); });
  it("counts degrees inside wide signs past 30", () => expect(place(140 + 45.5, z("uneven").segments)).toMatchObject({ sign: "virgo", deg: 45, min: 30 }));
  it("places a longitude before the first start in the last sign", () => expect(place(10, z("iau").segments).sign).toBe("pisces"));
  it("flags positions close to a boundary on both sides", () => {
    const s = z("uneven").segments;
    expect(nearBoundary(20.4, s)).toMatchObject({ sign: "aries" });
    expect(nearBoundary(19.6, s)).toMatchObject({ sign: "taurus" });
    expect(nearBoundary(30, s)).toBeUndefined();
  });
  it("rejects a table that is out of order", () => {
    const s = structuredClone(z("uneven").segments); s[3].start = 120;
    expect(checkSegments(s)).toMatch(/out of order/);
  });
  it("matches published constellation widths on the ecliptic", () => {
    const s = z("iau").segments, w = (n: string) => widthOf(s, s.findIndex((x) => x.sign === n));
    expect(w("scorpio")).toBeCloseTo(6.59, 1); expect(w("ophiuchus")).toBeCloseTo(18.6, 1); expect(w("virgo")).toBeCloseTo(43.96, 1);
  });
});

describe("charts", () => {
  it("reproduces the engine's published example", () => {
    const c = computeChart(swe, base({ date: "2026-12-11", lat: 47.3769, lon: 8.5417, zodiac: z("tropical"), houses: "placidus", observer: "geocentric" }), DEFAULT_ASPECTS);
    expect(c.points.find((p) => p.id === "moon")!.lon).toBeCloseTo(286.196748, 5);
    expect(c.points.find((p) => p.id === "asc")!.lon).toBeCloseTo(357.445643, 5);
    expect(c.cusps[9]).toBeCloseTo(268.862299, 5);
  });
  it("matches a published chart in tropical and Lahiri (30 April 2017, noon, New York)", () => {
    const at = (id: string) => { const q = z(id), c = computeChart(swe, base({ date: "2017-04-30", offset: -4 * 3600, lat: 40.71, lon: -74.01, zodiac: q }), DEFAULT_ASPECTS); return place(c.points[0].lon, q.segments); };
    // Published as 10 Taurus 29 and 16 Aries 23, with rounding.
    expect(at("tropical").sign).toBe("taurus"); expect(Math.abs(at("tropical").deg * 60 + at("tropical").min - 629)).toBeLessThanOrEqual(1);
    expect(at("lahiri").sign).toBe("aries"); expect(Math.abs(at("lahiri").deg * 60 + at("lahiri").min - 983)).toBeLessThanOrEqual(1);
  });
  it("gives whole sign houses over 13 unequal signs", () => {
    const c = computeChart(swe, base({ houses: "whole" }), DEFAULT_ASPECTS);
    expect(c.cusps).toHaveLength(13);
    expect(houseOf(c.points.find((p) => p.id === "asc")!.lon, c.cusps)).toBe(1);
  });
  it("uses the offset it is given", () => expect(julianDay(swe, "2000-01-01", "13:00", 3600)).toBeCloseTo(julianDay(swe, "2000-01-01", "12:00", 0), 9));
  it("refuses incomplete dates", () => expect(() => julianDay(swe, "", "12:00", 0)).toThrow());
});

describe("transits", () => {
  const from = 2461500.5, to = from + 400;
  const q = (over: Partial<TransitQuery> = {}): TransitQuery => ({ from, to, orb: 1, zodiac: z("uneven"), lat: 51.4779, lon: 0, observer: "topocentric", bodies: ["sun", "mercury", "venus", "mars", "jupiter", "saturn", "pluto"], types: ["conjunction", "square", "trine", "opposition"], targets: [{ id: "sun", lon: 33.3 }, { id: "moon", lon: 210.7 }, { id: "asc", lon: 359.9 }], cusps: Array.from({ length: 12 }, (_, i) => mod(15 + i * 30)), ...over });

  // Every body is stepped every 2 hours, without any of the search's shortcuts.
  const path = new Map<string, number[]>();
  const brute = (query: TransitQuery, body: BodyId, target: number, type: AspectId, step: number) => {
    const key = `${body} ${query.to} ${step}`;
    if (!path.has(key)) { const sky = new Sky(swe, query.zodiac, query.lat, query.lon, query.observer, "true"), l: number[] = []; for (let t = query.from; t <= query.to; t += step) l.push(sky.motion(body, t).lon); path.set(key, l); }
    let inside = 0, hits = 0;
    const ats = ANGLE[type] % 180 ? [target + ANGLE[type], target - ANGLE[type]] : [target + ANGLE[type]];
    for (const at of ats) { let was: number | undefined;
      for (const l of path.get(key)!) { const d = norm180(l - at);
        if (Math.abs(d) <= query.orb) inside += step;
        if (was !== undefined && Math.abs(d) < 90 && Math.abs(was) < 90 && (d < 0) !== (was < 0)) hits++;
        was = d; } }
    return { inside, hits };
  };
  it("finds the same hits and the same time in orb as brute force", () => {
    const query = q(), r = findTransits(swe, query);
    for (const body of ["sun", "mercury", "mars", "saturn"] as BodyId[]) for (const t of query.targets) for (const type of query.types) {
      const b = brute(query, body, t.lon, type, 1 / 12), mine = r.bars.filter((x) => x.body === body && x.target === t.id && x.type === type);
      expect(mine.reduce((n, x) => n + x.exact.length, 0), `${body} ${type} ${t.id} hits`).toBe(b.hits);
      expect(Math.abs(mine.reduce((n, x) => n + Math.min(x.leave, to) - Math.max(x.enter, from), 0) - b.inside), `${body} ${type} ${t.id} days`).toBeLessThan(0.1 * Math.max(4, mine.length * 2));
    }
  });
  it("does the same for the Moon over a month", () => {
    const query = q({ bodies: ["moon"], to: from + 40 }), r = findTransits(swe, query);
    for (const t of query.targets) for (const type of query.types) {
      const b = brute(query, "moon", t.lon, type, 1 / 96);
      expect(r.bars.filter((x) => x.target === t.id && x.type === type).reduce((n, x) => n + x.exact.length, 0)).toBe(b.hits);
    }
  });
  it("puts every hit within an arcsecond", () => {
    const query = q(), r = findTransits(swe, query), sky = new Sky(swe, query.zodiac, query.lat, query.lon, query.observer, "true"); let n = 0;
    for (const b of r.bars) for (const e of b.exact) { n++; const t = query.targets.find((x) => x.id === b.target)!.lon;
      expect(Math.abs(Math.abs(norm180(sky.motion(b.body as BodyId, e).lon - t)) - ANGLE[b.type])).toBeLessThan(1 / 3600); }
    expect(n).toBeGreaterThan(20);
  });
  it("follows an aspect past the edges of the range", () => {
    const r = findTransits(swe, q({ to: from + 20 })), long = r.bars.filter((b) => b.enter < from);
    const sky = new Sky(swe, z("uneven"), 51.4779, 0, "topocentric", "true");
    for (const b of long) { const t = q().targets.find((x) => x.id === b.target)!.lon; expect(Math.abs(Math.abs(Math.abs(norm180(sky.motion(b.body as BodyId, b.enter).lon - t)) - ANGLE[b.type]) - 1)).toBeLessThan(0.001); }
  });
  it("uses the unequal signs for ingresses", () => {
    const r = findTransits(swe, q({ bodies: ["sun"] })), signs = r.ingresses.filter((i) => i.kind === "sign");
    expect(signs.map((s) => s.to)).toContain("ophiuchus");
    const at = (n: string) => signs.find((s) => s.to === n)!.jd;
    const days = at("sagittarius") - at("ophiuchus"); // 20 degrees, about 19.7 days
    expect(days).toBeGreaterThan(19); expect(days).toBeLessThan(20.5);
  });
  it("finds Mercury's stations", () => {
    const s = findTransits(swe, q({ bodies: ["mercury"] })).stations;
    expect(s.length).toBeGreaterThanOrEqual(6);
    s.slice(1).forEach((x, i) => expect(x.turns).not.toBe(s[i].turns));
  });
  it("is quick over a year", () => {
    const all: BodyId[] = ["sun", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "chiron"], ids: PointId[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "chiron", "asc", "mc", "node"];
    const t = performance.now(), r = findTransits(swe, q({ bodies: all, to: from + 365, targets: ids.map((id, i) => ({ id, lon: mod(i * 27.3 + 4) })) }));
    const ms = performance.now() - t; console.log(`a year of ${r.bars.length} transits: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(2000);
  });
});

// Real people's charts stay out of the repository. Point REFERENCE_CHARTS at a private JSON file to check against them.
const file = process.env.REFERENCE_CHARTS;
describe.skipIf(!file || !existsSync(file))("private reference charts", () => {
  it("agree to the printed minute", () => {
    for (const ref of JSON.parse(readFileSync(file!, "utf8"))) {
      const zod = ref.zodiac, c = computeChart(swe, base({ ...ref.input, zodiac: zod }), DEFAULT_ASPECTS);
      for (const [id, want] of Object.entries(ref.positions)) { const p = place(c.points.find((x) => x.id === id)!.lon, zod.segments); expect(`${id} ${p.sign} ${p.deg} ${p.min}`).toBe(`${id} ${want}`); }
      const near = (a: number, b: number) => Math.abs(a - b) <= 1.5; // each printed orb is cut to a whole minute
      const mine = c.aspects.map((a) => ({ k: `${[a.a, a.b].sort()} ${a.type}`, m: a.orb * 60, s: a.applying }));
      expect(mine.map((a) => a.k).sort()).toEqual(ref.aspects.map((a: any[]) => `${[a[0], a[1]].sort()} ${a[2]}`).sort());
      const off: string[] = [];
      for (const [a, b, type, min, dir] of ref.aspects) { const k = `${[a, b].sort()} ${type}`, m = mine.find((x) => x.k === k)!; if (!near(m.m, min)) off.push(`${k} orb ${m.m} vs ${min}`); if (min > 1 && m.s !== (dir === "A")) off.push(`${k} direction`); }
      expect(off).toEqual([]);
      expect(c.parallels.map((p) => `${[p.a, p.b].sort()} ${p.type}`).sort()).toEqual(ref.parallels.map((a: any[]) => `${[a[0], a[1]].sort()} ${a[2]}`).sort());
    }
  });
});
