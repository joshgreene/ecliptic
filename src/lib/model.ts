import type { AspectId, AspectSet, BodyId, ChartInput, Zodiac } from "@/engine/types";
import { DEFAULT_ASPECTS, MAJOR } from "@/engine/aspects";
import { ZODIACS } from "@/engine/zodiac";

/** A saved chart holds the raw inputs and a full copy of its zodiac, so later changes to a zodiac never alter it. */
export type SavedChart = {
  clientId: string; name: string; place: string; zone: string | null;
  offsetSource: "records" | "typed"; input: ChartInput; tags: string[]; notes: string; updatedAt: number; deletedAt?: number;
};
export type Settings = { zodiacs: Zodiac[]; /** Id of the zodiac new charts start with. */ newCharts?: string; aspects: AspectSet; transits: { bodies: BodyId[]; types: AspectId[]; orb: number } };
export const DEFAULT_SETTINGS: Settings = { zodiacs: [], aspects: DEFAULT_ASPECTS, transits: { bodies: ["mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "chiron"], types: MAJOR, orb: 1 } };
/** An invented moment, so the app never opens empty and never shows a real person. */
export const SAMPLE: SavedChart = {
  clientId: "sample", name: "Midday, New Year’s Day", place: "Greenwich, United Kingdom", zone: "Europe/London", offsetSource: "records", tags: [], notes: "", updatedAt: 0,
  input: { date: "2027-01-01", time: "12:00", offset: 0, lat: 51.4779, lon: 0, zodiac: ZODIACS[0], houses: "equal", observer: "topocentric", nodes: "true" },
};
export const firstZodiac = (s: Settings) => [...s.zodiacs, ...ZODIACS].find((z) => z.id === s.newCharts) ?? s.zodiacs[0] ?? ZODIACS[0];
export const newId = () => crypto.randomUUID();
