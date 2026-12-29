"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ClerkProvider, useAuth, useClerk, useUser } from "@clerk/nextjs";
import { ConvexReactClient, useConvexAuth, useMutation, useQuery } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { api } from "../../convex/_generated/api";
import { SharedProvider } from "./shared";
import { DEFAULT_SETTINGS, SAMPLE, type SavedChart, type Settings } from "./model";

export type Account = { state: "off" | "loading" | "out" | "in"; label?: string; signIn: () => void; signOut: () => void; manage: () => void };
type Library = {
  ready: boolean; charts: SavedChart[]; deleted: SavedChart[]; settings: Settings; account: Account; problem?: string; clearProblem: () => void;
  save: (c: SavedChart) => void; remove: (id: string) => void; restore: (id: string) => void; saveSettings: (s: Settings) => void; erase: () => Promise<void>;
  current: SavedChart; open: (id: string) => void;
};
const Ctx = createContext<Library | null>(null);
export const useLibrary = () => { const l = useContext(Ctx); if (!l) throw new Error("No library"); return l; };

const read = <T,>(key: string, or: T): T => { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) as T : or; } catch { return or; } };
const KEY = { charts: "astro.charts", settings: "astro.settings", current: "astro.current" };

type Store = Omit<Library, "current" | "open" | "account" | "problem" | "clearProblem">;
function useCurrent(charts: SavedChart[]) {
  const [id, setId] = useState("sample");
  useEffect(() => setId(read(KEY.current, "sample")), []);
  const open = useCallback((x: string) => { setId(x); localStorage.setItem(KEY.current, JSON.stringify(x)); }, []);
  return { current: charts.find((c) => c.clientId === id) ?? charts[0] ?? SAMPLE, open };
}

/** Charts kept in this browser. Used before signing in, and when accounts are not set up. */
function useLocalStore(fail: (m: string) => void): Store & { clear: () => void } {
  const [ready, setReady] = useState(false), [all, setAll] = useState<SavedChart[]>([]), [settings, setSettings] = useState(DEFAULT_SETTINGS);
  useEffect(() => { setAll(read<SavedChart[]>(KEY.charts, []).filter((c) => !c.deletedAt || c.deletedAt > Date.now() - 30 * 86400e3)); setSettings({ ...DEFAULT_SETTINGS, ...read(KEY.settings, {}) }); setReady(true); }, []);
  const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { fail("This browser could not save your change. It may be out of space or in private mode."); } };
  const change = (f: (a: SavedChart[]) => SavedChart[]) => setAll((a) => { const n = f(a); write(KEY.charts, n); return n; });
  return {
    ready, settings, charts: all.filter((c) => !c.deletedAt).sort((a, b) => b.updatedAt - a.updatedAt), deleted: all.filter((c) => c.deletedAt),
    save: (c) => change((a) => [c, ...a.filter((x) => x.clientId !== c.clientId)]),
    remove: (id) => change((a) => a.map((c) => c.clientId === id ? { ...c, deletedAt: Date.now() } : c)),
    restore: (id) => change((a) => a.map((c) => c.clientId === id ? { ...c, deletedAt: undefined } : c)),
    saveSettings: (s) => { setSettings(s); write(KEY.settings, s); },
    erase: async () => { for (const k of Object.values(KEY)) localStorage.removeItem(k); setAll([]); setSettings(DEFAULT_SETTINGS); },
    clear: () => { localStorage.removeItem(KEY.charts); localStorage.removeItem(KEY.settings); setAll([]); },
  };
}

function LocalLibrary({ children, account }: { children: ReactNode; account: Account }) {
  const [problem, setProblem] = useState<string>();
  const store = useLocalStore(setProblem), cur = useCurrent(store.charts);
  return <Ctx.Provider value={{ ...store, ...cur, account, problem, clearProblem: () => setProblem(undefined) }}>{children}</Ctx.Provider>;
}

function CloudLibrary({ children, account }: { children: ReactNode; account: Account }) {
  const [problem, setProblem] = useState<string>();
  const local = useLocalStore(setProblem);
  const charts = useQuery(api.charts.list), deleted = useQuery(api.charts.deleted), remote = useQuery(api.settings.get);
  const save = useMutation(api.charts.save).withOptimisticUpdate((s, { chart }) => { const l = s.getQuery(api.charts.list, {}); if (l) s.setQuery(api.charts.list, {}, [chart, ...l.filter((c) => c.clientId !== chart.clientId)]); });
  const remove = useMutation(api.charts.remove), restore = useMutation(api.charts.restore), eraseAll = useMutation(api.account.erase);
  const saveSettings = useMutation(api.settings.save).withOptimisticUpdate((s, { settings }) => s.setQuery(api.settings.get, {}, settings));
  const guard = <T,>(p: Promise<T>) => { p.catch((e) => setProblem(`That change was not saved. ${e?.data ?? "Check your connection and try again."}`)); };
  const strip = ({ deletedAt, ...c }: SavedChart) => c;

  // Signing up keeps the work done before signing in. The local copy goes only once the account has it.
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current || !local.ready || !charts || remote === undefined) return;
    moved.current = true;
    if (!local.charts.length && !localStorage.getItem(KEY.settings)) return;
    const have = new Set(charts.map((c) => c.clientId));
    guard((async () => {
      for (const c of local.charts) if (!have.has(c.clientId)) await save({ chart: strip(c) });
      if (!remote && localStorage.getItem(KEY.settings)) await saveSettings({ settings: local.settings });
      local.clear();
    })());
  });
  const live = useMemo(() => [...(charts ?? [])].sort((a, b) => b.updatedAt - a.updatedAt) as SavedChart[], [charts]);
  const cur = useCurrent(live);
  return <Ctx.Provider value={{
    ready: !!charts && remote !== undefined, charts: live, deleted: (deleted ?? []) as SavedChart[], settings: remote ?? DEFAULT_SETTINGS, account, ...cur,
    problem, clearProblem: () => setProblem(undefined),
    save: (c) => guard(save({ chart: strip(c) })), remove: (id) => guard(remove({ clientId: id })), restore: (id) => guard(restore({ clientId: id })),
    saveSettings: (s) => guard(saveSettings({ settings: s })), erase: async () => { await eraseAll({}); await local.erase(); },
  }}>{children}</Ctx.Provider>;
}

const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const convex = convexUrl && clerkKey ? new ConvexReactClient(convexUrl) : null;
const nothing = () => {};

function WithAccount({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth(), clerk = useClerk(), { user } = useUser();
  const account: Account = {
    state: isLoading ? "loading" : isAuthenticated ? "in" : "out", label: user?.primaryEmailAddress?.emailAddress,
    signIn: () => clerk.openSignIn(), signOut: () => void clerk.signOut(), manage: () => clerk.openUserProfile(),
  };
  // Keyed by person, so one account's data is never left on screen for another.
  return isAuthenticated ? <CloudLibrary key={user?.id} account={account}>{children}</CloudLibrary> : <LocalLibrary account={account}>{children}</LocalLibrary>;
}
export function LibraryProvider({ children }: { children: ReactNode }) {
  if (!convex) return <LocalLibrary account={{ state: "off", signIn: nothing, signOut: nothing, manage: nothing }}>{children}</LocalLibrary>;
  return <ClerkProvider><ConvexProviderWithClerk client={convex} useAuth={useAuth}><SharedProvider><WithAccount>{children}</WithAccount></SharedProvider></ConvexProviderWithClerk></ClerkProvider>;
}
