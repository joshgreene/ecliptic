import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS as S } from "@/lib/model";
import { findPlace } from "@/lib/places";
import { dateOrder, guess, readAngle, readDate, readRows, readTime } from "@/lib/spreadsheet";

beforeAll(() => { const places = readFileSync("public/places.json", "utf8"); vi.stubGlobal("fetch", async () => new Response(places)); });
describe("any spreadsheet", () => {
  it("knows common column names", () => {
    expect(guess(["Client Name", "DOB", "Time of Birth", "Birth City", "State", "Country", "Comments"])).toEqual({ name: 0, date: 1, time: 2, place: 3, region: 4, country: 5, notes: 6 });
    expect(guess(["First Name", "Last Name", "Birth_Date", "birth time (local)", "Lat", "Long", "Time Zone"])).toEqual({ name: 0, last: 1, date: 2, time: 3, latitude: 4, longitude: 5, offset: 6 });
  });
  it("reads dates however they are written", () => {
    for (const t of ["1990-07-15", "15/07/1990", "15.7.1990", "15 July 1990", "July 15, 1990", "15-Jul-1990", "Sunday, July 15, 1990", "15th of July".replace("of July", "July 1990"), "33069"]) expect(readDate(t, "day"), t).toMatchObject({ date: "1990-07-15" });
    expect(readDate("07/15/1990 8:20 AM", "month")).toEqual({ date: "1990-07-15", time: "08:20" }); expect(readDate("1990-07-15T08:20:00.000Z", "day")).toEqual({ date: "1990-07-15", time: "08:20" }); expect(readDate("33069.5", "day")).toEqual({ date: "1990-07-15", time: "12:00" });
    expect(readDate("15/7/90", "day")).toEqual({ date: "1990-07-15", guessed: true }); expect(readDate("15/7/05", "day")!.date).toBe("2005-07-15"); expect(readDate("soon", "day")).toBeUndefined(); expect(readDate("15 Foo 1990", "day")).toBeUndefined();
  });
  it("works out which way round dates are only when they prove it", () => { expect(dateOrder(["03/04/1990", "25/12/1980"])).toBe("day"); expect(dateOrder(["03/04/1990", "12/25/1980"])).toBe("month"); expect(dateOrder(["03/04/1990", "05/06/1980"])).toBeUndefined(); });
  it("reads times, and tells an unknown one from a broken one", () => {
    for (const [t, want] of [["8:20", "08:20"], ["8:20 PM", "20:20"], ["12:05 am", "00:05"], ["12:05 p.m.", "12:05"], ["0820", "08:20"], ["8h20", "08:20"], ["8.20", "08:20"], ["7pm", "19:00"], ["23:59:30", "23:59:30"], ["0.347222222222222", "08:20"], ["0.5", "12:00"], ["noon", "12:00"], ["unknown", ""], ["", ""], ["N/A", ""], ["25:00", null], ["13:00 pm", null], ["around lunch", null], ["8", null]] as const) expect(readTime(t), t).toBe(want);
  });
  it("reads coordinates", () => { expect(readAngle("41.88")).toBe(41.88); expect(readAngle("-87,63")).toBe(-87.63); expect(readAngle("41°52'48\"N")).toBeCloseTo(41.88, 6); expect(readAngle("87w38")).toBeCloseTo(-87.6333, 3); expect(readAngle("north")).toBeNaN(); });
  it("finds a place, and says when it might be another of the same name", async () => {
    expect(await findPlace("Chicago, Illinois, USA")).toMatchObject({ sure: true, place: { label: "Chicago, IL, United States" } }); expect(await findPlace("São Paulo, Brazil")).toMatchObject({ sure: true }); expect(await findPlace("London, UK")).toMatchObject({ place: { label: "London, United Kingdom" } });
    expect((await findPlace("Springfield"))!.sure).toBe(false); expect((await findPlace("Springfield, IL"))!.sure).toBe(true); expect(await findPlace("Paris, Japan")).toBeUndefined(); expect(await findPlace("Nowhereville")).toBeUndefined();
  });
  it("turns rows into charts with the right offset, and explains the rest", async () => {
    const m = guess(["Name", "DOB", "Time", "City", "Country", "Time zone"]), r = await readRows([
      ["Ana", "15/07/1990", "8:20", "Sao Paulo", "Brazil", ""], ["Ben", "01/02/1985", "", "Tokyo", "Japan", ""], ["Cy", "31/02/1985", "9:00", "Tokyo", "Japan", ""], ["Di", "01/11/2020", "1:30", "Chicago", "USA", ""], ["Ed", "01/02/1985", "9:00", "Xyzzy", "", ""], ["Flo", "01/02/1985", "9:00", "Tokyo", "Japan", "UTC+5.5"], ["Gus", "01/02/1985", "9:00", "Tokyo", "Japan", "Europe/Paris"], ["Hal", "01/02/1985", "9:00", "Tokyo", "Japan", "JST"],
    ], m, "day", S, 2);
    expect(r.map((x) => x.problem)).toEqual([undefined, undefined, "its date can’t be read", undefined, "“Xyzzy” is not in our list of places", undefined, undefined, undefined]); expect(r[2].row).toBe(4);
    expect(r[0].chart!.input).toMatchObject({ date: "1990-07-15", time: "08:20", offset: -10800 }); expect(r[0].chart).toMatchObject({ zone: "America/Sao_Paulo", offsetSource: "records" }); expect(r[0].doubts).toEqual([]);
    expect(r[1].chart!.input).toMatchObject({ unknownTime: true, offset: 32400 }); expect(r[1].doubts).toEqual(["No birth time"]); expect(r[3].doubts.join()).toContain("twice");
    expect(r[5].chart!.input.offset).toBe(19800); expect(r[5].chart!.offsetSource).toBe("typed"); expect(r[6].chart!.input.offset).toBe(3600); expect(r[7].chart!.input.offset).toBe(32400); expect(r[7].doubts.join()).toContain("“JST” was not used");
  });
});
