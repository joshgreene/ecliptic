"use client";
// Links the screen someone is looking at with the Ask panel beside it. What they have chosen is in selection.tsx.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
/** `text` is what the screen shows, in words. `go` moves the screen to something in an answer, such as a date. */
export type Screen = { text: () => string; go?: (code: string) => void };
type Ask = { open: boolean; setOpen: (o: boolean) => void; screen: RefObject<Screen | null> };
const Ctx = createContext<Ask | null>(null);
export function AskProvider({ children }: { children: ReactNode }) { const [open, setOpen] = useState(false), screen = useRef<Screen | null>(null); return <Ctx.Provider value={{ open, setOpen, screen }}>{children}</Ctx.Provider>; }
export const useAsk = () => { const a = useContext(Ctx); if (!a) throw new Error("No panel"); return a; };
/** Called by a screen to say what it shows. */
export function useScreen(s: Screen | null) { const { screen } = useAsk(); useEffect(() => { screen.current = s; }); useEffect(() => () => { screen.current = null; }, [screen]); }
