import { beforeAll, describe, expect, it } from "vitest";
import * as Ast from "astronomy-engine";
import { readFileSync } from "node:fs";
import initSwe3 from "swe3wasm";
import { ANGLES, distanceTo, horizon, lstOn, mapLines, parans, precession, skyAt, spots, tilt, toHorizon, turn, vec } from "@/engine/space";
import { STARS, STAR_IDS, isStar } from "@/engine/stars";
import type { Swe } from "@/engine/swe";
import type { BodyId, ChartInput } from "@/engine/types";
import { ZODIACS, mod, norm180 } from "@/engine/zodiac";

let swe: Swe;
beforeAll(async () => { swe = await initSwe3(); });
const jd = (s: string) => Date.parse(s) / 86400e3 + 2440587.5, date = (j: number) => new Date((j - 2440587.5) * 86400e3);
const input = (lat: number, lon: number): ChartInput => ({ date: "2000-01-01", time: "12:00", offset: 0, lat, lon, zodiac: ZODIACS[0], houses: "equal", observer: "topocentric", nodes: "true" });
const BODIES = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"] as const, name = (b: string) => (b[0].toUpperCase() + b.slice(1)) as Ast.Body;
const apart = (a: { az: number; alt: number }, b: { az: number; alt: number }) => { const u = vec(a.az, a.alt), v = vec(b.az, b.alt); return Math.acos(Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])) * 180 / Math.PI; };
// Ten dates and places, spread over the years people chart.
const TEN: [string, number, number][] = [["1905-03-14T06:20Z", 48.4, 10], ["1931-11-02T23:10Z", 40.7, -74], ["1950-07-21T14:00Z", -33.9, 151.2], ["1969-07-20T20:17Z", 28.6, -80.6], ["1984-02-29T03:33Z", 64.1, -21.9], ["1999-08-11T11:03Z", 45, 25], ["2012-06-06T01:30Z", 21.3, -157.8], ["2024-04-08T18:18Z", 23.2, -106.4], ["2027-08-02T10:07Z", 25.5, 33.2], ["2050-12-31T12:00Z", -54.8, -68.3]];

describe("the sky over a place", () => {
  it("puts the Sun, Moon and planets where a second program does, on ten dates", () => {
    let worst = 0;
    for (const [t, lat, lon] of TEN) {
      const j = jd(t), r = skyAt(swe, j, input(lat, lon), [...BODIES], Math.floor(j - 0.5) + 0.5), o = new Ast.Observer(lat, lon, 0);
      for (const b of r.bodies) { const e = Ast.Equator(name(b.id), date(j), o, true, true), h = Ast.Horizon(date(j), o, e.ra, e.dec); const d = apart(b, { az: h.azimuth, alt: h.altitude }); worst = Math.max(worst, d); expect(d, `${b.id} ${t}`).toBeLessThan(0.03); }
    }
    console.log(`largest difference ${(worst * 60).toFixed(2)} arcminutes`);
  });
  it("puts the drawn stars where the Swiss Ephemeris does", () => {
    const { stars } = JSON.parse(readFileSync("public/sky.json", "utf8")) as { stars: [number, number, number, string?][] };
    for (const [t, lat, lon] of TEN) { const j = jd(t), r = skyAt(swe, j, input(lat, lon), [], j), here = horizon(mod(swe.sidtime(j) * 15 + lon), lat);
      for (const n of ["Regulus", "Spica", "Antares", "Aldebaran", "Vega", "Fomalhaut"]) { const s = stars.find((x) => x[3] === n)!, e = swe.fixstar2_ut(n, j, swe.SEFLG_SWIEPH | swe.SEFLG_EQUATORIAL).xx; expect(apart(toHorizon(turn(r.stars, vec(s[0], s[1]))), toHorizon(turn(here, vec(e[0], e[1])))), `${n} ${t}`).toBeLessThan(0.03); } }
  });
  it("knows every listed star", () => { for (const id of STAR_IDS) expect(swe.fixstar2_ut(STARS[id], 2451545, swe.SEFLG_SWIEPH).retflag, id).toBeGreaterThanOrEqual(0); });
  it("gives rising and setting times that agree with a second program to a minute", () => {
    for (const [t, lat, lon] of TEN.filter((x) => Math.abs(x[1]) < 60)) { const day = Math.floor(jd(t) - 0.5) + 0.5, r = skyAt(swe, day, input(lat, lon), ["sun", "mars", "jupiter"], day), o = new Ast.Observer(lat, lon, 0);
      for (const b of r.bodies) for (const [k, dir] of [["rise", 1], ["set", -1]] as const) { const e = Ast.SearchRiseSet(name(b.id), o, dir, date(day), 1.001); expect(!!e).toBe(!!b.times[k]); if (e) expect(Math.abs(jd(e.date.toISOString()) - b.times[k]!) * 1440, `${b.id} ${k} ${t}`).toBeLessThan(1); } }
  });
});
describe("the map", () => {
  it("each line runs through places where that planet really is on that angle", () => {
    for (const [t] of TEN) { const j = jd(t), s = spots(swe, j, input(0, 0), [...BODIES], false);
      for (const l of mapLines(s.spots, s.gst, 7)) for (const [lon, lat] of l.points) { if (Math.abs(lat) > 85) continue;
        // The second program, from the Earth's centre.
        const g = Ast.GeoVector(name(l.id), date(j), true), q = Ast.EquatorFromVector(Ast.RotateVector(Ast.Rotation_EQJ_EQD(date(j)), g)), lst = mod(Ast.SiderealTime(date(j)) * 15 + lon), p = toHorizon(turn(horizon(lst, lat), vec(q.ra * 15, q.dec)));
        if (l.angle === "rise" || l.angle === "set") { expect(Math.abs(p.alt), `${l.id} ${l.angle}`).toBeLessThan(0.02); if (Math.abs(Math.abs(lat) + Math.abs(q.dec) - 90) > 3) expect(p.az < 180).toBe(l.angle === "rise"); }
        else expect(Math.abs(norm180(lst - q.ra * 15 - (l.angle === "culminate" ? 0 : 180)))).toBeLessThan(0.02); } }
  });
  it("measures how far a place is from a line", () => {
    const j = jd("2000-01-01T12:00Z"), s = spots(swe, j, input(0, 0), ["sun"], false), lines = mapLines(s.spots, s.gst), mc = lines.find((l) => l.angle === "culminate")!, rise = lines.find((l) => l.angle === "rise")!;
    expect(distanceTo(mc, 0, mc.points[0][0] + 1)).toBeCloseTo(111.19, 0); expect(distanceTo(mc, 60, mc.points[0][0] + 1)).toBeCloseTo(55.6, 0); const p = rise.points[40]; expect(distanceTo(rise, p[1], p[0])).toBeLessThan(0.1);
  });
  it("finds parans, and none for a star that never sets", () => {
    const s = [{ id: "sun", ra: 100, dec: 0 }, { id: "moon", ra: 190.5, dec: 0 }] as Parameters<typeof parans>[0], p = parans(s, 40, 1, isStar);
    expect(p).toContainEqual({ a: "sun", b: "moon", on: "culminate", at: "rise", orb: expect.closeTo(0.5, 6) }); expect(p.length).toBe(4); expect(lstOn("rise", { ra: 0, dec: 89 }, 50)).toBeUndefined(); expect(ANGLES.length).toBe(4);
  });
  it("precession is nothing at J2000, and the tilt puts the solstice at its height", () => { const v = turn(precession(2451545), vec(77, 12)); expect(v[0]).toBeCloseTo(vec(77, 12)[0], 9); expect(Math.asin(turn(tilt(23.44), vec(90, 0))[2]) * 180 / Math.PI).toBeCloseTo(23.44, 6); });
});
