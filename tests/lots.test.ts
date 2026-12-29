import initSwe3 from "swe3wasm";
import { beforeAll, describe, expect, it } from "vitest";
import { contacts, shifted } from "@/engine/adjust";
import { DEFAULT_ASPECTS, separation } from "@/engine/aspects";
import { computeChart } from "@/engine/chart";
import { dignities, isDay, lots } from "@/engine/lots";
import type { Swe } from "@/engine/swe";
import type { Chart, ChartInput, PointId } from "@/engine/types";
import { ZODIACS } from "@/engine/zodiac";
import { readBackup } from "@/components/LibraryPage";

const tropical = ZODIACS.find((z) => z.id === "tropical")!;
const made = (at: Partial<Record<PointId, number>>): Chart => ({ jd: 0, points: Object.entries({ sun: 0, moon: 0, mercury: 0, venus: 0, mars: 0, jupiter: 0, saturn: 0, asc: 0, ...at }).map(([id, lon]) => ({ id: id as PointId, lon, decl: 0, retro: false })), cusps: Array.from({ length: 12 }, (_, i) => ((at.asc ?? 0) + i * 30) % 360), zero: 0, housesFellBack: false, aspects: [], parallels: [] });
const input: ChartInput = { date: "2000-01-01", time: "12:00", offset: 0, lat: 51.5, lon: 0, zodiac: tropical, houses: "equal", observer: "geocentric", nodes: "true" };
let swe: Swe; beforeAll(async () => { swe = await initSwe3() as Swe; });

describe("lots", () => {
  // Worked by hand: Ascendant 100, Sun 40 (above the horizon), Moon 70.
  const day = made({ asc: 100, sun: 40, moon: 70, mercury: 50, venus: 20, mars: 200, jupiter: 10, saturn: 300 }), at = (c: Chart, id: string) => lots(c).find((l) => l.id === id)!;
  it("follows the day formulas", () => { expect(isDay(day)).toBe(true); expect(lots(day).map((l) => [l.id, l.lon])).toEqual([["fortune", 130], ["spirit", 70], ["eros", 50], ["necessity", 180], ["courage", 30], ["victory", 40], ["nemesis", 290]]); expect(at(day, "fortune").house).toBe(2); });
  it("turns them round at night", () => { const night = made({ asc: 100, sun: 140, moon: 170 }); expect(isDay(night)).toBe(false); expect(at(night, "fortune").lon).toBe(70); expect(at(night, "spirit").lon).toBe(130); expect(at(night, "fortune").from).toBe("Moon to Sun"); });
  it("knows midday from midnight, and gives none without a birth time", () => { expect(isDay(computeChart(swe, input, DEFAULT_ASPECTS))).toBe(true); expect(isDay(computeChart(swe, { ...input, time: "00:00" }, DEFAULT_ASPECTS))).toBe(false); expect(lots(computeChart(swe, { ...input, unknownTime: true }, DEFAULT_ASPECTS))).toEqual([]); });
  it("finds dignities and exchanges", () => {
    const d = dignities(made({ sun: 5, moon: 215, mercury: 160, venus: 5, mars: 35, jupiter: 280, saturn: 125 }), tropical.segments), of = (id: string) => d.find((x) => x.id === id)!;
    expect(of("sun").dignity).toEqual(["exalted"]); expect(of("moon")).toMatchObject({ dignity: ["fall"], ruler: "mars", modern: "pluto" }); expect(of("mercury").dignity).toEqual(["home", "exalted"]); expect(of("venus")).toMatchObject({ dignity: ["detriment"], exchange: "mars" }); expect(of("mars")).toMatchObject({ dignity: ["detriment"], exchange: "venus" }); expect(of("jupiter").dignity).toEqual(["fall"]); expect(of("saturn").dignity).toEqual(["detriment"]);
  });
  it("gives Ophiuchus no ruler", () => { const z = ZODIACS[0], s = z.segments.find((x) => x.sign === "ophiuchus")!; expect(dignities(made({ sun: s.start + 1 }), z.segments)[0]).toEqual({ id: "sun", sign: "ophiuchus", dignity: [], ruler: null }); });
});
describe("adjusting a birth time", () => {
  it("moves the clock across midnight and years", () => { expect(shifted({ ...input, time: "00:05", unknownTime: true }, -600)).toEqual({ ...input, date: "1999-12-31", time: "23:55" }); expect(shifted(input, 10).time).toBe("12:00:10"); expect(shifted(input, 0)).toEqual(input); });
  it("finds contacts that move with the time", () => {
    const natal = computeChart(swe, input, DEFAULT_ASPECTS), asc = natal.points.find((p) => p.id === "asc")!.lon, days = Array.from({ length: 200 }, (_, i) => natal.jd + 3000 + i * 40);
    const found = contacts(swe, input, DEFAULT_ASPECTS, days), k = found.findIndex((l) => l.some((c) => c.layer === "transit" && c.to === "asc" && c.type === "conjunction")); expect(k).toBeGreaterThan(-1);
    const hit = found[k].find((c) => c.layer === "transit" && c.to === "asc" && c.type === "conjunction")!, there = computeChart(swe, { ...input, date: new Date((days[k] - 2440587.5) * 86400e3).toISOString().slice(0, 10) }, DEFAULT_ASPECTS).points.find((p) => p.id === hit.id)!;
    expect(separation(there.lon, asc)).toBeCloseTo(hit.orb, 1); expect(found.flat().every((c) => c.orb <= 1)).toBe(true);
    expect(contacts(swe, shifted(input, 1800), DEFAULT_ASPECTS, [days[k]])[0].some((c) => c.id === hit.id && c.to === "asc" && c.type === "conjunction" && c.layer === "transit")).toBe(false);
  });
});
it("a backup brings the client file back and drops damaged entries", () => {
  const chart = { clientId: "c", name: "Invented", place: "", zone: null, offsetSource: "typed", tags: [], notes: "", updatedAt: 1, input, readings: [{ id: "r", date: "2026-01-02", title: "First", notes: "Words" }, { id: "x", date: "soon" }], followUp: { date: "2026-02-03", what: "Call" }, events: [{ id: "e", date: "2010-05-06", what: "Moved" }], adjustedFrom: { date: "2000-01-01", time: "" } };
  const [back] = readBackup(JSON.stringify({ format: "astrology-backup", charts: [chart] })); expect(back).toEqual({ ...chart, readings: [chart.readings[0]] });
});
