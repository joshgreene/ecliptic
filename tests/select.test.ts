import { expect, test } from "vitest";
import { DEFAULT_ASPECTS } from "@/engine/aspects";
import type { Point, PointId, TransitBar } from "@/engine/types";
import { ZODIACS } from "@/engine/zodiac";
import { barPick, datesPick, degreePick, hitPick, housePick, movingPick, pointPick, signPick } from "@/lib/picks";
import { relate } from "@/lib/relate";
import { iso } from "@/lib/time";

const segs = ZODIACS[0].segments, cusps = Array.from({ length: 12 }, (_, i) => i * 30), jd = 2461000.5;
const at = (id: PointId, lon: number, decl = 80) => ({ id, lon, lat: 0, decl, speed: 1, retro: false }) as unknown as Point;
const pick = (id: PointId, lon: number, decl?: number) => pointPick(at(id, lon, decl), segs, cusps);
const text = (...p: Parameters<typeof relate>[0]) => relate(p, DEFAULT_ASPECTS).map((l) => `${l.label}: ${l.text}`).join("\n");

test("every code can be cited in an answer", () => {
  const bar = { id: "x", layer: "transit", body: "saturn", target: "moon", type: "square", enter: jd, leave: jd + 30, exact: [jd + 10], stations: [], closest: { jd: jd + 10, orb: 0 } } as unknown as TransitBar;
  for (const p of [pick("sun", 10), signPick(segs[0].sign, segs), housePick(4, cusps, segs), degreePick(12.3, segs, cusps), movingPick(at("mars", 3), "Solar arc", jd, segs, cusps), barPick(bar), hitPick(bar, jd + 10), datesPick(jd, jd + 5)]) { expect(p.code).toMatch(/^[a-z0-9@:-]+$/); expect(p.label).not.toContain(": "); }
  expect(relate([pick("sun", 10), pick("moon", 12)], DEFAULT_ASPECTS)[0].code).toMatch(/^[a-z0-9@:-]+$/);
});
test("says the aspect, or how far apart", () => {
  expect(text(pick("sun", 10), pick("moon", 101))).toContain("Sun is square Moon, 1° 00′ from exact");
  expect(text(pick("sun", 10), pick("moon", 57))).toMatch(/47° 00′ apart/);
  expect(text(pick("sun", 10, 5), pick("moon", 57, -5.5))).toMatch(/[Cc]ontraparallel in declination, 0° 30′/);
});
test("shared houses, and planets in a sign or house", () => {
  expect(text(pick("sun", 31), pick("moon", 58))).toContain("Both in house 2");
  expect(text(pick("sun", 31), housePick(2, cusps, segs))).toContain("Sun is in house 2");
  expect(text(pick("sun", 31), housePick(5, cusps, segs))).toContain("Sun is in house 2, not 5");
});
test("finds the shape three planets make", () => {
  expect(text(pick("sun", 0), pick("moon", 180), pick("mars", 90))).toContain("Sun, Moon and Mars: Together they form a T-square.");
  expect(text(pick("sun", 0), pick("moon", 120), pick("mars", 240))).toContain("a grand trine");
  expect(text(pick("sun", 0), pick("moon", 40), pick("mars", 95))).not.toContain("Together");
});
test("a stretch of time meets a transit", () => {
  const bar = { id: "x", layer: "transit", body: "saturn", target: "moon", type: "square", enter: jd, leave: jd + 30, exact: [jd + 10], stations: [], closest: { jd: jd + 10, orb: 0 } } as unknown as TransitBar;
  const t = text(barPick(bar), datesPick(jd + 5, jd + 12)); expect(t).toMatch(/[Bb]oth in play from/); expect(t).toMatch(/[Ee]xact in that time on/);
  expect(text(barPick(bar), datesPick(jd + 40, jd + 50))).toContain("days between them"); expect(text(barPick(bar), pick("moon", 40))).toContain("Moon is part of");
  expect(iso(jd)).toMatch(/^\d{4}-/);
});
