import { v } from "convex/values";

const segment = v.object({ sign: v.union(...(["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "ophiuchus", "sagittarius", "capricorn", "aquarius", "pisces"] as const).map((s) => v.literal(s))), start: v.number() });
export const zodiac = v.object({
  id: v.string(), name: v.string(), version: v.number(), note: v.optional(v.string()), segments: v.array(segment),
  fiducial: v.union(v.object({ kind: v.literal("tropical") }), v.object({ kind: v.literal("ayanamsha"), mode: v.number() }), v.object({ kind: v.literal("star"), star: v.string(), at: v.number() })),
});
export const chartFields = {
  clientId: v.string(), name: v.string(), place: v.string(), zone: v.union(v.string(), v.null()),
  offsetSource: v.union(v.literal("records"), v.literal("typed")),
  input: v.object({
    date: v.string(), time: v.string(), offset: v.number(), lat: v.number(), lon: v.number(), zodiac,
    houses: v.union(...(["equal", "whole", "placidus", "koch", "porphyry", "regiomontanus", "campanus", "alcabitius", "topocentric", "morinus", "equal-mc"] as const).map((s) => v.literal(s))),
    observer: v.union(v.literal("topocentric"), v.literal("geocentric")), nodes: v.union(v.literal("true"), v.literal("mean")), unknownTime: v.optional(v.literal(true)),
  }),
  tags: v.array(v.string()), notes: v.string(), updatedAt: v.number(),
};
const aspect = v.union(...(["conjunction", "semisextile", "semisquare", "sextile", "square", "trine", "sesquisquare", "quincunx", "opposition"] as const).map((s) => v.literal(s)));
const BODIES = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "chiron", "node", "southnode", "ceres", "pallas", "juno", "vesta", "pholus", "lilith"] as const;
const body = v.union(...BODIES.map((s) => v.literal(s))), point = v.union(...[...BODIES, "asc", "ds", "mc", "ic"].map((s) => v.literal(s as (typeof BODIES)[number] | "asc" | "ds" | "mc" | "ic")));
const transits = v.object({ bodies: v.array(body), types: v.array(aspect), orb: v.number(),
  progressed: v.optional(v.array(point)), arc: v.optional(v.array(point)), moon: v.optional(v.array(v.union(v.literal("phases"), v.literal("eclipses"), v.literal("voids")))), rings: v.optional(v.array(v.union(v.literal("progressed"), v.literal("arc")))),
  own: v.optional(v.array(v.object({ layer: v.union(v.literal("transit"), v.literal("progressed"), v.literal("arc")), body: v.optional(point), orbs: v.array(v.object({ id: aspect, orb: v.number() })) }))), setup: v.optional(v.string()) });
export const settingsFields = {
  zodiacs: v.array(zodiac), newCharts: v.optional(v.string()),
  aspects: v.object({ rules: v.array(v.object({ id: aspect, angle: v.number(), orb: v.number(), on: v.boolean() })), nodeOrb: v.number(), declinationOrb: v.number(), bodies: v.optional(v.array(body)), stars: v.optional(v.boolean()) }),
  transits, setups: v.optional(v.array(v.object({ id: v.string(), name: v.string(), transits }))),
};
