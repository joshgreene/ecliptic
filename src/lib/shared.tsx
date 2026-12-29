"use client";
// The public library of zodiacs. It works the same signed in or out; sharing needs an account.
import { createContext, useContext, type ReactNode } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { AspectSet, Zodiac } from "@/engine/types";
import type { SavedChart } from "./model";

export type SharedZodiac = { key: string; by: string; zodiac: Zodiac; updatedAt: number; mine: boolean; hidden: boolean };
/** A private link to one chart, as its maker sees it. `readings` holds the ids of the ones included. */
export type ClientLink = { clientId: string; token: string; title: string; words: string; readings: string[]; updatedAt: number };
export type SharedChart = { title: string; words: string; readings: { date: string; title: string; notes: string }[]; chart: Pick<SavedChart, "place" | "zone" | "offsetSource" | "input" | "adjustedFrom">; aspects?: AspectSet; updatedAt: number };
export type Shared = { links: ClientLink[] | undefined; saveLink: (l: Omit<ClientLink, "updatedAt">) => Promise<unknown>; stopLink: (clientId: string) => Promise<unknown>; entries: SharedZodiac[] | undefined; canShare: boolean; publish: (z: Zodiac, by: string) => Promise<unknown>; unpublish: (zodiacId: string) => Promise<unknown>; report: (key: string) => Promise<unknown> };
export const SharedCtx = createContext<Shared | null>(null);
/** Null when the app runs without a server. */
export const useShared = () => useContext(SharedCtx);

export function SharedProvider({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth(), entries = useQuery(api.zodiacs.list, isLoading ? "skip" : {});
  const publish = useMutation(api.zodiacs.publish), unpublish = useMutation(api.zodiacs.unpublish), report = useMutation(api.zodiacs.report);
  const links = useQuery(api.shares.list, isAuthenticated ? {} : "skip"), saveLink = useMutation(api.shares.save), stopLink = useMutation(api.shares.stop);
  return <SharedCtx.Provider value={{ links, saveLink: ({ clientId, token, title, words, readings }) => saveLink({ clientId, token, title, words, readings }), stopLink: (clientId) => stopLink({ clientId }), entries, canShare: isAuthenticated, publish: (zodiac, by) => publish({ zodiac, by }), unpublish: (zodiacId) => unpublish({ zodiacId }), report: (key) => report({ key: key as any }) }}>{children}</SharedCtx.Provider>;
}

/** Undefined while it opens, null when the link doesn’t work. */
export function useSharedChart(token: string | undefined): SharedChart | null | undefined {
  // Whether there is a server never changes while the app is open, so the hooks below always run in the same order.
  if (!useShared()) return null;
  const got = useQuery(api.shares.view, token ? { token } : "skip");
  return token === "" ? null : got;
}

const PRE = "library-";
/** The copy that goes into someone's own list. It keeps the entry's version, so a newer one can be offered. */
export const adopt = (e: SharedZodiac): Zodiac => ({ ...e.zodiac, id: PRE + e.key });
export const adopted = (z: Zodiac) => z.id.startsWith(PRE);
export const why = (e: any) => typeof e?.data === "string" ? e.data : "Check your connection and try again.";
