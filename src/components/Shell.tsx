"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { LibraryProvider, useLibrary } from "@/lib/library";
import { KeepOffline } from "@/lib/offline";
import { AskProvider, useAsk } from "@/lib/ask";
import { useAssistant } from "@/lib/assistant";
import { AskPanel } from "./AskPanel";
import { ChartForm } from "./ChartForm";

const TABS = [["/", "Chart"], ["/transits", "Transits"], ["/returns", "Returns"], ["/people", "Two people"], ["/calendar", "Calendar"], ["/sky", "Sky"], ["/map", "Map"], ["/library", "Library"], ["/settings", "Settings"]] as const;
function Bar() {
  const path = usePathname(), ask = useAsk(), assistant = useAssistant(), canAsk = !!assistant?.status && (assistant.status.admin || assistant.status.ready && assistant.status.on || assistant.status.status === "on"), { account, problem, clearProblem } = useLibrary(), [adding, setAdding] = useState(false), [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  const flip = () => { const t = dark ? "light" : "dark"; document.documentElement.dataset.theme = t; try { localStorage.setItem("astro.theme", t); } catch {} setDark(!dark); };
  // A presentation, or a client’s page, shows the chart and nothing else.
  if (path === "/present" || path === "/shared") return null;
  return <>
    <header className="bar noprint">
      <svg width="32" height="32" viewBox="0 0 64 64" aria-hidden="true"><path d="M34.92 8.18A24 24 0 0 1 29.08 55.82M23.40 54.41A24 24 0 0 1 12.83 17.56M16.90 13.35A24 24 0 0 1 29.08 8.18" fill="none" stroke="var(--ink)" strokeWidth="9" /><circle cx="32" cy="32" r="9.5" fill="var(--sun)" /></svg>
      <span className="brandname">Ecliptic</span>
      <nav aria-label="Main">{TABS.map(([href, name]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{name}</Link>)}</nav>
      <div className="right">
        <button className="btn quiet" onClick={flip}>{dark ? "Day" : "Night"}</button>
        {account.state === "out" && <button className="btn" onClick={account.signIn}>Sign in</button>}
        {account.state === "in" && <button className="btn quiet" onClick={account.manage}>Account</button>}
        {account.state === "offline" && <span className="caption">Offline</span>}
        {canAsk && <button className="btn" aria-pressed={ask.open} onClick={() => ask.setOpen(!ask.open)}>Ask</button>}
        <button className="btn primary" onClick={() => setAdding(true)}>New chart</button>
      </div>
    </header>
    {problem && <div className="notice error noprint" role="alert"><span>{problem}</span><button className="btn quiet" onClick={clearProblem}>Dismiss</button></div>}
    {adding && <ChartForm onClose={() => setAdding(false)} />}
  </>;
}
export function Shell({ children }: { children: ReactNode }) { return <LibraryProvider><AskProvider><KeepOffline /><Bar /><main>{children}</main><AskPanel /></AskProvider></LibraryProvider>; }
