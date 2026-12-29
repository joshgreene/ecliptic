import { STARS } from "@/engine/stars";
import type { AspectId, Eclipse, HouseSystem, Layer, Phase, PointId, SignId, TargetId } from "@/engine/types";
export const POINT: Record<TargetId, string> = { ...STARS, zubeneschamali: "Zubeneschamali", ceres: "Ceres", pallas: "Pallas", juno: "Juno", vesta: "Vesta", pholus: "Pholus", lilith: "Black Moon Lilith", sun: "Sun", moon: "Moon", mercury: "Mercury", venus: "Venus", mars: "Mars", jupiter: "Jupiter", saturn: "Saturn", uranus: "Uranus", neptune: "Neptune", pluto: "Pluto", chiron: "Chiron", node: "North Node", southnode: "South Node", asc: "Ascendant", ds: "Descendant", mc: "Midheaven", ic: "Imum Coeli" };
export const SHORT: Partial<Record<TargetId, string>> = { asc: "AC", ds: "DC", mc: "MC", ic: "IC" };
export const ASPECT: Record<AspectId, string> = { conjunction: "conjunct", semisextile: "semisextile", semisquare: "semisquare", sextile: "sextile", square: "square", trine: "trine", sesquisquare: "sesquisquare", quincunx: "quincunx", opposition: "opposite" };
export const ELEMENT: Record<SignId, "fire" | "earth" | "air" | "water" | "none"> = { aries: "fire", leo: "fire", sagittarius: "fire", taurus: "earth", virgo: "earth", capricorn: "earth", gemini: "air", libra: "air", aquarius: "air", cancer: "water", scorpio: "water", pisces: "water", ophiuchus: "none" };
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const degMin = (x: number) => { const m = Math.floor(Math.abs(x) * 60 + 1e-7); return `${Math.floor(m / 60)}° ${String(m % 60).padStart(2, "0")}′`; };
export const HOUSES: Record<HouseSystem, string> = { equal: "Equal, from the Ascendant", whole: "Whole sign", placidus: "Placidus", koch: "Koch", porphyry: "Porphyry", regiomontanus: "Regiomontanus", campanus: "Campanus", alcabitius: "Alcabitius", topocentric: "Topocentric", morinus: "Morinus", "equal-mc": "Equal, from the Midheaven" };
/** "Progressed Moon", "Solar arc Midheaven", or just "Saturn" for the sky itself. */
export const LAYER: Record<Layer, string> = { transit: "", progressed: "Progressed ", arc: "Solar arc " };
export const mover = (layer: Layer, id: PointId) => LAYER[layer] + POINT[id];
export const phaseName = (p: Phase) => p.phase === "new" ? "New Moon" : p.phase === "full" ? "Full Moon" : cap(p.phase);
export const eclipseName = (e: Eclipse) => `${cap(e.type)} eclipse of the ${cap(e.of)}`;
