"use client";
// One selection for the whole app. Click to choose one thing, Shift-click to add more, or press and hold on a touch screen.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { useLibrary } from "./library";
import type { Pick } from "./picks";

export const MOST_PICKS = 12;
type Handlers = { "data-pick": string; onClick: (e: MouseEvent) => void; onPointerDown: (e: PointerEvent) => void; onPointerMove: (e: PointerEvent) => void; onPointerUp: () => void; onPointerCancel: () => void; onContextMenu: (e: MouseEvent) => void };
type Selection = {
  picks: Pick[]; has: (p: Pick | string) => boolean; /** Adding goes on until the selection is cleared. */ many: boolean; setMany: (m: boolean) => void;
  only: (p: Pick) => void; toggle: (p: Pick) => void; add: (list: Pick[]) => void; clear: () => void; /** Lets go of what came from a drawing that has since changed. */ drop: (ns: string) => void;
  /** For something drawn as its own control, such as a mark on the wheel. `then` runs when it is chosen by itself. */
  item: (p: Pick, then?: () => void) => Handlers & { role: "button"; tabIndex: number; "aria-pressed": boolean; onKeyDown: (e: KeyboardEvent) => void };
  /** For a table row, whose first cell holds a button of its own for the keyboard. */
  row: (p: Pick, then?: () => void) => Handlers & { className: string };
  /** For a real button. */
  button: (p: Pick, then?: () => void) => Handlers & { type: "button"; "aria-pressed": boolean };
};
const Ctx = createContext<Selection | null>(null);
export const useSelection = () => { const s = useContext(Ctx); if (!s) throw new Error("No selection"); return s; };

export function SelectionProvider({ children }: { children: ReactNode }) {
  const { current: c, ready } = useLibrary(), [picks, setPicks] = useState<Pick[]>([]), [many, setMany] = useState(false), latest = useRef({ picks, many }); latest.current = { picks, many };
  const chart = ready ? c.clientId + JSON.stringify(c.input) : "";
  // What was chosen on one chart, or before its birth details or zodiac changed, says nothing about the next.
  useEffect(() => { setPicks([]); setMany(false); }, [chart]);
  const same = (a: Pick, b: Pick) => a.code === b.code || !!a.twin && a.twin === b.twin;
  const clear = useCallback(() => { setPicks([]); setMany(false); }, []), only = useCallback((p: Pick) => setPicks([p]), []);
  const add = useCallback((list: Pick[]) => setPicks((l) => [...l, ...list.filter((p) => !l.some((x) => same(x, p)))].slice(-MOST_PICKS)), []);
  const toggle = useCallback((p: Pick) => { if (latest.current.picks.length === 1 && same(latest.current.picks[0], p)) setMany(false); setPicks((l) => l.some((x) => same(x, p)) ? l.filter((x) => !same(x, p)) : [...l, p].slice(-MOST_PICKS)); }, []);
  const drop = useCallback((ns: string) => setPicks((l) => l.some((p) => p.code.startsWith(ns)) ? l.filter((p) => !p.code.startsWith(ns)) : l), []);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number }>(undefined), held = useRef(false);
  const value = useMemo<Selection>(() => {
    const has = (p: Pick | string) => typeof p === "string" ? picks.some((x) => x.code === p) : picks.some((x) => same(x, p));
    const choose = (p: Pick, more: boolean, then?: () => void) => {
      if (more || latest.current.many) return toggle(p);
      const { picks: l } = latest.current; if (l.length === 1 && same(l[0], p) && !then) return clear();
      only(p); then?.();
    };
    const cancel = () => clearTimeout(hold.current?.timer);
    const on = (p: Pick, then?: () => void): Handlers => ({
      "data-pick": p.code,
      onClick: (e) => { e.stopPropagation(); if (held.current) { held.current = false; return; } choose(p, e.shiftKey || e.metaKey || e.ctrlKey, then); },
      onPointerDown: (e) => { held.current = false; if (e.shiftKey) e.preventDefault(); if (e.pointerType !== "touch") return; e.stopPropagation(); cancel(); hold.current = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { held.current = true; setMany(true); add([p]); navigator.vibrate?.(10); }, 450) }; },
      onPointerMove: (e) => { const h = hold.current; if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) cancel(); }, onPointerUp: cancel, onPointerCancel: cancel,
      onContextMenu: (e) => { if ((e.nativeEvent as globalThis.PointerEvent).pointerType === "touch" || held.current) e.preventDefault(); },
    });
    return { picks, many, setMany, has, only, toggle, add, clear, drop,
      item: (p, then) => ({ ...on(p, then), role: "button", tabIndex: 0, "aria-pressed": has(p), onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); choose(p, e.shiftKey, then); } } }),
      row: (p, then) => ({ ...on(p, then), className: has(p) ? "pickrow on" : "pickrow" }), button: (p, then) => ({ ...on(p, then), type: "button", "aria-pressed": has(p) }) };
  }, [picks, many, only, toggle, add, clear, drop]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
