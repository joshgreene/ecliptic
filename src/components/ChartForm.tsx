"use client";
import tzlookup from "@photostructure/tz-lookup";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import type { ChartInput } from "@/engine/types";
import { firstZodiac, newId, type SavedChart } from "@/lib/model";
import { useLibrary } from "@/lib/library";
import type { Place } from "@/lib/places";
import { formatOffset, offsetsFor, parseOffset } from "@/lib/time";
import { Dialog } from "./Dialog";
import { PlaceField } from "./PlaceField";

const coord = (s: string, max: number) => { const n = Number(s); return s.trim() !== "" && Number.isFinite(n) && Math.abs(n) <= max ? n : null; };

export function ChartForm({ chart, onClose }: { chart?: SavedChart; onClose: () => void }) {
  const lib = useLibrary(), router = useRouter(), uid = useId();
  const [unknown, setUnknown] = useState(!!chart?.input.unknownTime);
  const [name, setName] = useState(chart?.name ?? ""), [date, setDate] = useState(chart?.input.date ?? ""), [time, setTime] = useState(chart?.input.unknownTime ? "" : chart?.input.time ?? "");
  const [place, setPlace] = useState(chart?.place ?? ""), [lat, setLat] = useState(chart ? String(chart.input.lat) : ""), [lon, setLon] = useState(chart ? String(chart.input.lon) : "");
  const [typed, setTyped] = useState(chart?.offsetSource === "typed" ? formatOffset(chart.input.offset) : ""), [override, setOverride] = useState(chart?.offsetSource === "typed");
  const [pick, setPick] = useState<number | null>(chart?.offsetSource === "records" ? chart.input.offset : null), [tried, setTried] = useState(false);

  const choose = (p: Place) => { setPlace(p.label); setLat(String(p.lat)); setLon(String(p.lon)); setPick(null); };

  const la = coord(lat, 89.9), lo = coord(lon, 180), dated = /^\d{4}-\d\d-\d\d$/.test(date) && +date.slice(0, 4) >= 1200 && +date.slice(0, 4) < 2400, clock = unknown ? chart?.input.unknownTime ? chart.input.time : "12:00" : time, timed = /^\d\d:\d\d/.test(clock);
  const zone = useMemo(() => { try { return la !== null && lo !== null ? tzlookup(la, lo) : null; } catch { return null; } }, [la, lo]);
  const auto = useMemo(() => { try { return zone && dated && timed ? offsetsFor(zone, date, clock) : null; } catch { return null; } }, [zone, date, clock, dated, timed]);
  const offset = override ? parseOffset(typed) : auto ? (pick !== null && auto.choices.includes(pick) ? pick : auto.choices[0]) : null;
  const wrong = !name.trim() ? "Give the chart a name." : !dated ? "Enter a date from 1200 to 2399." : !timed ? "Enter a time, or tick that it isn’t known." : la === null || lo === null ? "Choose a place from the list, or enter its coordinates." : offset === null ? "Enter the time offset as hours and minutes, such as +01:00." : null;

  const submit = () => {
    setTried(true);
    if (wrong) return;
    const input: ChartInput = { zodiac: firstZodiac(lib.settings), houses: "equal", observer: "topocentric", nodes: "true", ...chart?.input, date, time: clock, offset: offset!, lat: la!, lon: lo! };
    if (unknown) input.unknownTime = true; else delete input.unknownTime;
    const { adjustedFrom, ...rest } = chart ?? {} as Partial<SavedChart>, same = chart?.input.date === date && chart.input.time === clock && !!chart.input.unknownTime === unknown;
    const c: SavedChart = { ...rest, ...(adjustedFrom && same ? { adjustedFrom } : {}), clientId: chart?.clientId ?? newId(), name: name.trim(), place: place.trim() || `${la}, ${lo}`, zone, offsetSource: override ? "typed" : "records", input, tags: chart?.tags ?? [], notes: chart?.notes ?? "", updatedAt: Date.now() };
    lib.save(c); lib.open(c.clientId); onClose(); if (!chart) router.push("/");
  };
  return <Dialog title={chart ? "Edit chart" : "New chart"} onClose={onClose}>
    <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label className="field">Name<input value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={200} /></label>
      <div className="two">
        <label className="field">Date<input type="date" min="1200-01-01" max="2399-12-31" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field">Time<input type="time" step={1} value={unknown ? "" : time} disabled={unknown} onChange={(e) => setTime(e.target.value)} /></label>
      </div>
      <div><label className="check"><input type="checkbox" checked={unknown} onChange={(e) => setUnknown(e.target.checked)} />The birth time isn’t known</label>{unknown && <p className="caption">The chart will leave out the houses and angles, and show how far the Moon moved that day.</p>}</div>
      <PlaceField value={place} onText={setPlace} onPick={choose} />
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
