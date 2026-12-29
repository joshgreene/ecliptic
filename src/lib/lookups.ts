// Carries out what the assistant asks to look up, in this browser. Its requests are checked first, since they may arrive cut short or wrong.
import { BODIES } from "@/engine/chart";
import { run } from "@/engine/client";
import type { BodyId, Chart } from "@/engine/types";
import { betweenFacts, chartFacts, lifePoints, setFacts, transitFacts, transitQuery } from "./facts";
import type { SavedChart, Settings } from "./model";
import { cap } from "./names";
import { fromIso, iso } from "./time";

export type Call = { id: string; name: string; input: unknown };
export type Answer = { id: string; text: string; failed?: boolean };
const read = (x: unknown): Record<string, unknown> => x && typeof x === "object" && !Array.isArray(x) ? x as Record<string, unknown> : {};
export const field = (call: Call, key: string, most: number) => { const v = read(call.input)[key]; return typeof v === "string" ? v.trim().slice(0, most) : ""; };
/** Midday on a date written as YYYY-MM-DD. */
export function dateOf(call: Call, key: string) {
  const s = field(call, key, 20), y = +s.slice(0, 4), jd = /^\d{4}-\d{2}-\d{2}$/.test(s) ? fromIso(s) : NaN;
  if (!(y >= 1200 && y <= 2399) || iso(jd) !== s) throw new Error(`"${key}" must be a real date from 1200 to 2399, written as YYYY-MM-DD.`);
  return jd;
}
export const AUTOMATIC = ["transits", "sky_on", "progressed_on"];
export async function lookUp(call: Call, c: SavedChart, settings: Settings): Promise<Answer> {
  const i = c.input, segs = i.zodiac.segments, natal = () => run({ kind: "chart", input: i, aspects: settings.aspects });
  try {
    if (call.name === "transits") {
      const range = { from: dateOf(call, "from"), to: dateOf(call, "to") + 1 }; if (range.to <= range.from || range.to - range.from > 733) throw new Error("Give an end date after the start, at most two years later.");
      return { id: call.id, text: transitFacts(await run({ kind: "transits", query: transitQuery(await natal(), i, settings.transits, settings.aspects, range) }), segs, range) };
    }
    if (call.name === "sky_on") {
      const at = dateOf(call, "date") + 0.5, day = iso(at), chart = await natal(), [points] = await run({ kind: "positions", days: [at], bodies: [...BODIES, "node", ...(settings.aspects.bodies ?? [])] as BodyId[], zodiac: i.zodiac, lat: i.lat, lon: i.lon, observer: i.observer, nodes: i.nodes });
      return { id: call.id, text: `The sky at midday on ${day}. The Moon moves about 13° a day.\n${setFacts(points, "Transiting", "sky", day, chart, segs)}` };
    }
    if (call.name === "progressed_on") {
      const at = dateOf(call, "date") + 0.5, day = iso(at), chart = await natal(), ids = lifePoints(settings.aspects, !!i.unknownTime); if (at < chart.jd) throw new Error("That date is before the birth.");
      const life = await run({ kind: "life", input: i, at, aspects: settings.aspects, progressed: ids, arc: ids });
      return { id: call.id, text: `Progressed and solar arc positions on ${day}. The Midheaven is moved by solar arc.\n${setFacts(life.progressed, "Progressed", "progressed", day, chart, segs, 1)}\n${setFacts(life.arc, "Solar arc", "arc", day, chart, segs, 1)}${life.year ? `\n[profection@${day}] Profected year: house ${life.year.house}, ${cap(life.year.sign)}` : ""}` };
    }
    throw new Error("There is no such look-up.");
  } catch (e) { return { id: call.id, text: e instanceof Error ? e.message : "That look-up didn’t work.", failed: true }; }
}
/** Another chart, once the person has allowed it. It is worked out with the open chart's settings, so the two can be compared. */
export async function otherChart(call: Call, c: SavedChart, other: SavedChart, settings: Settings, n: number): Promise<Answer> {
  try {
    const p = await run({ kind: "pair", one: c.input, two: other.input, aspects: settings.aspects }), pre = `other${n}:`;
    return { id: call.id, text: `The person allowed this chart. Its codes begin with ${pre}\n${chartFacts(p.b as Chart, { ...c.input, unknownTime: other.input.unknownTime }, pre)}\nAspects from the open chart to this one\n${betweenFacts(p.between, pre) || "None within the current orbs."}` };
  } catch { return { id: call.id, text: "That chart could not be worked out.", failed: true }; }
}
