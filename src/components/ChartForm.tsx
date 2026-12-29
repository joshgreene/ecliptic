"use client";
import tzlookup from "@photostructure/tz-lookup";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import type { ChartInput } from "@/engine/types";
import { ZODIACS } from "@/engine/zodiac";
import { newId, type SavedChart } from "@/lib/model";
import { useLibrary } from "@/lib/library";
import { searchPlaces, type Place } from "@/lib/places";
import { formatOffset, offsetsFor, parseOffset } from "@/lib/time";
import { Dialog } from "./Dialog";

const coord = (s: string, max: number) => { const n = Number(s); return s.trim() !== "" && Number.isFinite(n) && Math.abs(n) <= max ? n : null; };

export function ChartForm({ chart, onClose }: { chart?: SavedChart; onClose: () => void }) {
  const lib = useLibrary(), router = useRouter(), uid = useId();
  const [name, setName] = useState(chart?.name ?? ""), [date, setDate] = useState(chart?.input.date ?? ""), [time, setTime] = useState(chart?.input.time ?? "");
  const [place, setPlace] = useState(chart?.place ?? ""), [lat, setLat] = useState(chart ? String(chart.input.lat) : ""), [lon, setLon] = useState(chart ? String(chart.input.lon) : "");
  const [found, setFound] = useState<Place[]>([]), [typing, setTyping] = useState(false), [searchFailed, setSearchFailed] = useState(false), [at, setAt] = useState(0);
  const [typed, setTyped] = useState(chart?.offsetSource === "typed" ? formatOffset(chart.input.offset) : ""), [override, setOverride] = useState(chart?.offsetSource === "typed");
  const [pick, setPick] = useState<number | null>(chart?.offsetSource === "records" ? chart.input.offset : null), [tried, setTried] = useState(false);

  useEffect(() => {
    if (!typing) return;
    let live = true; const t = setTimeout(() => searchPlaces(place).then((r) => { if (live) { setFound(r); setAt(0); setSearchFailed(false); } }, () => live && setSearchFailed(true)), 120);
    return () => { live = false; clearTimeout(t); };
  }, [place, typing]);
  const choose = (p: Place) => { setPlace(p.label); setLat(String(p.lat)); setLon(String(p.lon)); setFound([]); setTyping(false); setPick(null); };

  const la = coord(lat, 89.9), lo = coord(lon, 180), dated = /^\d{4}-\d\d-\d\d$/.test(date) && +date.slice(0, 4) >= 1200 && +date.slice(0, 4) < 2400, timed = /^\d\d:\d\d/.test(time);
  const zone = useMemo(() => { try { return la !== null && lo !== null ? tzlookup(la, lo) : null; } catch { return null; } }, [la, lo]);
  const auto = useMemo(() => { try { return zone && dated && timed ? offsetsFor(zone, date, time) : null; } catch { return null; } }, [zone, date, time, dated, timed]);
  const offset = override ? parseOffset(typed) : auto ? (pick !== null && auto.choices.includes(pick) ? pick : auto.choices[0]) : null;
  const wrong = !name.trim() ? "Give the chart a name." : !dated ? "Enter a date from 1200 to 2399." : !timed ? "Enter a time. We need it to draw the houses." : la === null || lo === null ? "Choose a place from the list, or enter its coordinates." : offset === null ? "Enter the time offset as hours and minutes, such as +01:00." : null;

  const submit = () => {
    setTried(true);
    if (wrong) return;
    const input: ChartInput = { zodiac: lib.settings.zodiacs[0] ?? ZODIACS[0], houses: "equal", observer: "topocentric", nodes: "true", ...chart?.input, date, time, offset: offset!, lat: la!, lon: lo! };
    const c: SavedChart = { clientId: chart?.clientId ?? newId(), name: name.trim(), place: place.trim() || `${la}, ${lo}`, zone, offsetSource: override ? "typed" : "records", input, tags: chart?.tags ?? [], notes: chart?.notes ?? "", updatedAt: Date.now() };
    lib.save(c); lib.open(c.clientId); onClose(); if (!chart) router.push("/");
  };
  return <Dialog title={chart ? "Edit chart" : "New chart"} onClose={onClose}>
    <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label className="field">Name<input value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={200} /></label>
      <div className="two">
        <label className="field">Date<input type="date" min="1200-01-01" max="2399-12-31" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field">Time<input type="time" step={1} value={time} onChange={(e) => setTime(e.target.value)} /></label>
      </div>
      <div className="combo">
        <label className="field">Place<input value={place} role="combobox" aria-expanded={found.length > 0} aria-controls={`${uid}list`} aria-activedescendant={found.length ? `${uid}${at}` : undefined} aria-autocomplete="list" autoComplete="off" placeholder="Start typing a town or city"
          onChange={(e) => { setPlace(e.target.value); setTyping(true); }}
          onKeyDown={(e) => { if (!found.length) return; if (e.key === "ArrowDown") { e.preventDefault(); setAt((at + 1) % found.length); } if (e.key === "ArrowUp") { e.preventDefault(); setAt((at + found.length - 1) % found.length); } if (e.key === "Enter") { e.preventDefault(); choose(found[at]); } }}
          onBlur={() => setTimeout(() => setFound([]), 150)} /></label>
        {found.length > 0 && <ul id={`${uid}list`} role="listbox">{found.map((p, i) => <li key={`${p.lat}${p.lon}`} id={`${uid}${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); choose(p); }}>{p.label}</li>)}</ul>}
      </div>
      {searchFailed && <p className="caption">The place list could not load. You can enter coordinates instead.</p>}
      <div className="two">
        <label className="field">Latitude, north positive<input inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} /></label>
        <label className="field">Longitude, east positive<input inputMode="decimal" value={lon} onChange={(e) => setLon(e.target.value)} /></label>
      </div>
      <fieldset className="offset">
        <legend>Time offset from UTC</legend>
        {!override && (auto ? <>
          {auto.kind === "twice" ? <div className="radios">{auto.choices.map((o, i) => <label key={o}><input type="radio" name={`${uid}o`} checked={offset === o} onChange={() => setPick(o)} />{formatOffset(o)}, {i ? "after" : "before"} the clock went back</label>)}</div>
            : <p><b>{formatOffset(auto.choices[0])}</b> from the records for {zone}</p>}
          {auto.kind === "skipped" && <p className="caption">The clock skipped this time that day. Check the birth time, or enter the offset yourself.</p>}
          {auto.warning && <p className="caption">{auto.warning}</p>}
        </> : <p className="caption">Shown once there is a date, a time and a place.</p>)}
        <label className="check"><input type="checkbox" checked={override} onChange={(e) => { setOverride(e.target.checked); if (e.target.checked && !typed && offset !== null) setTyped(formatOffset(offset)); }} />Enter the offset myself</label>
        {override && <label className="field">Offset, such as +01:00<input value={typed} onChange={(e) => setTyped(e.target.value)} /></label>}
      </fieldset>
      {tried && wrong && <p className="formerror" role="alert">{wrong}</p>}
      <div className="actions"><button className="btn primary">{chart ? "Save changes" : "Create chart"}</button><button type="button" className="btn quiet" onClick={onClose}>Cancel</button></div>
    </form>
  </Dialog>;
}
