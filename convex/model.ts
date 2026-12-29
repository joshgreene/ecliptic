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
    houses: v.union(v.literal("equal"), v.literal("whole"), v.literal("placidus")),
    observer: v.union(v.literal("topocentric"), v.literal("geocentric")), nodes: v.union(v.literal("true"), v.literal("mean")),
  }),
  tags: v.array(v.string()), notes: v.string(), updatedAt: v.number(),
};
const aspect = v.union(...(["conjunction", "semisextile", "semisquare", "sextile", "square", "trine", "sesquisquare", "quincunx", "opposition"] as const).map((s) => v.literal(s)));
const body = v.union(...(["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "chiron", "node", "southnode"] as const).map((s) => v.literal(s)));
export const settingsFields = {
  zodiacs: v.array(zodiac), newCharts: v.optional(v.string()),
  aspects: v.object({ rules: v.array(v.object({ id: aspect, angle: v.number(), orb: v.number(), on: v.boolean() })), nodeOrb: v.number(), declinationOrb: v.number() }),
  transits: v.object({ bodies: v.array(body), types: v.array(aspect), orb: v.number() }),
};
