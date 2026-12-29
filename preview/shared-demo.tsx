// The zodiac library kept in memory, so its screens can be tried and tested with no server.
import { createContext, useContext, useState, type ReactNode } from "react";
import { ZODIACS } from "@/engine/zodiac";
import type { Shared, SharedZodiac } from "../src/lib/shared";
import type { Zodiac } from "@/engine/types";
const entry = (key: string, by: string, zodiac: Zodiac, mine = false): SharedZodiac => ({ key, by, zodiac, updatedAt: 0, mine, hidden: false });
const uneven = [0, 20, 55, 85, 110, 140, 187, 205, 220, 240, 270, 300, 320];
const START = [
  entry("a", "", { id: "a", name: "Thirteen uneven signs", version: 1, note: "An invented example with Ophiuchus.", fiducial: { kind: "star", star: "Sheratan", at: 3 }, segments: ZODIACS[0].segments.map((s, i) => ({ sign: s.sign, start: uneven[i] })) }),
  entry("b", "Invented Person", { ...ZODIACS[3], id: "b", name: "Twelve equal signs", note: undefined }),
];
const Ctx = createContext<Shared | null>(null);
export const useShared = () => useContext(Ctx);
export function SharedProvider({ children }: { children: ReactNode }) {
  const [entries, set] = useState(START);
  return <Ctx.Provider value={{ links: [], saveLink: async () => { throw new Error("Links work only in the full app."); }, stopLink: async () => {}, entries, canShare: true, publish: async (z, by) => set((e) => [entry(z.id, by, z, true), ...e.filter((x) => x.key !== z.id)]), unpublish: async (id) => set((e) => e.filter((x) => x.key !== id)), report: async () => {} }}>{children}</Ctx.Provider>;
}
export const useSharedChart = () => null;
export const adopt = (e: SharedZodiac): Zodiac => ({ ...e.zodiac, id: `library-${e.key}` });
export const adopted = (z: Zodiac) => z.id.startsWith("library-");
export const why = (e: any) => String(e?.message ?? e);
