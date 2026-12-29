"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAsk } from "@/lib/ask";
import { useAssistant } from "@/lib/assistant";
import type { useRelations } from "@/lib/relations";
import { useSelection } from "@/lib/selection";
import { day, fromIso } from "@/lib/time";

const plain = (s: string) => s.replace(/\d{4}-\d{2}-\d{2}/g, (d) => day(fromIso(d) + 0.5));
/** What has been chosen, as small tags, with one line on how the things relate that opens to show the rest. */
export function Picked({ r, wide = false }: { r: ReturnType<typeof useRelations>; /** Starts opened out, where there is no chat to make room for. */ wide?: boolean }) {
  const sel = useSelection(), [open, setOpen] = useState(wide), n = sel.picks.length; if (!n) return null;
  // Dates found between them are a link, so there is no need to say there is none.
  const links = r.links.filter((l) => !r.about || l.text !== "No direct link."), top = links[0], dates = r.busy ? "Finding dates." : r.about ? r.dates.length ? `${r.about}: ${r.dates[0].label}` : "Nothing exact or in orb between them." : "";
  const line = n === 1 ? plain(sel.picks[0].detail) : top ? n === 2 || top.code.startsWith("shape:") ? top.text : `${top.label}: ${top.text}` : dates;
  return <section className="picks" aria-label="Selected">
    <div className="pickhead"><ul className="chips">{sel.picks.map((p) => <li key={p.code}><span title={plain(p.detail)}>{p.label}</span><button type="button" aria-label={`Remove ${p.label}`} onClick={() => sel.toggle(p)}>×</button></li>)}</ul>
      <button type="button" className="linkbtn" aria-pressed={sel.many} title="Or hold Shift as you click. On a touch screen, press and hold." onClick={() => sel.setMany(!sel.many)}>{sel.many ? "Adding more" : "Add more"}</button><button type="button" className="linkbtn" onClick={sel.clear}>Clear</button></div>
    {n === 1 ? <p className="pickone">{line}</p> : <button type="button" className="pickline1" aria-expanded={open} aria-label={open ? "Hide how they relate" : `Show how they relate. ${line}`} onClick={() => setOpen(!open)}><span>{open ? "How they relate" : line}</span><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d={open ? "M2 9.5 7 4.5 12 9.5" : "M2 4.5 7 9.5 12 4.5"} fill="none" stroke="currentColor" strokeWidth="2.25" /></svg></button>}
    {n > 1 && open && <div className="pickmore" aria-live="polite">
      {links.length > 0 && <ul className="links">{links.map((l) => <li key={l.code}><b>{l.label}</b><span>{l.text}</span></li>)}</ul>}
      {(r.busy || r.about) && <div><h3 className="label">{r.about}</h3>{r.busy ? <p className="caption">Finding dates.</p> : r.dates.length ? <ul className="links">{r.dates.map((p) => <li key={p.code}><button className="linkbtn" {...sel.button(p)} onClick={() => sel.add([p])} aria-label={`Add ${p.label}`}>{p.label}</button><span>{plain(p.detail)}</span></li>)}</ul> : <p className="caption">Nothing exact or in orb between them, with the planets and orbs you use on Transits.</p>}</div>}
    </div>}
  </section>;
}
/** Opens the panel, and says how many things are chosen. It follows down the page only while something is. */
export function PanelButton() {
  const sel = useSelection(), ask = useAsk(), canAsk = useCanAsk(), path = usePathname(), box = useRef<HTMLSpanElement>(null), [away, setAway] = useState(false), n = sel.picks.length, shown = canAsk || n > 0 || ask.open;
  useEffect(() => { if (!box.current) return; const o = new IntersectionObserver(([e]) => setAway(!e.isIntersecting)); o.observe(box.current); return () => o.disconnect(); }, [path]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]") && !(e.target as Element).closest?.("input,textarea,select,.ask")) sel.clear(); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, [sel]);
  const name = canAsk ? "Ask" : "Selected", button = (cls: string) => <button className={cls} aria-pressed={ask.open} aria-label={n ? canAsk ? `Ask, ${n} selected` : `${n} selected` : name} onClick={() => ask.setOpen(!ask.open)}>{name}{n > 0 && <span className="count">{n}</span>}</button>;
  return <><span ref={box} className="panelbtn">{shown && button("btn")}</span>{away && n > 0 && !ask.open && button("btn primary askfloat")}</>;
}
/** The assistant shows to people who can use it, or ask to. */
export const useCanAsk = () => { const a = useAssistant()?.status; return !!a && (a.admin || a.ready && a.on || a.status === "on"); };
