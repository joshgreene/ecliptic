"use client";
// The public library of zodiacs. It works the same signed in or out; sharing needs an account.
import { createContext, useContext, type ReactNode } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Zodiac } from "@/engine/types";

export type SharedZodiac = { key: string; by: string; zodiac: Zodiac; updatedAt: number; mine: boolean; hidden: boolean };
export type Shared = { entries: SharedZodiac[] | undefined; canShare: boolean; publish: (z: Zodiac, by: string) => Promise<unknown>; unpublish: (zodiacId: string) => Promise<unknown>; report: (key: string) => Promise<unknown> };
export const SharedCtx = createContext<Shared | null>(null);
/** Null when the app runs without a server. */
export const useShared = () => useContext(SharedCtx);

export function SharedProvider({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth(), entries = useQuery(api.zodiacs.list, isLoading ? "skip" : {});
  const publish = useMutation(api.zodiacs.publish), unpublish = useMutation(api.zodiacs.unpublish), report = useMutation(api.zodiacs.report);
  return <SharedCtx.Provider value={{ entries, canShare: isAuthenticated, publish: (zodiac, by) => publish({ zodiac, by }), unpublish: (zodiacId) => unpublish({ zodiacId }), report: (key) => report({ key: key as any }) }}>{children}</SharedCtx.Provider>;
}

const PRE = "library-";
/** The copy that goes into someone's own list. It keeps the entry's version, so a newer one can be offered. */
export const adopt = (e: SharedZodiac): Zodiac => ({ ...e.zodiac, id: PRE + e.key });
export const adopted = (z: Zodiac) => z.id.startsWith(PRE);
export const why = (e: any) => typeof e?.data === "string" ? e.data : "Check your connection and try again.";
