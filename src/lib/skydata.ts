export type SkyData = { stars: [number, number, number, string?][]; figures: Record<string, number[][]>; borders: number[][]; constellations: [string, number, number, number][] };
export type WorldData = { land: string; borders: string };
const once = <T,>(file: string) => { let p: Promise<T> | undefined; return () => p ??= fetch(`${process.env.NEXT_PUBLIC_ASSETS ?? ""}/${file}`).then((r) => { if (!r.ok) throw new Error(file); return r.json() as Promise<T>; }).catch((e) => { p = undefined; throw e; }); };
export const loadSky = once<SkyData>("sky.json"), loadWorld = once<WorldData>("world.json");
