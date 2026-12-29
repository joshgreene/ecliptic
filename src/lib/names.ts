import type { AspectId, PointId, SignId } from "@/engine/types";
export const POINT: Record<PointId, string> = { sun: "Sun", moon: "Moon", mercury: "Mercury", venus: "Venus", mars: "Mars", jupiter: "Jupiter", saturn: "Saturn", uranus: "Uranus", neptune: "Neptune", pluto: "Pluto", chiron: "Chiron", node: "North Node", southnode: "South Node", asc: "Ascendant", ds: "Descendant", mc: "Midheaven", ic: "Imum Coeli" };
export const SHORT: Partial<Record<PointId, string>> = { asc: "AC", ds: "DC", mc: "MC", ic: "IC" };
export const ASPECT: Record<AspectId, string> = { conjunction: "conjunct", semisextile: "semisextile", semisquare: "semisquare", sextile: "sextile", square: "square", trine: "trine", sesquisquare: "sesquisquare", quincunx: "quincunx", opposition: "opposite" };
export const ELEMENT: Record<SignId, "fire" | "earth" | "air" | "water" | "none"> = { aries: "fire", leo: "fire", sagittarius: "fire", taurus: "earth", virgo: "earth", capricorn: "earth", gemini: "air", libra: "air", aquarius: "air", cancer: "water", scorpio: "water", pisces: "water", ophiuchus: "none" };
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const degMin = (x: number) => { const m = Math.floor(Math.abs(x) * 60 + 1e-7); return `${Math.floor(m / 60)}° ${String(m % 60).padStart(2, "0")}′`; };
