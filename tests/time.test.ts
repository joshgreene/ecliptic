import { describe, expect, it } from "vitest";
import { formatOffset, offsetsFor, parseOffset } from "@/lib/time";
describe("clock times", () => {
  it("knows summer and winter time", () => {
    expect(offsetsFor("Europe/London", "2020-07-01", "12:00").choices).toEqual([3600]);
    expect(offsetsFor("Europe/London", "2020-01-01", "12:00").choices).toEqual([0]);
  });
  it("offers both offsets when the clock went back", () => { const o = offsetsFor("America/New_York", "2020-11-01", "01:30"); expect(o.kind).toBe("twice"); expect(o.choices).toEqual([-4 * 3600, -5 * 3600]); });
  it("says when a time was skipped", () => { const o = offsetsFor("America/New_York", "2020-03-08", "02:30"); expect(o.kind).toBe("skipped"); expect(o.choices).toEqual([-5 * 3600]); });
  it("handles odd rules and local mean time", () => {
    expect(offsetsFor("Asia/Kathmandu", "2020-01-01", "12:00").choices).toEqual([20700]);
    expect(offsetsFor("Europe/London", "1943-07-01", "12:00")).toMatchObject({ choices: [7200] }); // double summer time
    const old = offsetsFor("America/New_York", "1850-06-01", "12:00"); expect(old.choices[0]).toBe(-(4 * 3600 + 56 * 60 + 2)); expect(old.warning).toBeTruthy();
  });
  it("reads and writes offsets", () => {
    expect(parseOffset("+01:00")).toBe(3600); expect(parseOffset("-0530")).toBe(-19800); expect(parseOffset("−4:56:02")).toBe(-17762); expect(parseOffset("25:00")).toBeNull(); expect(parseOffset("abc")).toBeNull();
    expect(formatOffset(-17762)).toBe("−04:56:02"); expect(formatOffset(20700)).toBe("+05:45");
  });
});
