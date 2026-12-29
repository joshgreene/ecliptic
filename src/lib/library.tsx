"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ClerkProvider, useAuth, useClerk, useUser } from "@clerk/nextjs";
import { ConvexReactClient, useConvexAuth, useMutation, useQuery } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { api } from "../../convex/_generated/api";
import { useOnline } from "./offline";
import { SharedProvider } from "./shared";
import { DEFAULT_SETTINGS, SAMPLE, type SavedChart, type Settings } from "./model";

export type Account = { state: "off" | "loading" | "out" | "in" | "offline"; label?: string; signIn: () => void; signOut: () => void; manage: () => void };
type Library = {
  ready: boolean; charts: SavedChart[]; deleted: SavedChart[]; settings: Settings; account: Account; problem?: string; clearProblem: () => void;
  save: (c: SavedChart) => void; remove: (id: string) => void; restore: (id: string) => void; saveSettings: (s: Settings) => void; erase: () => Promise<void>;
  current: SavedChart; open: (id: string) => void;
};
const Ctx = createContext<Library | null>(null);
export const useLibrary = () => { const l = useContext(Ctx); if (!l) throw new Error("No library"); return l; };

const read = <T,>(key: string, or: T): T => { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) as T : or; } catch { return or; } };
/** `mirror` is a copy of the signed-in person’s charts for use offline, and `queue` holds their changes until the account has them. */
const KEY = { mirror: "astro.mirror", queue: "astro.queue", charts: "astro.charts", settings: "astro.settings", current: "astro.current" };

type Mirror = { who: string; charts: SavedChart[]; settings: Settings | null };
type Op = { id: string; who: string } & ({ kind: "save"; chart: SavedChart } | { kind: "remove" | "restore"; clientId: string } | { kind: "settings"; settings: Settings });
const queue = {
  all: () => read<Op[]>(KEY.queue, []),
  put: (l: Op[]) => { try { if (l.length) localStorage.setItem(KEY.queue, JSON.stringify(l)); else localStorage.removeItem(KEY.queue); } catch { /* Out of space. The change still goes to the account when there is a connection. */ } },
  // A newer save of the same chart replaces the older one.
  add: (o: Op) => queue.put([...queue.all().filter((x) => !(x.who === o.who && (o.kind === "save" && x.kind === "save" && x.chart.clientId === o.chart.clientId || o.kind === "settings" && x.kind === "settings"))), o]),
  done: (id: string) => queue.put(queue.all().filter((x) => x.id !== id)),
};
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

/** What a signed-in person sees with no connection: their charts as last seen here. Changes wait in the queue. */
function OfflineLibrary({ children, account }: { children: ReactNode; account: Account }) {
  const [problem, setProblem] = useState<string>(), [m, setM] = useState<Mirror>(() => read<Mirror>(KEY.mirror, { who: "", charts: [], settings: null }));
  const change = (n: Mirror, op: Op) => { setM(n); queue.add(op); try { localStorage.setItem(KEY.mirror, JSON.stringify(n)); } catch { setProblem("This browser could not save your change. It may be out of space."); } };
  const op = () => ({ id: crypto.randomUUID(), who: m.who }), live = useMemo(() => m.charts.filter((c) => !c.deletedAt).sort((a, b) => b.updatedAt - a.updatedAt), [m]), cur = useCurrent(live);
  // Signing in needs a fresh page. It waits until no form is open, so nothing half typed is lost.
  useEffect(() => { const back = () => { if (navigator.onLine && !document.querySelector("dialog[open]")) location.reload(); }; addEventListener("online", back); const t = setInterval(back, 20000); return () => { removeEventListener("online", back); clearInterval(t); }; }, []);
  return <Ctx.Provider value={{
    ready: true, charts: live, deleted: m.charts.filter((c) => c.deletedAt), settings: { ...DEFAULT_SETTINGS, ...m.settings }, account, ...cur, problem, clearProblem: () => setProblem(undefined),
    save: (chart) => change({ ...m, charts: [chart, ...m.charts.filter((c) => c.clientId !== chart.clientId)] }, { ...op(), kind: "save", chart }),
    remove: (clientId) => change({ ...m, charts: m.charts.map((c) => c.clientId === clientId ? { ...c, deletedAt: Date.now() } : c) }, { ...op(), kind: "remove", clientId }),
    restore: (clientId) => change({ ...m, charts: m.charts.map((c) => c.clientId === clientId ? { ...c, deletedAt: undefined } : c) }, { ...op(), kind: "restore", clientId }),
    saveSettings: (settings) => change({ ...m, settings }, { ...op(), kind: "settings", settings }),
    erase: async () => { throw new Error("offline"); },
  }}>{children}</Ctx.Provider>;
}

function CloudLibrary({ children, account, who }: { children: ReactNode; account: Account; who: string }) {
  const [problem, setProblem] = useState<string>();
  const local = useLocalStore(setProblem);
  const charts = useQuery(api.charts.list), deleted = useQuery(api.charts.deleted), remote = useQuery(api.settings.get);
  const save = useMutation(api.charts.save).withOptimisticUpdate((s, { chart }) => { const l = s.getQuery(api.charts.list, {}); if (l) s.setQuery(api.charts.list, {}, [chart, ...l.filter((c) => c.clientId !== chart.clientId)]); });
  const remove = useMutation(api.charts.remove), restore = useMutation(api.charts.restore), eraseAll = useMutation(api.account.erase);
  const saveSettings = useMutation(api.settings.save).withOptimisticUpdate((s, { settings }) => s.setQuery(api.settings.get, {}, settings));
  const guard = <T,>(p: Promise<T>) => { p.catch((e) => setProblem(`That change was not saved. ${e?.data ?? "Check your connection and try again."}`)); };
  const strip = ({ deletedAt, ...c }: SavedChart) => c;
  const send = (o: Op): Promise<unknown> => o.kind === "save" ? save({ chart: strip(o.chart) }) : o.kind === "settings" ? saveSettings({ settings: o.settings }) : (o.kind === "remove" ? remove : restore)({ clientId: o.clientId });
  // Each change is written here first, so closing the page before it reaches the account loses nothing.
  const make = (x: { kind: "save"; chart: SavedChart } | { kind: "remove" | "restore"; clientId: string } | { kind: "settings"; settings: Settings }) => { const o = { ...x, id: crypto.randomUUID(), who } as Op; queue.add(o); guard(send(o).finally(() => queue.done(o.id))); };
  const caught = useRef(false);
  useEffect(() => {
    if (caught.current || !charts || remote === undefined) return;
    caught.current = true;
    guard((async () => { for (const o of queue.all().filter((x) => x.who === who)) {
      // Someone may have changed the same chart on another device since. The newer change wins.
      const theirs = o.kind === "save" && charts.find((c) => c.clientId === o.chart.clientId);
      if (!(theirs && theirs.updatedAt > (o as { chart: SavedChart }).chart.updatedAt)) await send(o);
      queue.done(o.id);
    } })());
  });
  useEffect(() => { if (charts && remote !== undefined) try { localStorage.setItem(KEY.mirror, JSON.stringify({ who, charts, settings: remote } satisfies Mirror)); } catch { /* No room for an offline copy. */ } }, [charts, remote, who]);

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
    save: (chart) => make({ kind: "save", chart }), remove: (clientId) => make({ kind: "remove", clientId }), restore: (clientId) => make({ kind: "restore", clientId }),
    saveSettings: (settings) => make({ kind: "settings", settings }), erase: async () => { await eraseAll({}); await local.erase(); },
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
  const online = useOnline(), [late, setLate] = useState(false), [mirrored, setMirrored] = useState(false);
  useEffect(() => { setMirrored(!!localStorage.getItem(KEY.mirror)); const t = setTimeout(() => setLate(true), 8000); return () => clearTimeout(t); }, []);
  // Signed out for certain, so this device should not go on showing the account's charts.
  useEffect(() => { if (clerk.loaded && !clerk.user && online) { localStorage.removeItem(KEY.mirror); setMirrored(false); } }, [clerk.loaded, clerk.user, online]);
  if (isLoading && mirrored && (!online || late)) return <OfflineLibrary account={{ ...account, state: "offline" }}>{children}</OfflineLibrary>;
  return isAuthenticated && user ? <CloudLibrary key={user.id} who={user.id} account={account}>{children}</CloudLibrary> : <LocalLibrary account={account}>{children}</LocalLibrary>;
}
export function LibraryProvider({ children }: { children: ReactNode }) {
  if (!convex) return <LocalLibrary account={{ state: "off", signIn: nothing, signOut: nothing, manage: nothing }}>{children}</LocalLibrary>;
  return <ClerkProvider><ConvexProviderWithClerk client={convex} useAuth={useAuth}><SharedProvider><WithAccount>{children}</WithAccount></SharedProvider></ConvexProviderWithClerk></ClerkProvider>;
}
