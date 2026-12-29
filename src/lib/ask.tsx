"use client";
// Links the screen someone is looking at with the Ask panel beside it.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
/** `text` is what the screen shows, in words. `selected` is the code of what is chosen on it. `pick` shows a code on the screen. */
export type Screen = { text: () => string; selected?: string; pick?: (code: string) => void };
type Ask = { open: boolean; setOpen: (o: boolean) => void; about?: string; setAbout: (code?: string) => void; screen: RefObject<Screen | null> };
const Ctx = createContext<Ask | null>(null);
export function AskProvider({ children }: { children: ReactNode }) { const [open, setOpen] = useState(false), [about, setAbout] = useState<string>(), screen = useRef<Screen | null>(null); return <Ctx.Provider value={{ open, setOpen, about, setAbout, screen }}>{children}</Ctx.Provider>; }
export const useAsk = () => { const a = useContext(Ctx); if (!a) throw new Error("No panel"); return a; };
/** Called by a screen to say what it shows. */
export function useScreen(s: Screen | null) {
  const { screen, open, setAbout } = useAsk(), chosen = s?.selected;
  useEffect(() => { screen.current = s; });
  useEffect(() => () => { screen.current = null; }, [screen]);
  // Choosing something while the panel is open makes the next question about it.
  useEffect(() => { if (open) setAbout(chosen); }, [open, chosen, setAbout]);
}
