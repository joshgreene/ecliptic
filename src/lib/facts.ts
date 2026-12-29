// What the assistant is told. Every line is "[code] Label: detail", so an answer can point back to it.
// Names, places, birth dates and birth times never go in here. tests/facts.test.ts checks that.
import { ANGLE, MAJOR, separation } from "@/engine/aspects";
import { BODIES, houseOf } from "@/engine/chart";
import { dignities, isDay, lots } from "@/engine/lots";
import type { AspectSet, BodyId, Chart, ChartInput, CrossAspect, Point, PointId, Segment, TransitQuery, TransitResult } from "@/engine/types";
import { ZODIACS, nearBoundary, place, widthOf } from "@/engine/zodiac";
import { timing, type TransitSettings } from "./model";
import { ASPECT, HOUSES, POINT, cap, degMin, mover } from "./names";
import { iso } from "./time";

const TRIVIAL = new Set(["asc ds", "mc ic", "node southnode"]);
const at = (lon: number, segs: Segment[]) => { const q = place(lon, segs), near = nearBoundary(lon, segs); return `${q.deg}° ${String(q.min).padStart(2, "0")}′ ${cap(q.sign)}${near ? ` (only ${degMin(near.by)} from ${cap(near.sign)})` : ""}`; };
const retro = (p: Point) => p.retro && p.id !== "node" && p.id !== "southnode" ? ", retrograde" : "";
const inHouse = (lon: number, cusps: number[], whose = "") => { const h = houseOf(lon, cusps); return h ? `, ${whose}house ${h}` : ""; };

export function chartFacts(chart: Chart, input: Pick<ChartInput, "zodiac" | "houses" | "observer" | "nodes" | "unknownTime">, pre = "") {
  const segs = input.zodiac.segments, out: string[] = [], add = (code: string, label: string, detail: string) => out.push(`[${pre}${code}] ${pre ? "Other chart’s " : ""}${label}: ${detail}`), known = ZODIACS.find((z) => z.id === input.zodiac.id);
  out.push(`Zodiac: ${known ? known.name : "the astrologer’s own"}, with ${segs.length} signs. Seen from ${input.observer === "topocentric" ? "the birthplace" : "the Earth’s center"}.${input.unknownTime ? " The birth time is unknown: positions are for midday, there are no houses or angles, and only aspects that hold all day are listed." : ` Houses: ${HOUSES[input.houses]}${chart.housesFellBack ? ", replaced by Porphyry this close to the pole" : ""}.`}`);
  if (!pre) segs.forEach((s, i) => add(`sign-${s.sign}`, cap(s.sign), `${widthOf(segs, i).toFixed(1)}° wide in this zodiac`));
  for (const p of chart.points) { const d = chart.day?.find((x) => x.id === p.id), moves = d && (separation(d.from, d.to) > 1.1 || place(d.from, segs).sign !== place(d.to, segs).sign); add(p.id, POINT[p.id], `${at(p.lon, segs)}${inHouse(p.lon, chart.cusps)}${retro(p)}${moves ? `. It moved from ${at(d.from, segs)} to ${at(d.to, segs)} that day` : ""}`); }
  chart.cusps.forEach((c, i) => add(`house-${i + 1}`, `House ${i + 1}`, `starts at ${at(c, segs)}`));
  for (const a of chart.aspects) if (!TRIVIAL.has(`${a.a} ${a.b}`)) add(`${a.a}-${a.type}-${a.b}`, `${POINT[a.a]} ${ASPECT[a.type]} ${POINT[a.b]}`, `orb ${degMin(a.orb)}${a.applying === undefined ? "" : a.applying ? ", closing" : ", opening"}`);
  for (const a of chart.parallels) if (!TRIVIAL.has(`${a.a} ${a.b}`)) add(`${a.a}-${a.type}-${a.b}`, `${POINT[a.a]} ${a.type} ${POINT[a.b]}`, `in declination, orb ${degMin(a.orb)}`);
  const WORD = { home: "in its own sign", exalted: "exalted", detriment: "in detriment", fall: "in fall" };
  for (const d of dignities(chart, segs)) add(`dignity-${d.id}`, `${POINT[d.id]}’s standing`, [`in ${cap(d.sign)}, ${d.ruler ? `ruled by ${POINT[d.ruler]}` : "which has no traditional ruler"}`, ...d.dignity.map((x) => WORD[x]), ...(d.exchange ? [`exchanges signs with ${POINT[d.exchange]}`] : [])].join(", "));
  const day = isDay(chart); if (day !== undefined) add("sect", "Day or night", `a ${day ? "day" : "night"} chart`);
  for (const l of lots(chart)) add(`lot-${l.id}`, `Lot of ${l.name}`, `${at(l.lon, segs)}${inHouse(l.lon, chart.cusps)}`);
  for (const s of chart.stars ?? []) { const met = chart.points.filter((p) => separation(p.lon, s.lon) <= 1); if (met.length) add(`star-${s.id}`, POINT[s.id], `fixed star at ${at(s.lon, segs)}, with ${met.map((p) => POINT[p.id]).join(", ")}`); }
  return out.join("\n");
}

/** Points that can't be relied on without a birth time. */
export const UNSURE: PointId[] = ["moon", "asc", "mc"];
export const lifePoints = (aspects: AspectSet, blind: boolean) => ([...BODIES, "node", "asc", "mc", ...(aspects.bodies ?? [])] as PointId[]).filter((p) => !blind || !UNSURE.includes(p));
/** What to look for in a range of dates, with the planets and orbs the person has chosen. */
export function transitQuery(chart: Chart, i: ChartInput, transits: TransitSettings, aspects: AspectSet, range: { from: number; to: number }): TransitQuery {
  const t = timing(transits), blind = !!i.unknownTime, life = lifePoints(aspects, blind);
  const targets = chart.points.filter((p) => !["ds", "ic", "southnode"].includes(p.id) && !(blind && UNSURE.includes(p.id))).map((p): TransitQuery["targets"][number] => ({ id: p.id, lon: p.lon })).concat((chart.stars ?? []).map((x) => ({ id: x.id, lon: x.lon, only: ["conjunction"] })));
  return { ...range, birth: chart.jd, progressed: t.progressed.filter((p) => life.includes(p)), arc: t.arc.filter((p) => life.includes(p)), own: t.own, nodes: i.nodes, bodies: t.bodies, types: t.types, orb: t.orb, targets, cusps: chart.cusps, zodiac: i.zodiac, lat: i.lat, lon: i.lon, observer: i.observer };
}
const LAYER = { transit: "", progressed: "progressed-", arc: "arc-" };
export const barCode = (b: TransitResult["bars"][number]) => `${LAYER[b.layer]}${b.body}-${b.type}-${b.target}@${iso(b.exact[0] ?? b.closest.jd)}`;
export const barText = (b: TransitResult["bars"][number]) => `in orb ${b.openStart ? "since before" : "from"} ${iso(b.enter)} ${b.openEnd ? "until after" : "to"} ${iso(b.leave)}, ${b.exact.length ? `exact on ${b.exact.map(iso).join(", ")}` : `closest ${iso(b.closest.jd)} at ${degMin(b.closest.orb)}, never exact in this range`}`;
export const ingressCode = (g: TransitResult["ingresses"][number]) => `${LAYER[g.layer]}${g.body}-enters-${g.kind === "house" ? "house-" : ""}${g.to}@${iso(g.jd)}`;
export const stationCode = (s: Omit<TransitResult["stations"][number], "lon">) => `${LAYER[s.layer]}${s.body}-turns-${s.turns}@${iso(s.jd)}`;
export function transitFacts(r: TransitResult, segs: Segment[], range: { from: number; to: number }, most = 400) {
  const inside = (jd: number) => jd >= range.from && jd <= range.to;
  const rows = [
    ...r.bars.map((b) => ({ jd: b.exact[0] ?? b.closest.jd, text: `[${barCode(b)}] ${mover(b.layer, b.body)} ${ASPECT[b.type]} natal ${POINT[b.target]}: ${barText(b)}` })),
    ...r.ingresses.filter((g) => inside(g.jd)).map((g) => ({ jd: g.jd, text: `[${ingressCode(g)}] ${mover(g.layer, g.body)} ${g.retro ? "moves back into" : "enters"} ${g.kind === "sign" ? cap(g.to) : `house ${g.to}`}: on ${iso(g.jd)}` })),
    ...r.stations.filter((s) => inside(s.jd)).map((s) => ({ jd: s.jd, text: `[${stationCode(s)}] ${mover(s.layer, s.body)} turns ${s.turns}: on ${iso(s.jd)} at ${at(s.lon, segs)}` })),
  ].sort((a, b) => a.jd - b.jd);
  return [...rows.slice(0, most).map((x) => x.text), ...(rows.length > most ? [`${rows.length - most} later lines are left out. Ask for a shorter range to see them.`] : [])].join("\n") || "Nothing falls in these dates with the planets and orbs chosen.";
}
/** Planets on a date, or a progressed or solar arc set, seen against the birth chart. */
export function setFacts(points: Point[], name: string, code: string, date: string, chart: Chart, segs: Segment[], orb = 3) {
  const targets = chart.points.filter((p) => !["ds", "ic", "southnode"].includes(p.id) && !(chart.day && UNSURE.includes(p.id)));
  return points.map((p) => `[${code}-${p.id}@${date}] ${name} ${POINT[p.id]}: ${at(p.lon, segs)}${inHouse(p.lon, chart.cusps, "natal ")}${retro(p)}${targets.flatMap((n) => MAJOR.map((t) => ({ n, t, off: Math.abs(separation(p.lon, n.lon) - ANGLE[t]) })).filter((x) => x.off <= orb)).sort((a, b) => a.off - b.off).map((x) => `; ${ASPECT[x.t]} natal ${POINT[x.n.id]}, orb ${degMin(x.off)}`).join("")}`).join("\n");
}
export const betweenFacts = (list: CrossAspect[], pre: string) => list.filter((x) => !["ds", "ic", "southnode"].includes(x.a) && !["ds", "ic", "southnode"].includes(x.b)).map((x) => `[${pre}with:${x.a}-${x.type}-${x.b}] First chart’s ${POINT[x.a]} ${ASPECT[x.type]} other chart’s ${POINT[x.b]}: orb ${degMin(x.orb)}`).join("\n");
export type { BodyId };
