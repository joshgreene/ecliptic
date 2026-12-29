"use client";
import { useEffect, useMemo, useState } from "react";
import { MAJOR } from "@/engine/aspects";
import { BODIES } from "@/engine/chart";
import { useJob } from "@/engine/client";
import type { BodyId, PointId, TransitBar } from "@/engine/types";
import { place } from "@/engine/zodiac";
import { useLibrary } from "@/lib/library";
import { ASPECT, POINT, cap } from "@/lib/names";
import { jdToMs, msToJd } from "@/lib/time";
import { Glyph } from "./Glyph";
import { Provenance, when } from "./Provenance";
import { PointMark } from "./Tables";
import { Timeline, day, moment } from "./Timeline";
import { Wheel } from "./Wheel";

const RANGES = [["A month", 1], ["Three months", 3], ["A year", 12], ["Five years", 60]] as const;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const iso = (jd: number) => { const d = new Date(jdToMs(jd) + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fromIso = (s: string) => { const [y, m, d] = s.split("-").map(Number); return msToJd(new Date(y, m - 1, d).getTime()); };
const addMonths = (jd: number, n: number) => { const d = new Date(jdToMs(jd)); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return msToJd(d.getTime()); };

export function TransitsPage() {
  const { ready, current: c, settings, saveSettings } = useLibrary(), t = settings.transits, i = c.input, segs = i.zodiac.segments;
  const [range, setRange] = useState<{ from: number; to: number } | null>(null), [at, setAt] = useState(0), [bar, setBar] = useState<TransitBar>(), [selected, select] = useState<PointId>(), [view, setView] = useState<"Timeline" | "Dates">("Timeline");
  // "Now" is read in the browser, so the first drawing never disagrees with the server's clock.
  useEffect(() => { const s = msToJd(midnight(new Date()).getTime()); setRange({ from: s, to: addMonths(s, 12) }); setAt(msToJd(Date.now())); }, []);
  useEffect(() => { setBar(undefined); select(undefined); }, [c.clientId]);
  const natal = useJob(ready ? { kind: "chart", input: i, aspects: settings.aspects } : null);
  const targets = useMemo(() => (natal.data?.points ?? []).filter((p) => !["ds", "ic", "southnode"].includes(p.id)).map((p) => ({ id: p.id, lon: p.lon })), [natal.data]);
  const ok = !!range && range.to > range.from && range.to - range.from <= 3700;
  const found = useJob(ok && targets.length && !natal.busy ? { kind: "transits", query: { ...range!, bodies: t.bodies, types: t.types, orb: t.orb, targets, cusps: natal.data!.cusps, zodiac: i.zodiac, lat: i.lat, lon: i.lon, observer: i.observer } } : null);
  const sky = useJob(ready && at ? { kind: "sky", query: { jd: at, zodiac: i.zodiac, lat: i.lat, lon: i.lon, observer: i.observer, nodes: i.nodes } } : null);
  if (!ready || !range) return <p className="empty">Opening your charts.</p>;

  const go = (jd: number) => { setAt(jd); setBar(undefined); if (jd < range.from || jd > range.to) { const len = range.to - range.from; const f = msToJd(midnight(new Date(jdToMs(jd))).getTime()); setRange({ from: f, to: f + len }); } };
  const pick = (b: TransitBar) => {
    // Pressing the same bar again moves on to its next exact date.
    const dates = b.exact.length ? b.exact : [b.closest.jd], next = bar?.id === b.id ? dates[(dates.findIndex((d) => Math.abs(d - at) < 1e-4) + 1) % dates.length] : dates[0];
    setBar(b); setAt(next); select(b.target);
  };
  const set = (x: Partial<typeof t>) => saveSettings({ ...settings, transits: { ...t, ...x } });
  const toggle = <T,>(l: T[], v: T) => l.includes(v) ? l.filter((x) => x !== v) : [...l, v];
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const events = found.data ? [
    ...found.data.bars.flatMap((b) => b.exact.map((jd) => ({ jd, key: `${b.id}${jd}`, mark: <><PointMark id={b.body} /><Glyph id={b.type} size={18} /><PointMark id={b.target} /></>, text: `${POINT[b.body]} ${ASPECT[b.type]} natal ${POINT[b.target]}` }))),
    ...found.data.ingresses.map((g) => ({ jd: g.jd, key: `${g.body}${g.kind}${g.jd}`, mark: <PointMark id={g.body} />, text: `${POINT[g.body]} ${g.retro ? "moves back into" : "enters"} ${g.kind === "sign" ? cap(g.to) : `house ${g.to}`}` })),
    ...found.data.stations.map((s) => { const q = place(s.lon, segs); return { jd: s.jd, key: `${s.body}st${s.jd}`, mark: <PointMark id={s.body} />, text: `${POINT[s.body]} turns ${s.turns} at ${q.deg}° ${String(q.min).padStart(2, "0")}′ ${cap(q.sign)}` }; }),
  ].sort((a, b) => a.jd - b.jd) : [];

  return <div className="page">
    <div className="head"><div><h1 className="title">Transits to {c.name}</h1><p>Born {when(c)}, {c.place}</p></div><div className="tools noprint"><button className="btn dl" onClick={() => window.print()}>Print or save PDF</button></div></div>
    {(natal.error || found.error || sky.error) && <p className="notice error" role="alert">{natal.error ?? found.error ?? sky.error}</p>}
    <div className="split transit">
      <div className="wheelbox">{natal.data && sky.data ? <Wheel id="transit" chart={natal.data} segments={segs} title={c.name} sky={sky.data} skyOrb={t.orb} selected={selected} onSelect={select} /> : <p className="empty">Working out the sky.</p>}</div>
      <div className="side">
        <h2 className="heading">{day(at, true)}</h2><p className="caption">{new Date(jdToMs(at)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}. Dates and times are in {zone.replace(/_/g, " ")}. Transiting planets are in the outer ring.</p>
        <div className="stepper noprint">
          {([["−", "Back", -1], ["+", "Forward", 1]] as const).map(([sign, word, n]) => ([["Year", "a year", () => addMonths(at, 12 * n)], ["Month", "a month", () => addMonths(at, n)], ["Day", "a day", () => at + n], ["Hour", "an hour", () => at + n / 24]] as const).map(([unit, text, to]) => <button key={sign + unit} className="btn" aria-label={`${word} ${text}`} onClick={() => go(to())}>{sign} {unit}</button>))}
          <button className="btn now" onClick={() => go(msToJd(Date.now()))}>Now</button></div>
        {sky.data && <table className="table"><thead><tr><th>Transiting</th><th className="n">Position</th><th>Sign</th></tr></thead><tbody>{sky.data.map((p) => { const q = place(p.lon, segs); return <tr key={p.id}><td><span className="named"><PointMark id={p.id} />{POINT[p.id]}{p.retro && p.id !== "node" && <Glyph id="retrograde" size={14} label="Retrograde" className="retro" />}</span></td><td className="n"><b>{q.deg}°</b> {String(q.min).padStart(2, "0")}′</td><td><span className="named"><Glyph id={q.sign} size={20} />{cap(q.sign)}</span></td></tr>; })}</tbody></table>}
      </div>
    </div>
    <section className="tlsection">
      <div className="head"><h2 className="heading">{day(range.from, true)} to {day(range.to - 1e-6, true)}</h2>
        <div className="tabs noprint" role="tablist">{(["Timeline", "Dates"] as const).map((v) => <button key={v} role="tab" aria-selected={v === view} onClick={() => setView(v)}>{v}</button>)}</div></div>
      <div className="options noprint">
        <div className="steps">{RANGES.map(([n, m]) => <button key={n} className="btn" aria-pressed={Math.abs(range.to - addMonths(range.from, m)) < 0.1} onClick={() => { const r = { from: range.from, to: addMonths(range.from, m) }; setRange(r); if (at > r.to) setAt(r.from); }}>{n}</button>)}</div>
        <label className="field">From<input type="date" value={iso(range.from)} onChange={(e) => { if (e.target.value) { const f = fromIso(e.target.value); setRange({ from: f, to: f + (range.to - range.from) }); setAt(f); } }} /></label>
        <label className="field">To<input type="date" value={iso(range.to)} onChange={(e) => { if (e.target.value) { const to = fromIso(e.target.value); setRange({ ...range, to }); if (at > to) setAt(range.from); } }} /></label>
        <label className="field">Orb<select value={t.orb} onChange={(e) => set({ orb: +e.target.value })}>{[0.5, 1, 1.5, 2, 3].map((o) => <option key={o} value={o}>{o}°</option>)}</select></label>
      </div>
      <details className="filters noprint"><summary>Planets and aspects</summary>
        <fieldset><legend>Transiting planets</legend>{([...BODIES, "node"] as BodyId[]).map((b) => <label key={b} className="check"><input type="checkbox" checked={t.bodies.includes(b)} onChange={() => set({ bodies: toggle(t.bodies, b) })} /><PointMark id={b} />{POINT[b]}</label>)}</fieldset>
        <fieldset><legend>Aspects</legend>{MAJOR.map((a) => <label key={a} className="check"><input type="checkbox" checked={t.types.includes(a)} onChange={() => set({ types: toggle(t.types, a) })} /><Glyph id={a} size={18} />{cap(a)}</label>)}</fieldset>
        <p className="caption">The Moon makes hundreds of transits a year. It works best with a range of a month.</p></details>
      {!ok ? <p className="notice error" role="alert">Choose an end date after the start, and no more than ten years later.</p>
        : !found.data ? <p className="empty">Finding transits.</p>
        : view === "Timeline" ? <Timeline bars={found.data.bars} from={range.from} to={range.to} at={at} onDate={(d) => { setAt(d); setBar(undefined); }} selected={bar?.id} onSelect={pick} />
        : events.length ? <table className="table events"><thead><tr><th>Date</th><th>What happens</th></tr></thead><tbody>{events.map((e) => <tr key={e.key}><td><button className="linkbtn" onClick={() => go(e.jd)}>{moment(e.jd)}</button></td><td><span className="named">{e.mark}{e.text}</span></td></tr>)}</tbody></table> : <p className="empty">Nothing happens in these dates with the planets chosen.</p>}
    </section>
    <Provenance chart={c} />
  </div>;
}
