import type { AspectId, AspectSet, BodyId, ChartInput, Layer, OwnOrbs, PointId, Zodiac } from "@/engine/types";
import { DEFAULT_ASPECTS, MAJOR } from "@/engine/aspects";
import { ZODIACS } from "@/engine/zodiac";

/** A saved chart holds the raw inputs and a full copy of its zodiac, so later changes to a zodiac never alter it. */
export type SavedChart = {
  clientId: string; name: string; place: string; zone: string | null;
  offsetSource: "records" | "typed"; input: ChartInput; tags: string[]; notes: string; updatedAt: number; deletedAt?: number;
  /** The client file. */
  readings?: Reading[]; followUp?: { date: string; what: string };
  /** Dates used to test a birth time, and the time first entered when it has been adjusted. An empty time means it was unknown. */
  events?: LifeEvent[]; adjustedFrom?: { date: string; time: string };
};
export type Reading = { id: string; date: string; title: string; notes: string };
export type LifeEvent = { id: string; date: string; what: string };
/** The reader’s own date. */
export const today = () => new Date().toLocaleDateString("en-CA");
export type Settings = { zodiacs: Zodiac[]; /** Id of the zodiac new charts start with. */ newCharts?: string; aspects: AspectSet; transits: TransitSettings; /** Saved ways of looking at transits. */ setups?: Setup[] };
export type Setup = { id: string; name: string; transits: TransitSettings };
/** The later fields are missing in settings saved before they existed; `timing` fills them in. */
export type TransitSettings = { bodies: BodyId[]; types: AspectId[]; orb: number; progressed?: PointId[]; arc?: PointId[]; moon?: MoonLane[]; rings?: ("progressed" | "arc")[]; own?: OwnOrbs[]; /** Id of the setup these came from. */ setup?: string };
export type MoonLane = "phases" | "eclipses" | "voids";
export const timing = (t: TransitSettings) => ({ progressed: ["sun", "moon", "asc", "mc"] as PointId[], arc: [] as PointId[], moon: ["phases", "eclipses", "voids"] as MoonLane[], rings: [] as ("progressed" | "arc")[], own: [] as OwnOrbs[], ...t });
/** The orb that applies to a moving planet and aspect, or none when that aspect is off. */
export const orbFor = (t: TransitSettings, layer: Layer, body: PointId, type: AspectId): number | undefined => {
  const own = t.own?.find((o) => o.layer === layer && o.body === body) ?? t.own?.find((o) => o.layer === layer && !o.body);
  return own ? own.orbs.find((o) => o.id === type)?.orb : t.types.includes(type) ? t.orb : undefined;
};
/** Whether two sets of choices show the same thing, whatever order they were ticked in. */
export const sameTransits = (a: TransitSettings, b: TransitSettings) => { const plain = (t: TransitSettings) => { const { setup, ...x } = timing(t); return JSON.stringify([x.orb, ...[x.bodies, x.types, x.progressed, x.arc, x.moon, x.rings].map((l) => [...l].sort()), x.own.map((o) => JSON.stringify([o.layer, o.body ?? "", o.orbs.map((q) => `${q.id}${q.orb}`).sort()])).sort()]); }; return plain(a) === plain(b); };
export const DEFAULT_SETTINGS: Settings = { zodiacs: [], aspects: DEFAULT_ASPECTS, transits: { bodies: ["mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "chiron"], types: MAJOR, orb: 1 } };
/** An invented moment, so the app never opens empty and never shows a real person. */
export const SAMPLE: SavedChart = {
  clientId: "sample", name: "Midday, New Year’s Day", place: "Greenwich, United Kingdom", zone: "Europe/London", offsetSource: "records", tags: [], notes: "", updatedAt: 0,
  input: { date: "2027-01-01", time: "12:00", offset: 0, lat: 51.4779, lon: 0, zodiac: ZODIACS[0], houses: "equal", observer: "topocentric", nodes: "true" },
};
export const firstZodiac = (s: Settings) => [...s.zodiacs, ...ZODIACS].find((z) => z.id === s.newCharts) ?? s.zodiacs[0] ?? ZODIACS[0];
export const newId = () => crypto.randomUUID();
