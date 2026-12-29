import initSwe3 from "swe3wasm";
import { beforeAll, expect, it } from "vitest";
import { computeChart } from "@/engine/chart";
import { findTransits } from "@/engine/transits";
import type { Swe } from "@/engine/swe";
import { factsIn } from "@/lib/citations";
import { chartFacts, setFacts, transitFacts, transitQuery } from "@/lib/facts";
import { DEFAULT_SETTINGS, SAMPLE } from "@/lib/model";
import { dateOf, field } from "@/lib/lookups";
import { iso } from "@/lib/time";

let swe: Swe; beforeAll(async () => { swe = await initSwe3() as Swe; });
const s = { ...DEFAULT_SETTINGS, aspects: { ...DEFAULT_SETTINGS.aspects, stars: true } }, i = { ...SAMPLE.input, date: "1987-06-09", time: "14:37", lat: 38.7167, lon: -9.1333 };
it("says what is on the chart, and nothing that identifies the person", () => {
  const c = computeChart(swe, i, s.aspects), t = chartFacts(c, { ...i, zodiac: { ...i.zodiac, id: "own", name: "Invented Person’s zodiac" } }), f = factsIn([t]);
  for (const secret of ["1987", "06-09", "14:37", "38.7", "9.13", "Invented", String(c.jd).slice(0, 7)]) expect(t).not.toContain(secret);
  expect(f.get("moon")).toMatch(/^Moon: \d+° \d\d′ [A-Z][a-z]+.*, house \d+/); for (const code of ["sign-ophiuchus", "house-12", "lot-fortune", "dignity-saturn", "sect"]) expect(f.has(code), code).toBe(true);
  expect([...f.keys()].some((k) => /^sun-(conjunction|square|trine|sextile|opposition)-/.test(k))).toBe(true); expect(t.split("\n").filter((l) => l.startsWith("[")).length).toBe(f.size); expect(t.length).toBeLessThan(20_000);
});
it("says so when the birth time is unknown", () => { const u = { ...i, unknownTime: true as const }, t = chartFacts(computeChart(swe, u, s.aspects), u), f = factsIn([t]); expect(t).toContain("birth time is unknown"); expect(f.get("moon")).toContain("that day"); for (const k of ["asc", "house-1", "lot-fortune", "sect"]) expect(f.has(k)).toBe(false); expect(f.get("sun")).not.toContain("house"); });
it("lists transits with a code for each, and keeps the list short enough", () => {
  const c = computeChart(swe, i, s.aspects), from = c.jd + 12000, range = { from, to: from + 730 }, r = findTransits(swe, transitQuery(c, i, s.transits, s.aspects, range)), t = transitFacts(r, i.zodiac.segments, range), f = factsIn([t]);
  expect(f.size).toBeGreaterThan(100); expect([...f.keys()].every((k) => /@\d{4}-\d\d-\d\d$/.test(k))).toBe(true); expect(t.length).toBeLessThan(60_000); expect(transitFacts(r, i.zodiac.segments, range, 10)).toMatch(/\d+ later lines are left out/); expect(t).not.toContain("1987");
  expect(factsIn([setFacts(c.points, "Transiting", "sky", "2020-01-01", c, i.zodiac.segments)]).get("sky-sun@2020-01-01")).toContain("conjunct natal Sun, orb 0° 00′");
});
it("checks what the assistant asks for", () => {
  const call = (input: unknown) => ({ id: "1", name: "sky_on", input }); expect(iso(dateOf(call({ date: "2027-02-28" }), "date"))).toBe("2027-02-28"); for (const date of ["2027-02-30", "27-1-1", "0900-01-01", "", 5, "2027-02-28T10:00"]) expect(() => dateOf(call({ date }), "date")).toThrow("real date"); expect(() => dateOf(call(null), "date")).toThrow(); expect(field(call(["x"]), "0", 5)).toBe("");
});
