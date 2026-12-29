"use client";
import { useEffect, useId, useState } from "react";
import { searchPlaces, type Place } from "@/lib/places";

/** A town search. `onPick` gets a place from the list; `onText` gets whatever is typed. */
export function PlaceField({ label = "Place", value, onText, onPick }: { label?: string; value: string; onText: (s: string) => void; onPick: (p: Place) => void }) {
  const uid = useId(), [found, setFound] = useState<Place[]>([]), [typing, setTyping] = useState(false), [failed, setFailed] = useState(false), [at, setAt] = useState(0);
  useEffect(() => {
    if (!typing) return;
    let live = true; const t = setTimeout(() => searchPlaces(value).then((r) => { if (live) { setFound(r); setAt(0); setFailed(false); } }, () => live && setFailed(true)), 120);
    return () => { live = false; clearTimeout(t); };
  }, [value, typing]);
  const choose = (p: Place) => { setFound([]); setTyping(false); onPick(p); };
  return <><div className="combo">
    <label className="field">{label}<input value={value} role="combobox" aria-expanded={found.length > 0} aria-controls={`${uid}list`} aria-activedescendant={found.length ? `${uid}${at}` : undefined} aria-autocomplete="list" autoComplete="off" placeholder="Start typing a town or city"
      onChange={(e) => { onText(e.target.value); setTyping(true); }}
      onKeyDown={(e) => { if (!found.length) return; if (e.key === "ArrowDown") { e.preventDefault(); setAt((at + 1) % found.length); } if (e.key === "ArrowUp") { e.preventDefault(); setAt((at + found.length - 1) % found.length); } if (e.key === "Enter") { e.preventDefault(); choose(found[at]); } }}
      onBlur={() => setTimeout(() => setFound([]), 150)} /></label>
    {found.length > 0 && <ul id={`${uid}list`} role="listbox">{found.map((p, i) => <li key={`${p.lat}${p.lon}`} id={`${uid}${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); choose(p); }}>{p.label}</li>)}</ul>}
  </div>{failed && <p className="caption">The place list could not load.</p>}</>;
}
