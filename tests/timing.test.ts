import { beforeAll, describe, expect, it } from "vitest";
import * as Ast from "astronomy-engine";
import initSwe3 from "swe3wasm";
import { ANGLE, DEFAULT_ASPECTS, MAJOR } from "@/engine/aspects";
import { chartAt, computeChart, houseOf, julianDay } from "@/engine/chart";
import { Progression, YEAR } from "@/engine/progress";
import { Sky, type Swe } from "@/engine/swe";
import { findReturns, midpoint, moonEvents, pair, profection } from "@/engine/timing";
import { findTransits } from "@/engine/transits";
import type { BodyId, ChartInput, HouseSystem, OwnOrbs, Zodiac } from "@/engine/types";
import { SIGNS13, ZODIACS, indexAt, mod, norm180 } from "@/engine/zodiac";

let swe: Swe;
beforeAll(async () => { swe = await initSwe3(); });
const UNEVEN: Zodiac = { id: "uneven", name: "Uneven", version: 1, fiducial: { kind: "star", star: "Sheratan", at: 3 }, segments: SIGNS13.map((sign, i) => ({ sign, start: [0, 20, 55, 85, 110, 140, 187, 205, 220, 240, 270, 300, 320][i] })) };
const TROPICAL = ZODIACS.find((z) => z.id === "tropical")!, MIN = 1 / 1440;
const input = (over: Partial<ChartInput> = {}): ChartInput => ({ date: "1990-07-15", time: "08:20", offset: -10800, lat: -23.55, lon: -46.63, zodiac: UNEVEN, houses: "equal", observer: "geocentric", nodes: "true", ...over });
const jd = (s: string) => Date.parse(s) / 86400e3 + 2440587.5;

describe("Moon events", () => {
  it("agree with a second program on Moon phases, to a minute", () => {
    const from = jd("2026-01-01T00:00Z"), got = moonEvents(swe, UNEVEN, from, from + 366, { phases: true }).phases;
    let q = Ast.SearchMoonQuarter(new Date("2026-01-01T00:00Z")); const names = ["new", "first quarter", "full", "last quarter"];
    for (const p of got) { expect(p.phase).toBe(names[q.quarter]); expect(Math.abs(p.jd - jd(q.time.date.toISOString()))).toBeLessThan(MIN); q = Ast.NextMoonQuarter(q); }
    expect(got.length).toBeGreaterThan(48);
  });
  it("agree with published eclipses", () => {
    const e = moonEvents(swe, TROPICAL, jd("2026-01-01T00:00Z"), jd("2027-01-01T00:00Z"), { eclipses: true }).eclipses;
    const want = [["sun", "annular", "2026-02-17T12:12Z"], ["moon", "total", "2026-03-03T11:34Z"], ["sun", "total", "2026-08-12T17:46Z"], ["moon", "partial", "2026-08-28T04:13Z"]] as const;
    expect(e.map((x) => [x.of, x.type])).toEqual(want.map((w) => [w[0], w[1]]));
    want.forEach((w, i) => expect(Math.abs(e[i].jd - jd(w[2]))).toBeLessThan(2 * MIN));
  });
  it("void of course: nothing exact inside, the last aspect at the start, the sign's edge at the end", () => {
    for (const zodiac of [UNEVEN, TROPICAL]) {
      const from = jd("2027-01-01T00:00Z"), to = from + 60, voids = moonEvents(swe, zodiac, from, to, { voids: true }).voids, sky = new Sky(swe, zodiac, 0, 0, "geocentric", "true");
      const moon = (t: number) => sky.motion("moon", t).lon, others: BodyId[] = ["sun", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
      const off = (t: number, b: BodyId, a: number) => Math.abs(norm180(moon(t) - sky.motion(b, t).lon)) - a;
      expect(voids.length).toBeGreaterThanOrEqual(Math.floor(60 / 27.4 * zodiac.segments.length) - 1);
      for (const v of voids) {
        const sign = (t: number) => zodiac.segments[indexAt(moon(t), zodiac.segments)].sign;
        expect(sign(v.to - MIN)).toBe(v.leaves); expect(sign(v.to + MIN)).toBe(v.enters);
        if (v.last) expect(Math.abs(off(v.from, v.last.body, ANGLE[v.last.type]))).toBeLessThan(0.001); else expect(sign(v.from - MIN)).not.toBe(v.leaves);
        for (let t = v.from + 2 * MIN; t + 0.01 < v.to; t += 0.01) for (const b of others) for (const type of MAJOR) {
          const g = ANGLE[type]; if (g === 0 || g === 180) { const d = (x: number) => norm180(moon(x) - sky.motion(b, x).lon - g), p = d(t), n = d(t + 0.01); expect(p < 0 && n >= 0 && p > -5).toBe(false); } else expect(Math.sign(off(t, b, g))).toBe(Math.sign(off(t + 0.01, b, g)));
        }
      }
    }
  });
});
describe("returns", () => {
  it("bring the planet back to the same place, once a cycle", () => {
    const i = input(), birth = julianDay(swe, i.date, i.time, i.offset), sky = new Sky(swe, i.zodiac, i.lat, i.lon, i.observer, i.nodes);
    for (const [body, years, count] of [["sun", 10, 10], ["moon", 1, 13], ["saturn", 31, 1]] as const) {
      const lon = sky.motion(body, birth).lon, r = findReturns(sky, body, lon, birth + 5, birth + 5 + years * 365.25);
      expect(r.length).toBeGreaterThanOrEqual(count); for (const x of r) expect(Math.abs(norm180(sky.motion(body, x.jd).lon - lon)) * 3600).toBeLessThan(0.6);
    }
  });
  it("match the engine's own Sun and Moon crossings in the tropical zodiac", () => {
    const i = input({ zodiac: TROPICAL }), birth = julianDay(swe, i.date, i.time, i.offset), sky = new Sky(swe, TROPICAL, 0, 0, "geocentric", "true");
    const s = sky.motion("sun", birth).lon, m = sky.motion("moon", birth).lon;
    expect(Math.abs(findReturns(sky, "sun", s, birth + 100, birth + 400)[0].jd - swe.solcross_ut(s, birth + 100, swe.SEFLG_SWIEPH).retval) * 86400).toBeLessThan(2);
    expect(Math.abs(findReturns(sky, "moon", m, birth + 5, birth + 30)[0].jd - swe.mooncross_ut(m, birth + 5, swe.SEFLG_SWIEPH).retval) * 86400).toBeLessThan(2);
  });
  it("a sidereal solar return falls later than a tropical one, by the drift of the equinox", () => {
    const at = (zodiac: Zodiac) => { const i = input({ zodiac }), b = julianDay(swe, i.date, i.time, i.offset), sky = new Sky(swe, zodiac, 0, 0, "geocentric", "true"); return findReturns(sky, "sun", sky.motion("sun", b).lon, b + 36 * 365.25 - 10, b + 36 * 365.25 + 10)[0].jd; };
    expect(at(UNEVEN) - at(TROPICAL)).toBeGreaterThan(0.45); expect(at(UNEVEN) - at(TROPICAL)).toBeLessThan(0.58); // 36 years of 50.3 arcseconds
  });
});
describe("progressions", () => {
  const birthOf = (i: ChartInput) => julianDay(swe, i.date, i.time, i.offset);
  it("are the sky one day later for each year of life", () => {
    const i = input(), b = birthOf(i), sky = new Sky(swe, i.zodiac, i.lat, i.lon, i.observer, i.nodes), p = new Progression(sky, b), at = b + 30 * YEAR;
    const got = p.points(["sun", "moon", "mars"], "progressed", at), want = chartAt(swe, b + 30, i, DEFAULT_ASPECTS).points;
    for (const g of got) expect(g.lon).toBeCloseTo(want.find((w) => w.id === g.id)!.lon, 6);
  });
  it("start from the birth chart, angles included", () => {
    const i = input({ houses: "placidus" }), b = birthOf(i), c = computeChart(swe, i, DEFAULT_ASPECTS), sky = new Sky(swe, i.zodiac, i.lat, i.lon, i.observer, i.nodes), p = new Progression(sky, b);
    for (const layer of ["progressed", "arc"] as const) for (const g of p.points(["sun", "asc", "mc", "ds", "ic"], layer, b)) expect(Math.abs(norm180(g.lon - c.points.find((w) => w.id === g.id)!.lon))).toBeLessThan(0.01);
    p.cusps(b, "placidus").forEach((x, k) => expect(Math.abs(norm180(x - c.cusps[k]))).toBeLessThan(0.01));
  });
  it("solar arcs move every point by the same amount", () => {
    const i = input(), b = birthOf(i), sky = new Sky(swe, i.zodiac, i.lat, i.lon, i.observer, i.nodes), p = new Progression(sky, b), at = b + 40 * YEAR, arc = p.arc(at);
    expect(arc).toBeGreaterThan(37); expect(arc).toBeLessThan(42);
    for (const g of p.points(["sun", "saturn", "mc"], "arc", at)) expect(mod(g.lon - p.birthLon(g.id))).toBeCloseTo(arc, 9);
    expect(p.points(["sun"], "arc", at)[0].lon).toBeCloseTo(p.points(["sun"], "progressed", at)[0].lon, 6);
  });
  it("share the timeline with transits, with every hit exact", () => {
    const i = input(), b = birthOf(i), c = computeChart(swe, i, DEFAULT_ASPECTS), from = b + 30 * YEAR, targets = c.points.filter((p) => !["ds", "ic", "southnode"].includes(p.id)).map((p) => ({ id: p.id, lon: p.lon })), t0 = performance.now();
    const r = findTransits(swe, { from, to: from + 1826, bodies: ["saturn"], types: MAJOR, orb: 1, targets, cusps: c.cusps, zodiac: i.zodiac, lat: i.lat, lon: i.lon, observer: i.observer, birth: b, progressed: ["sun", "moon", "mercury", "asc", "mc"], arc: ["sun", "saturn", "asc", "mc"] });
    expect(performance.now() - t0).toBeLessThan(5000);
    const p = new Progression(new Sky(swe, i.zodiac, i.lat, i.lon, i.observer, i.nodes), b); let n = 0;
    for (const x of r.bars) if (x.layer !== "transit") for (const e of x.exact) { n++; const t = targets.find((q) => q.id === x.target)!.lon; expect(Math.abs(Math.abs(norm180(p.points([x.body], x.layer as "arc", e)[0].lon - t)) - ANGLE[x.type])).toBeLessThan(1 / 3600); }
    expect(n).toBeGreaterThan(10); expect(new Set(r.bars.map((x) => x.layer)).size).toBe(3);
    expect(r.ingresses.some((g) => g.layer === "progressed" && g.kind === "sign")).toBe(true);
  });
  it("profections move one house a year", () => {
    const i = input(), c = computeChart(swe, i, DEFAULT_ASPECTS), sky = new Sky(swe, i.zodiac, i.lat, i.lon, i.observer, i.nodes), days = findReturns(sky, "sun", c.points[0].lon, c.jd + 10, c.jd + 15 * 366).map((x) => x.jd);
    expect(profection(c, i.zodiac, c.jd + 100, days)).toMatchObject({ age: 0, house: 1 });
    expect(profection(c, i.zodiac, c.jd + 13.55 * 365.25, days)).toMatchObject({ age: 13, house: 2, monthHouse: 8 });
  });
});
describe("two people", () => {
  it("composite points lie halfway, the short way round", () => { expect(midpoint(350, 20)).toBeCloseTo(5); expect(midpoint(20, 350)).toBeCloseTo(5); expect(midpoint(100, 200)).toBeCloseTo(150); });
  it("someone paired with themselves gets their own chart back", () => {
    const i = input({ houses: "placidus" }), r = pair(swe, i, i, DEFAULT_ASPECTS);
    for (const kind of ["composite", "davison"] as const) r[kind]!.points.forEach((p, k) => expect(Math.abs(norm180(p.lon - r.a.points[k].lon)), `${kind} ${p.id}`).toBeLessThan(0.02));
    r.composite.cusps.forEach((x, k) => expect(x).toBeCloseTo(r.a.cusps[k], 6)); expect(r.between.filter((x) => x.a === x.b && x.type === "conjunction").length).toBe(17);
  });
  it("the Davison chart sits halfway in time and place, across the date line too", () => {
    const r = pair(swe, input({ lat: 10, lon: 170 }), input({ date: "2000-01-01", lat: 20, lon: -170 }), DEFAULT_ASPECTS);
    expect(r.davison!.jd).toBeCloseTo((r.a.jd + r.b.jd) / 2, 9); expect(r.davisonPlace.lat).toBe(15); expect(Math.abs(r.davisonPlace.lon)).toBe(180);
  });
});
describe("house systems", () => {
  it("all start at the Ascendant, or at the Midheaven, and go once round", () => {
    for (const houses of ["equal", "whole", "placidus", "koch", "porphyry", "regiomontanus", "campanus", "alcabitius", "topocentric", "morinus", "equal-mc"] as HouseSystem[]) {
      const c = computeChart(swe, input({ houses }), DEFAULT_ASPECTS), lon = (id: string) => c.points.find((p) => p.id === id)!.lon; expect(c.housesFellBack).toBe(false);
      const widths = c.cusps.map((x, k) => mod(c.cusps[(k + 1) % c.cusps.length] - x)); expect(widths.reduce((a, b) => a + b, 0)).toBeCloseTo(360, 6);
      if (houses === "equal-mc") expect(c.cusps[9]).toBeCloseTo(lon("mc"), 6); else if (houses !== "whole" && houses !== "morinus") expect(c.cusps[0]).toBeCloseTo(lon("asc"), 6);
      if (!["equal", "whole", "morinus", "equal-mc"].includes(houses)) expect(c.cusps[9]).toBeCloseTo(lon("mc"), 6);
    }
    expect(computeChart(swe, input({ houses: "koch", lat: 75 }), DEFAULT_ASPECTS).housesFellBack).toBe(true);
  });
});

describe("no birth time", () => {
  const unknown = (over: Partial<ChartInput> = {}) => input({ time: "12:00", unknownTime: true, ...over });
  it("leaves out angles and houses, and gives each point's range over the day", () => {
    const c = computeChart(swe, unknown(), DEFAULT_ASPECTS), noon = computeChart(swe, input({ time: "12:00" }), DEFAULT_ASPECTS);
    expect(c.cusps).toEqual([]); expect(c.points.some((p) => ["asc", "ds", "mc", "ic"].includes(p.id))).toBe(false); expect(houseOf(10, c.cusps)).toBeUndefined();
    for (const p of c.points) expect(p.lon).toBeCloseTo(noon.points.find((q) => q.id === p.id)!.lon, 9);
    const moon = c.day!.find((d) => d.id === "moon")!, edge = (date: string, time: string) => computeChart(swe, input({ date, time }), DEFAULT_ASPECTS).points.find((p) => p.id === "moon")!.lon;
    expect(moon.from).toBeCloseTo(edge("1990-07-15", "00:00"), 6); expect(moon.to).toBeCloseTo(edge("1990-07-16", "00:00"), 6);
  });
  it("shows only aspects that hold at every hour, and says closing or opening only when that is sure", () => {
    let unsure = 0;
    for (const date of ["1990-07-15", "2001-02-03", "2010-11-20", "1975-05-05"]) {
      const c = computeChart(swe, unknown({ date }), DEFAULT_ASPECTS), hours = Array.from({ length: 24 }, (_, h) => computeChart(swe, input({ date, time: `${String(h).padStart(2, "0")}:30` }), DEFAULT_ASPECTS));
      expect(c.aspects.length).toBeGreaterThan(3);
      for (const a of c.aspects) { const l = hours.map((h) => h.aspects.find((x) => x.a === a.a && x.b === a.b && x.type === a.type)); expect(l.every(Boolean), `${date} ${a.a} ${a.type} ${a.b}`).toBe(true);
        if (a.a === "node" && a.b === "southnode") continue; if (a.applying === undefined) unsure++; else expect(l.every((x) => x!.applying === a.applying), `${date} ${a.a} ${a.type} ${a.b}`).toBe(true); }
      for (const a of c.parallels) expect(hours.every((h) => h.parallels.some((x) => x.a === a.a && x.b === a.b && x.type === a.type))).toBe(true);
    }
    expect(unsure).toBeGreaterThan(0);
  });
  it("two people: no angles, no Moon aspects for the one without a time, and no Davison chart", () => {
    for (const [one, two] of [[unknown(), input({ date: "2000-01-01" })], [input({ date: "2000-01-01" }), unknown()]]) {
      const r = pair(swe, one, two, DEFAULT_ASPECTS), side = one.unknownTime ? "a" : "b";
      expect(r.davison).toBeUndefined(); expect(r.composite.cusps).toEqual([]); expect(r.composite.points.some((p) => p.id === "asc")).toBe(false); expect(r.between.length).toBeGreaterThan(0);
      expect(r.between.some((x) => x[side] === "moon" || x[side] === "asc")).toBe(false); expect(r.composite.aspects.some((x) => x.a === "moon" || x.b === "moon")).toBe(false);
    }
  });
  it("has no profected house", () => { const i = unknown(); expect(profection(computeChart(swe, i, DEFAULT_ASPECTS), i.zodiac, jd("2020-01-01T00:00Z"), [])).toBeUndefined(); });
});
describe("orbs for one planet", () => {
  const natal = () => computeChart(swe, input(), DEFAULT_ASPECTS), from = jd("2026-01-01T00:00Z");
  const run = (own?: OwnOrbs[]) => { const i = input(), n = natal(); return findTransits(swe, { from, to: from + 365, birth: n.jd, progressed: ["sun", "moon"], bodies: ["mars", "saturn"], types: MAJOR, orb: 1, targets: n.points.map((p) => ({ id: p.id, lon: p.lon })), cusps: n.cusps, zodiac: i.zodiac, lat: i.lat, lon: i.lon, observer: i.observer, own }).bars; };
  const key = (b: { id: string }) => b.id;
  it("change that planet and nothing else", () => {
    const plain = run(), own = run([{ layer: "transit", body: "saturn", orbs: [{ id: "square", orb: 3 }, { id: "quincunx", orb: 2 }, { id: "semisextile", orb: 2 }] }]);
    expect(own.filter((b) => b.body !== "saturn").map(key)).toEqual(plain.filter((b) => b.body !== "saturn").map(key));
    const saturn = own.filter((b) => b.body === "saturn"); expect(saturn.every((b) => ["square", "quincunx", "semisextile"].includes(b.type))).toBe(true); expect(saturn.some((b) => b.type !== "square")).toBe(true);
    for (const b of saturn) expect(b.closest.orb).toBeLessThanOrEqual(b.type === "square" ? 3 : 2);
    for (const b of plain.filter((x) => x.body === "saturn" && x.type === "square")) { const wide = saturn.find((x) => x.target === b.target && x.type === "square" && x.enter <= b.enter && x.leave >= b.leave); expect(wide, b.id).toBeTruthy(); }
  });
  it("a rule for a whole layer gives way to one for a planet in it", () => {
    const own = run([{ layer: "progressed", orbs: [{ id: "trine", orb: 1 }] }, { layer: "progressed", body: "moon", orbs: [{ id: "sextile", orb: 1 }] }]).filter((b) => b.layer === "progressed");
    expect(own.length).toBeGreaterThan(0); expect(own.every((b) => b.type === (b.body === "moon" ? "sextile" : "trine"))).toBe(true);
  });
});

describe("progressions against another program", () => {
  // Worked out with immanuel 1.9.0 (Python), progressed Midheaven by solar arc, for an invented birth.
  it("agree to a tenth of an arcminute", () => {
    const i = input({ date: "2000-01-01", time: "12:00", offset: -18000, lat: 40.7128, lon: -74.006, zodiac: TROPICAL }), c = computeChart(swe, i, DEFAULT_ASPECTS), at = 2461403.5;
    const want = { sun: 308.0662, moon: 222.1979, mercury: 316.7826, venus: 274.7525, mars: 349.0046, jupiter: 27.5277, saturn: 40.5427, asc: 61.4582, mc: 308.2028 } as const;
    const got = new Progression(new Sky(swe, TROPICAL, i.lat, i.lon, "geocentric", "true"), c.jd).points(Object.keys(want) as (keyof typeof want)[], "progressed", at);
    for (const p of got) expect(Math.abs(norm180(p.lon - want[p.id as keyof typeof want])) * 60, p.id).toBeLessThan(0.1);
  });
});
