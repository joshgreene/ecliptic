"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAsk } from "@/lib/ask";
import { useAssistant } from "@/lib/assistant";
import { useRelations } from "@/lib/relations";
import { useSelection } from "@/lib/selection";
import { day, fromIso } from "@/lib/time";

const plain = (s: string) => s.replace(/\d{4}-\d{2}-\d{2}/g, (d) => day(fromIso(d) + 0.5));
/** What has been chosen, kept in view on every page, with how the things relate. */
export function Tray({ canAsk }: { canAsk: boolean }) {
  const sel = useSelection(), ask = useAsk(), path = usePathname(), r = useRelations(), [open, setOpen] = useState(true), box = useRef<HTMLElement>(null), n = sel.picks.length, hidden = !n && !sel.many || path === "/present" || path === "/shared";
  // The page makes room, so the tray never covers the end of it.
  useEffect(() => { const el = box.current, root = document.documentElement; if (!el) { root.style.removeProperty("--tray"); return; } const o = new ResizeObserver(() => root.style.setProperty("--tray", `${el.offsetHeight}px`)); o.observe(el); return () => { o.disconnect(); root.style.removeProperty("--tray"); }; }, [hidden]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]") && !(e.target as Element).closest?.("input,textarea,select,.ask")) sel.clear(); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, [sel]);
  if (hidden) return null;
  // Dates found between them are a link, so there is no need to say there is none.
  const more = n > 1, links = r.links.filter((l) => !r.about || l.text !== "No direct link.");
  return <section ref={box} className="tray noprint" aria-label="Selected">
    {more && open && <div className="traybody" aria-live="polite">
      <ul className={links.length > 1 ? "links many" : "links"}>{links.map((l) => <li key={l.code}><b>{l.label}</b><span>{l.text}</span></li>)}</ul>
      {(r.busy || r.about) && <div><h3 className="label">{r.about}</h3>{r.busy ? <p className="caption">Finding dates.</p> : r.dates.length ? <ul className="links">{r.dates.map((p) => <li key={p.code}><button className="linkbtn" {...sel.button(p)} onClick={() => sel.add([p])} aria-label={`Add ${p.label}`}>{p.label}</button><span>{plain(p.detail)}</span></li>)}</ul> : <p className="caption">Nothing exact or in orb between them, with the planets and orbs you use on Transits.</p>}</div>}
    </div>}
    <div className="trayrow">
      <ul className="chips">{sel.picks.map((p) => <li key={p.code}><span title={plain(p.detail)}>{p.label}</span><button aria-label={`Remove ${p.label}`} onClick={() => sel.toggle(p)}>×</button></li>)}</ul>
      {n === 1 && <p className="traydetail">{plain(sel.picks[0].detail)}</p>}
      <div className="steps">{more && <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide links" : "How they relate"}</button>}
        <button className="btn" aria-pressed={sel.many} title="Or hold Shift as you click. On a touch screen, press and hold." onClick={() => sel.setMany(!sel.many)}>{sel.many ? "Adding more" : "Add more"}</button>
        {canAsk && !ask.open && <button className="btn primary" onClick={() => ask.setOpen(true)}>Ask about {more ? "these" : "this"}</button>}<button className="btn quiet" onClick={sel.clear}>Clear</button></div>
    </div>
  </section>;
}
/** The assistant shows to people who can use it, or ask to. */
export const useCanAsk = () => { const a = useAssistant()?.status; return !!a && (a.admin || a.ready && a.on || a.status === "on"); };
