// Lots (Arabic parts) and the signs planets rule. Both depend only on positions already worked out.
import { houseOf } from "./chart";
import type { BodyId, Chart, PointId, Segment, SignId } from "./types";
import { mod, place } from "./zodiac";

export type LotId = "fortune" | "spirit" | "eros" | "necessity" | "courage" | "victory" | "nemesis";
export type Lot = { id: LotId; name: string; lon: number; house?: number; /** How it was worked out, by day or by night. */ from: string };
/** The Sun is up when it lies on the Midheaven's side of the horizon line. */
export const isDay = (chart: Chart) => { const at = (id: PointId) => chart.points.find((p) => p.id === id)?.lon, asc = at("asc"), sun = at("sun"); return asc === undefined || sun === undefined ? undefined : mod(asc - sun) < 180; };
/** The seven lots as Paulus of Alexandria gives them. Each is measured from the Ascendant, and turned round at night. */
export function lots(chart: Chart): Lot[] {
  const day = isDay(chart); if (day === undefined) return [];
  const at = (id: PointId) => chart.points.find((p) => p.id === id)!.lon, asc = at("asc");
  const lot = (id: LotId, name: string, a: number, b: number, na: string, nb: string): Lot => { const lon = mod(asc + (day ? b - a : a - b)); return { id, name, lon, house: houseOf(lon, chart.cusps), from: day ? `${na} to ${nb}` : `${nb} to ${na}` }; };
  const f = lot("fortune", "Fortune", at("sun"), at("moon"), "Sun", "Moon"), s = lot("spirit", "Spirit", at("moon"), at("sun"), "Moon", "Sun");
  return [f, s, lot("eros", "Eros", s.lon, at("venus"), "Spirit", "Venus"), lot("necessity", "Necessity", at("mercury"), f.lon, "Mercury", "Fortune"), lot("courage", "Courage", at("mars"), f.lon, "Mars", "Fortune"), lot("victory", "Victory", s.lon, at("jupiter"), "Spirit", "Jupiter"), lot("nemesis", "Nemesis", at("saturn"), f.lon, "Saturn", "Fortune")];
}

/** Ophiuchus came into use long after these tables, so tradition gives it no ruler. */
export const RULER: Record<SignId, BodyId | null> = { aries: "mars", taurus: "venus", gemini: "mercury", cancer: "moon", leo: "sun", virgo: "mercury", libra: "venus", scorpio: "mars", ophiuchus: null, sagittarius: "jupiter", capricorn: "saturn", aquarius: "saturn", pisces: "jupiter" };
export const MODERN: Partial<Record<SignId, BodyId>> = { scorpio: "pluto", aquarius: "uranus", pisces: "neptune" };
const EXALTED: Partial<Record<BodyId, SignId>> = { sun: "aries", moon: "taurus", mercury: "virgo", venus: "pisces", mars: "capricorn", jupiter: "cancer", saturn: "libra" };
const ACROSS: Partial<Record<SignId, SignId>> = Object.fromEntries((["aries libra", "taurus scorpio", "gemini sagittarius", "cancer capricorn", "leo aquarius", "virgo pisces"]).flatMap((p) => { const [a, b] = p.split(" "); return [[a, b], [b, a]]; }));
export type Dignity = "home" | "exalted" | "detriment" | "fall";
export type Standing = { id: BodyId; sign: SignId; dignity: Dignity[]; /** Who rules the sign it is in. */ ruler: BodyId | null; modern?: BodyId; /** Each is in a sign the other rules. */ exchange?: BodyId };
export const SEVEN: BodyId[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"];
export function dignities(chart: Chart, segs: Segment[]): Standing[] {
  const sign = (id: BodyId) => place(chart.points.find((p) => p.id === id)!.lon, segs).sign, seen = new Map(SEVEN.map((id) => [id, sign(id)]));
  return SEVEN.map((id) => {
    const s = seen.get(id)!, across = ACROSS[s], ruler = RULER[s], dignity: Dignity[] = [];
    if (ruler === id) dignity.push("home"); if (EXALTED[id] === s) dignity.push("exalted");
    if (across && RULER[across] === id) dignity.push("detriment"); if (across && EXALTED[id] === across) dignity.push("fall");
    return { id, sign: s, dignity, ruler, ...(MODERN[s] ? { modern: MODERN[s] } : {}), ...(ruler && ruler !== id && RULER[seen.get(ruler)!] === id ? { exchange: ruler } : {}) };
  });
}
