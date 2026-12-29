// Everything that can be chosen on a screen. The same thing has the same code wherever it appears, and that code is also what the assistant is told.

import { houseOf } from "@/engine/chart";
import { MODERN, RULER, type Lot, type Standing } from "@/engine/lots";
import { STAR_IDS, isStar } from "@/engine/stars";
import type { Aspect, AspectId, Chart, CrossAspect, Eclipse, Ingress, Parallel, Phase, Point, PointId, Segment, SignId, Star, Station, TargetId, TransitBar, Void } from "@/engine/types";
import { nearBoundary, place, widthOf } from "@/engine/zodiac";
import { barCode, barText, ingressCode, stationCode } from "./facts";
import { ASPECT, POINT, cap, degMin, eclipseName, mover, phaseName } from "./names";
import { day, iso, moment } from "./time";

/** Which chart something belongs to: the open birth chart when `ns` is empty. */
export type Whose = { ns: string; who: string };
export const BIRTH: Whose = { ns: "", who: "" };
export type Pos = { id: string; lon: number; decl?: number; sign: SignId; house?: number; set: string };
export type Pick = {
  code: string; label: string; detail: string;
  /** The same body drawn in another version of the chart, such as under a second zodiac. Both light up together. */
  twin?: string;
  pos?: Pos; sign?: SignId; house?: { n: number; sign: SignId; set: string };
  /** The codes of what it joins, for an aspect or a transit. */
  parts?: string[];
  span?: { from: number; to: number }; exact?: number[];
};
const where = (lon: number, segs: Segment[], house?: number) => { const q = place(lon, segs), n = nearBoundary(lon, segs); return `${q.deg}° ${String(q.min).padStart(2, "0")}′ ${cap(q.sign)}${n ? ` (only ${degMin(n.by)} from ${cap(n.sign)})` : ""}${house ? `, house ${house}` : ""}`; };

export function pointPick(p: Point, segs: Segment[], cusps: number[], w: Whose = BIRTH, twin = w.ns ? undefined : p.id): Pick {
  const house = houseOf(p.lon, cusps); return { code: w.ns + p.id, label: w.who + POINT[p.id], detail: where(p.lon, segs, house) + (p.retro && p.id !== "node" && p.id !== "southnode" ? ", retrograde" : ""), twin, pos: { id: p.id, lon: p.lon, decl: p.decl, sign: place(p.lon, segs).sign, house, set: w.ns } };
}
/** A planet on a date, or a progressed or solar arc point. */
export const LAYERS = { Transiting: "sky", Progressed: "progressed", "Solar arc": "arc" } as const;
export function movingPick(p: Point, layer: keyof typeof LAYERS, jd: number, segs: Segment[], cusps: number[]): Pick {
  const date = iso(jd), house = houseOf(p.lon, cusps); return { code: `${LAYERS[layer]}-${p.id}@${date}`, label: `${layer} ${POINT[p.id]}, ${day(jd)}`, detail: `${where(p.lon, segs)}${house ? `, natal house ${house}` : ""}${p.retro && p.id !== "node" ? ", retrograde" : ""}`, pos: { id: p.id, lon: p.lon, sign: place(p.lon, segs).sign, house, set: `${LAYERS[layer]}@${date}` }, span: { from: jd, to: jd } };
}
export const aspectPick = (a: Aspect | Parallel, w: Whose = BIRTH): Pick => ({ code: `${w.ns}${a.a}-${a.type}-${a.b}`, label: `${w.who}${POINT[a.a]} ${a.type in ASPECT ? ASPECT[a.type as AspectId] : a.type} ${POINT[a.b]}`, detail: `${a.type in ASPECT ? "" : "in declination, "}orb ${degMin(a.orb)}${"applying" in a && a.applying !== undefined ? a.applying ? ", closing" : ", opening" : ""}`, parts: [w.ns + a.a, w.ns + a.b] });

/** An aspect between two charts, or from a moving ring to the birth chart. */
export const crossPick = (x: CrossAspect, a: Whose, b: Whose, tail = ""): Pick => ({ code: `${a.ns}${x.a}-${x.type}-${b.ns}${x.b}${tail}`, label: `${a.who}${POINT[x.a]} ${ASPECT[x.type]} ${b.who || (a.who ? "natal " : "")}${POINT[x.b]}`, detail: `orb ${degMin(x.orb)}`, parts: [`${a.ns}${x.a}${tail}`, b.ns + x.b] });
export function signPick(sign: SignId, segs: Segment[], w: Whose = BIRTH): Pick {
  const i = segs.findIndex((s) => s.sign === sign), r = RULER[sign]; return { code: `${w.ns}sign-${sign}`, label: `${w.who}${cap(sign)}`, detail: `${i < 0 ? "" : `${widthOf(segs, i).toFixed(1)}° wide in this zodiac, `}${r ? `ruled by ${POINT[r]}${MODERN[sign] ? `, or ${POINT[MODERN[sign]!]} in modern use` : ""}` : "with no traditional ruler"}`, twin: `sign-${sign}`, sign };
}
export const housePick = (n: number, cusps: number[], segs: Segment[], w: Whose = BIRTH): Pick => ({ code: `${w.ns}house-${n}`, label: `${w.who ? `${w.who}house` : "House"} ${n}`, detail: `starts at ${where(cusps[n - 1], segs)}`, house: { n, sign: place(cusps[n - 1], segs).sign, set: w.ns } });
export function starPick(s: Star, segs: Segment[], cusps: number[]): Pick { const house = houseOf(s.lon, cusps); return { code: `star-${s.id}`, label: POINT[s.id], detail: `fixed star at ${where(s.lon, segs, house)}`, pos: { id: s.id, lon: s.lon, sign: place(s.lon, segs).sign, house, set: "" } }; }
export const lotPick = (l: Lot, segs: Segment[]): Pick => ({ code: `lot-${l.id}`, label: `Lot of ${l.name}`, detail: `${where(l.lon, segs, l.house)}, counted from ${l.from}`, pos: { id: `lot-${l.id}`, lon: l.lon, sign: place(l.lon, segs).sign, house: l.house, set: "" } });
const WORD = { home: "in its own sign", exalted: "exalted", detriment: "in detriment", fall: "in fall" };
export const standingPick = (d: Standing): Pick => ({ code: `dignity-${d.id}`, label: `${POINT[d.id]}’s standing`, detail: [`in ${cap(d.sign)}, ${d.ruler ? `ruled by ${POINT[d.ruler]}` : "which has no traditional ruler"}`, ...d.dignity.map((x) => WORD[x]), ...(d.exchange ? [`exchanges signs with ${POINT[d.exchange]}`] : [])].join(", "), parts: [d.id, ...(d.ruler && d.ruler !== d.id ? [d.ruler] : []), ...(d.exchange && d.exchange !== d.ruler ? [d.exchange] : [])] });
export function degreePick(lon: number, segs: Segment[], cusps: number[], w: Whose = BIRTH): Pick { const l = Math.floor(lon * 60) / 60, house = houseOf(l, cusps), q = place(l, segs); return { code: `${w.ns}degree-${Math.round(l * 60)}`, label: `${w.who}${q.deg}° ${cap(q.sign)}`, detail: `the spot at ${where(l, segs, house)}`, pos: { id: "degree", lon: l, sign: q.sign, house, set: w.ns } }; }

// Things that happen in time.
const natal = (id: TargetId) => isStar(id) ? `star-${id}` : id;
export const barPick = (b: TransitBar): Pick => ({ code: barCode(b), label: `${mover(b.layer, b.body)} ${ASPECT[b.type]} ${isStar(b.target) ? "" : "natal "}${POINT[b.target]}`, detail: barText(b), parts: [`${b.layer}:${b.body}`, natal(b.target)], span: { from: b.enter, to: b.leave }, exact: b.exact });
export const hitPick = (b: TransitBar, jd: number): Pick => ({ ...barPick(b), code: `exact-${barCode(b).split("@")[0]}@${iso(jd)}`, label: `${mover(b.layer, b.body)} ${ASPECT[b.type]} ${isStar(b.target) ? "" : "natal "}${POINT[b.target]}, exact ${day(jd)}`, detail: `one of ${b.exact.length} exact date${b.exact.length === 1 ? "" : "s"} in this pass`, span: { from: jd, to: jd }, exact: [jd] });
const event = (code: string, label: string, jd: number, more: Partial<Pick> = {}): Pick => ({ code, label: `${label}, ${day(jd)}`, detail: `on ${moment(jd)}`, span: { from: jd, to: jd }, ...more });
export const ingressPick = (g: Ingress): Pick => event(ingressCode(g), `${mover(g.layer, g.body)} ${g.retro ? "moves back into" : "enters"} ${g.kind === "sign" ? cap(g.to) : `house ${g.to}`}`, g.jd, { parts: [`${g.layer}:${g.body}`, g.kind === "sign" ? `sign-${g.to}` : `house-${g.to}`] });
export const stationPick = (s: Omit<Station, "lon"> & { lon?: number }, segs: Segment[]): Pick => event(stationCode(s), `${mover(s.layer, s.body)} turns ${s.turns}`, s.jd, { parts: [`${s.layer}:${s.body}`], ...(s.lon === undefined ? {} : { pos: { id: s.body, lon: s.lon, sign: place(s.lon, segs).sign, set: `${s.layer === "transit" ? "sky" : s.layer}@${iso(s.jd)}` }, detail: `on ${moment(s.jd)} at ${where(s.lon, segs)}` }) });
const spot = (id: string, lon: number, segs: Segment[], cusps: number[], jd: number): Partial<Pick> => ({ detail: `on ${moment(jd)} at ${where(lon, segs)}${cusps.length ? `, natal house ${houseOf(lon, cusps)}` : ""}`, pos: { id, lon, sign: place(lon, segs).sign, house: houseOf(lon, cusps), set: `sky@${iso(jd)}` } });
export const phasePick = (p: Phase, segs: Segment[], cusps: number[] = []): Pick => event(`moon-${p.phase.replace(" ", "-")}@${iso(p.jd)}`, phaseName(p), p.jd, spot("moon", p.lon, segs, cusps, p.jd));
export const eclipsePick = (e: Eclipse, segs: Segment[], cusps: number[] = []): Pick => event(`eclipse-${e.of}@${iso(e.jd)}`, eclipseName(e), e.jd, spot(e.of, e.lon, segs, cusps, e.jd));
export const voidPick = (v: Void): Pick => ({ code: `moon-void@${iso(v.from)}`, label: `Moon void of course, ${day(v.from)}`, detail: `in ${cap(v.leaves)} from ${moment(v.from)} to ${moment(v.to)}, then it enters ${cap(v.enters)}`, span: { from: v.from, to: v.to }, parts: ["transit:moon"] });
/** `to` is the end of the last day. */
export const datesPick = (from: number, to: number): Pick => { const last = to - 0.01, one = iso(from) === iso(last); return { code: one ? `day@${iso(from)}` : `dates@${iso(from)}:${iso(last)}`, label: one ? day(from) : `${day(from)} to ${day(last)}`, detail: one ? "a day" : `a stretch of ${Math.round(to - from)} days`, span: { from, to } }; };

/** The pick behind a code from the birth chart, if it is something on it. */
export function natalPick(code: string, chart: Chart, segs: Segment[]): Pick | undefined {
  const p = chart.points.find((x) => x.id === code); if (p) return pointPick(p, segs, chart.cusps);
  const [kind, rest] = [code.slice(0, code.indexOf("-")), code.slice(code.indexOf("-") + 1)];
  if (kind === "sign" && segs.some((s) => s.sign === rest)) return signPick(rest as SignId, segs);
  if (kind === "house" && chart.cusps[+rest - 1] !== undefined) return housePick(+rest, chart.cusps, segs);
  if (kind === "star" && (STAR_IDS as string[]).includes(rest)) { const s = chart.stars?.find((x) => x.id === rest); return s && starPick(s, segs, chart.cusps); }
  const a = [...chart.aspects, ...chart.parallels].find((x) => `${x.a}-${x.type}-${x.b}` === code); return a && aspectPick(a);
}
