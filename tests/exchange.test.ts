import { describe, expect, it } from "vitest";
import { decode, fromAaf, fromCsv, toAaf, toCsv } from "@/lib/exchange";
import { DEFAULT_SETTINGS as S, SAMPLE, type SavedChart } from "@/lib/model";
const c = (o: Partial<SavedChart>, i: Partial<SavedChart["input"]> = {}): SavedChart => ({ ...SAMPLE, ...o, input: { ...SAMPLE.input, ...i } });
const LIST = [c({ name: "Invented Person", place: "São Paulo, Brazil", tags: ["one", "two"], notes: 'Says "hi", twice\nand again' }, { date: "1990-07-15", time: "08:20", offset: -10800, lat: -23.55, lon: -46.6333 }), c({ name: "=1+1", place: "Kathmandu, Nepal" }, { date: "1850-01-02", time: "23:59:30", offset: 20476, lat: 27.7, lon: 85.3 })];
const core = (x: SavedChart) => [x.name, x.input.date, x.input.time, x.place], near = (a: SavedChart, b: SavedChart) => { expect(a.input.lat).toBeCloseTo(b.input.lat, 3); expect(a.input.lon).toBeCloseTo(b.input.lon, 3); expect(a.input.offset).toBe(b.input.offset); };
describe("files from other programs", () => {
  it("AAF goes out and comes back the same", () => { const r = fromAaf(toAaf(LIST), S); expect(r.skipped).toEqual([]); r.charts.forEach((x, i) => { expect(core(x)).toEqual(core(LIST[i])); near(x, LIST[i]); }); });
  it("reads an AAF record written elsewhere", () => {
    const r = fromAaf("#: a comment\n#A93:Louie,Kate,f,6.1.1994,11:47,Mountain View (Santa Clara County),CA (US)\n#: another\n#B93:2449359.32431,37n23,122w05,8hw00,0\n", S).charts[0];
    expect(core(r)).toEqual(["Kate Louie", "1994-01-06", "11:47", "Mountain View (Santa Clara County), CA (US)"]); expect(r.input).toMatchObject({ offset: -8 * 3600 }); expect(r.input.lat).toBeCloseTo(37.3833, 3); expect(r.input.lon).toBeCloseTo(-122.0833, 3);
  });
  it("works out summer time from the day number, or from the flag when there is none", () => {
    for (const day of ["2448088.0", "*"]) expect(fromAaf(`#A93:*,X,*,15.7.1990,13:00,London,GB\n#B93:${day},51n30,0w10,0he00,1`, S).charts[0].input.offset).toBe(3600);
  });
  it("skips what it can’t draw and says why", () => { const r = fromAaf("#A93:*,A,*,31.2.1990,13:00,X,Y\n#B93:*,51n30,0w10,0he00,0\n#A93:*,B,*,1.2.1990,noonish,X,Y\n#B93:*,51n30,0w10,0he00,0\n#A93:*,C,*,1.2.1990,12:00,X,Y", S); expect(r.charts).toEqual([]); expect(r.skipped).toEqual(["A: its date can’t be read", "B: its time can’t be read", "C: its coordinates are missing"]); });
  it("keeps a chart with no birth time, in both kinds of file", () => {
    const none = [c({ name: "No Time" }, { date: "1950-06-01", time: "12:00", unknownTime: true, offset: 3600, lat: 51.5, lon: -0.17 }), LIST[0]];
    for (const r of [fromAaf(toAaf(none), S), fromCsv(toCsv(none), S)]) { expect(r.skipped).toEqual([]); expect(r.charts[0].input).toMatchObject({ date: "1950-06-01", time: "12:00", unknownTime: true, offset: 3600 }); expect(r.charts[1].input.unknownTime).toBeUndefined(); }
  });
  it("CSV goes out and comes back the same, and never holds a live formula", () => { const t = toCsv(LIST); expect(t).toContain("\r\n'=1+1,"); const r = fromCsv(t, S); r.charts.forEach((x, i) => { expect(core(x)).toEqual(core(LIST[i])); near(x, LIST[i]); expect([x.tags, x.notes]).toEqual([LIST[i].tags, LIST[i].notes]); }); });
  it("reads a spreadsheet’s semicolons and other column names, and names a missing column", () => {
    expect(fromCsv("Name;Birth date;Birth time;Timezone;Lat;Lng;City\nX;1990-7-5;8:05;+01:00;51.5;-0.1;London", S).charts[0]).toMatchObject({ place: "London", input: { date: "1990-07-05", time: "08:05", offset: 3600 } });
    expect(() => fromCsv("name,date\nX,1990-01-01", S)).toThrow(/time, utc offset, latitude, longitude/);
  });
  it("reads old Windows text", () => expect(decode(new Uint8Array([0x4a, 0x6f, 0x73, 0xe9]).buffer)).toBe("José"));
});
