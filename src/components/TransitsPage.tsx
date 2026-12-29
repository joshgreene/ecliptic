"use client";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { BODIES } from "@/engine/chart";
import { useJob } from "@/engine/client";
import { isStar } from "@/engine/stars";
import type { BodyId, Point, PointId, Segment, TransitBar } from "@/engine/types";
import { place } from "@/engine/zodiac";
import { useLibrary } from "@/lib/library";
import { useScreen } from "@/lib/ask";
import { UNSURE, barCode, lifePoints, setFacts, transitFacts, transitQuery } from "@/lib/facts";
import { orbFor, timing } from "@/lib/model";
import { ASPECT, POINT, cap, eclipseName, mover, phaseName } from "@/lib/names";
import { addMonths, fromIso, iso, jdToMs, midnight, msToJd } from "@/lib/time";
import { Glyph } from "./Glyph";
import { Provenance, when } from "./Provenance";
import { Stepper } from "./Stepper";
import { PointMark } from "./Tables";
import { ALL_ASPECTS, OwnOrbsTable, Setups } from "./TransitSetup";
import { Timeline, day, moment } from "./Timeline";
import { Wheel, type Ring } from "./Wheel";

const RANGES = [["A month", 1], ["Three months", 3], ["A year", 12], ["Five years", 60]] as const;
function Ringed({ rings, segs, all }: { all: PointId[]; rings: Ring[]; segs: Segment[] }) {
  const last = rings.at(-1)!.points, extra = rings.slice(0, -1), cell = (p?: Point) => { if (!p) return <td className="n" />; const q = place(p.lon, segs); return <td className="n"><span className="named"><span><b>{q.deg}°</b> {String(q.min).padStart(2, "0")}′</span><Glyph id={q.sign} size={18} label={cap(q.sign)} />{p.retro && p.id !== "node" && <Glyph id="retrograde" size={14} label="Retrograde" className="retro" />}</span></td>; };
  const ids = extra.length ? all : last.map((p) => p.id);
  return <table className="table"><thead><tr><th>Point</th>{rings.toReversed().map((r) => <th key={r.name} className="n">{r.name}</th>)}{!extra.length && <th>Sign</th>}</tr></thead><tbody>{ids.map((id) => <tr key={id}><td><span className="named"><PointMark id={id} />{POINT[id]}</span></td>{rings.toReversed().map((r) => <Fragment key={r.name}>{cell(r.points.find((p) => p.id === id))}</Fragment>)}{!extra.length && <td>{cap(place(last.find((p) => p.id === id)!.lon, segs).sign)}</td>}</tr>)}</tbody></table>;
}
export function TransitsPage() {
  const { ready, current: c, settings, saveSettings } = useLibrary(), t = timing(settings.transits), i = c.input, more = settings.aspects.bodies ?? [], SKY = [...BODIES, "node", ...more] as BodyId[], blind = !!i.unknownTime, LIFE = lifePoints(settings.aspects, blind), segs = i.zodiac.segments;
  const [range, setRange] = useState<{ from: number; to: number } | null>(null), [at, setAt] = useState(0), [bar, setBar] = useState<TransitBar>(), [selected, select] = useState<PointId>(), [view, setView] = useState<"Timeline" | "Dates">("Timeline");
  // "Now" is read in the browser, so the first drawing never disagrees with the server's clock.
  useEffect(() => { const s = msToJd(midnight(new Date()).getTime()); setRange({ from: s, to: addMonths(s, 12) }); setAt(msToJd(Date.now())); }, []);
  useEffect(() => { setBar(undefined); select(undefined); }, [c.clientId]);
  const natal = useJob(ready ? { kind: "chart", input: i, aspects: settings.aspects } : null);
  const ok = !!range && range.to > range.from && range.to - range.from <= 3700;
  const found = useJob(ok && natal.data && !natal.busy ? { kind: "transits", query: transitQuery(natal.data, i, settings.transits, settings.aspects, range!) } : null);
  const sky = useJob(ready && at ? { kind: "positions", days: [at], bodies: SKY, zodiac: i.zodiac, lat: i.lat, lon: i.lon, observer: i.observer, nodes: i.nodes } : null);
  // Hours of void time can't be seen on a long range, so they are worked out only when there is room to show them.
  const moon = useJob(ok && t.moon.length ? { kind: "moon", zodiac: i.zodiac, ...range!, phases: t.moon.includes("phases"), eclipses: t.moon.includes("eclipses"), voids: t.moon.includes("voids") && range!.to - range!.from <= 125 } : null);
  const today = useJob(ready && at ? { kind: "moon", zodiac: i.zodiac, from: at, to: at + 1e-4, voids: true } : null);
  const life = useJob(ready && at ? { kind: "life", input: i, at, aspects: settings.aspects, progressed: LIFE, arc: LIFE } : null);
  const born = natal.data?.jd ?? 0, rings = [...(t.rings.includes("progressed") && life.data ? [{ name: "Progressed", points: life.data.progressed }] : []), ...(t.rings.includes("arc") && life.data ? [{ name: "Solar arc", points: life.data.arc }] : []), ...(sky.data ? [{ name: "Transiting", points: sky.data[0] }] : [])];
  const active = useMemo(() => found.data ? { ...found.data, bars: found.data.bars.filter((b) => b.id === bar?.id || b.enter <= at && b.leave >= at), ingresses: [], stations: [] } : undefined, [found.data, at, bar]);
  const birth = natal.data, now = sky.data?.[0];
  useScreen(range && birth && now && active ? {
    text: () => `The transits page, showing ${iso(at)}. The timeline runs from ${iso(range.from)} to ${iso(range.to)}.\n${setFacts(now, "Transiting", "sky", iso(at), birth, segs)}\nIn orb on that date, by the orbs chosen\n${transitFacts(active, segs, range, 80)}`,
    selected: bar ? barCode(bar) : selected, pick: (code) => { const day = /@(\d{4}-\d{2}-\d{2})$/.exec(code)?.[1], p = code.split(/[-@]/).find((x) => birth.points.some((q) => q.id === x)); if (day) go(fromIso(day) + 0.5); if (p && !day) select(p as PointId); },
  } : null);
  if (!ready || !range) return <p className="empty">Opening your charts.</p>;

  function go(jd: number) { if (!range) return; setAt(jd); setBar(undefined); if (jd < range.from || jd > range.to) { const len = range.to - range.from; const f = msToJd(midnight(new Date(jdToMs(jd))).getTime()); setRange({ from: f, to: f + len }); } }
  const pick = (b: TransitBar) => {
    // Pressing the same bar again moves on to its next exact date.
    const dates = b.exact.length ? b.exact : [b.closest.jd], next = bar?.id === b.id ? dates[(dates.findIndex((d) => Math.abs(d - at) < 1e-4) + 1) % dates.length] : dates[0];
    setBar(b); setAt(next); select(isStar(b.target) ? undefined : b.target);
  };
  const set = (x: Partial<typeof t>) => saveSettings({ ...settings, transits: { ...t, ...x } });
  const toggle = <T,>(l: T[], v: T) => l.includes(v) ? l.filter((x) => x !== v) : [...l, v];
  const signAt = (lon: number) => cap(place(lon, segs).sign);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const events = found.data ? [
    ...found.data.bars.flatMap((b) => b.exact.map((jd) => ({ jd, key: `${b.id}${jd}`, mark: <><PointMark id={b.body} /><Glyph id={b.type} size={18} /><PointMark id={b.target} /></>, text: `${mover(b.layer, b.body)} ${ASPECT[b.type]}${isStar(b.target) ? "" : " natal"} ${POINT[b.target]}` }))),
    ...found.data.ingresses.map((g) => ({ jd: g.jd, key: `${g.layer}${g.body}${g.kind}${g.jd}`, mark: <PointMark id={g.body} />, text: `${mover(g.layer, g.body)} ${g.retro ? "moves back into" : "enters"} ${g.kind === "sign" ? cap(g.to) : `house ${g.to}`}` })),
    ...found.data.stations.map((s) => { const q = place(s.lon, segs); return { jd: s.jd, key: `${s.layer}${s.body}st${s.jd}`, mark: <PointMark id={s.body} />, text: `${mover(s.layer, s.body)} turns ${s.turns} at ${q.deg}° ${String(q.min).padStart(2, "0")}′ ${cap(q.sign)}` }; }),
    ...(moon.data ? [
      ...moon.data.phases.map((e) => ({ jd: e.jd, key: `ph${e.jd}`, mark: <PointMark id="moon" />, text: `${phaseName(e)} in ${signAt(e.lon)}` })),
      ...moon.data.eclipses.map((e) => ({ jd: e.jd, key: `ec${e.jd}`, mark: <PointMark id={e.of} />, text: `${eclipseName(e)} in ${signAt(e.lon)}` })),
      ...moon.data.voids.map((v) => ({ jd: v.from, key: `vo${v.from}`, mark: <PointMark id="moon" />, text: `Moon void of course until ${moment(v.to)}, then enters ${cap(v.enters)}` })),
    ] : []),
  ].filter((e) => e.jd >= range.from && e.jd <= range.to).sort((a, b) => a.jd - b.jd) : [];

  return <div className="page">
    <div className="head"><div><h1 className="title">Transits to {c.name}</h1><p>Born {when(c)}, {c.place}</p></div><div className="tools noprint"><Link className="btn" href="/present?show=transits">Present</Link><button className="btn dl" onClick={() => window.print()}>Print or save PDF</button></div></div>
    {(natal.error || found.error || sky.error) && <p className="notice error" role="alert">{natal.error ?? found.error ?? sky.error}</p>}
    {blind && <p className="notice">The birth time isn’t known, so transits to the Moon, angles and houses are left out. Dates for the Sun and the quicker planets can shift, and progressed dates can be out by about six months.</p>}
    <div className="split transit">
      <div className="wheelbox">{natal.data && sky.data ? <Wheel id="transit" chart={natal.data} segments={segs} title={c.name} rings={rings} orbOf={(id, type) => orbFor(t, "transit", id, type)} selected={selected} onSelect={select} /> : <p className="empty">Working out the sky.</p>}</div>
      <div className="side">
        <h2 className="heading">{day(at, true)}</h2><p className="caption">{new Date(jdToMs(at)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}. Dates and times are in {zone.replace(/_/g, " ")}. Transiting planets are in the outer ring.</p>
        {life.data?.year && at >= born && <p>Age {life.data.year.age}. Profected year: house {life.data.year.house}, {cap(life.data.year.sign)}. This month: house {life.data.year.monthHouse}.</p>}
        {today.data?.voids.filter((v) => v.from <= at && v.to > at).map((v) => <p key={v.to}>The Moon is void of course until {moment(v.to)}, when it enters {cap(v.enters)}.</p>)}
        <Stepper at={at} onDate={go} />
        <div className="steps noprint" role="group" aria-label="Extra rings">{([["progressed", "Progressed ring"], ["arc", "Solar arc ring"]] as const).map(([r, name]) => <button key={r} className="btn" aria-pressed={t.rings.includes(r)} onClick={() => set({ rings: toggle(t.rings, r) })}>{name}</button>)}</div>
        {rings.length > 0 && <Ringed all={LIFE} rings={rings} segs={segs} />}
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
      <div className="noprint"><Setups t={settings.transits} setups={settings.setups ?? []} onChange={(transits, setups) => saveSettings({ ...settings, transits, setups })} /></div>
      <details className="filters noprint"><summary>Planets and aspects</summary>
        <fieldset><legend>Transiting planets</legend>{SKY.map((b) => <label key={b} className="check"><input type="checkbox" checked={t.bodies.includes(b)} onChange={() => set({ bodies: toggle(t.bodies, b) })} /><PointMark id={b} />{POINT[b]}</label>)}</fieldset>
        {([["progressed", "Progressed, a day for each year, with the Midheaven moved by solar arc"], ["arc", "Solar arc, everything moved with the progressed Sun"]] as const).map(([k, title]) => <fieldset key={k}><legend>{title}</legend>{LIFE.map((b) => <label key={b} className="check"><input type="checkbox" checked={t[k].includes(b)} onChange={() => set({ [k]: toggle(t[k], b) })} /><PointMark id={b} />{POINT[b]}</label>)}</fieldset>)}
        <fieldset><legend>The Moon</legend>{([["phases", "Phases"], ["eclipses", "Eclipses"], ["voids", "Void of course, in ranges up to four months"]] as const).map(([k, name]) => <label key={k} className="check"><input type="checkbox" checked={t.moon.includes(k)} onChange={() => set({ moon: toggle(t.moon, k) })} />{name}</label>)}</fieldset>
        <fieldset><legend>Aspects</legend>{ALL_ASPECTS.map((a) => <label key={a} className="check"><input type="checkbox" checked={t.types.includes(a)} onChange={() => set({ types: toggle(t.types, a) })} /><Glyph id={a} size={18} />{cap(a)}</label>)}</fieldset>
        <OwnOrbsTable t={t} onChange={(own) => set({ own })} />
        <p className="caption">The Moon makes hundreds of transits a year. It works best with a range of a month.</p></details>
      {!ok ? <p className="notice error" role="alert">Choose an end date after the start, and no more than ten years later.</p>
        : !found.data ? <p className="empty">Finding transits.</p>
        : view === "Timeline" ? <Timeline moon={moon.data} bars={found.data.bars} from={range.from} to={range.to} at={at} onDate={(d) => { setAt(d); setBar(undefined); }} selected={bar?.id} onSelect={pick} />
        : events.length ? <table className="table events"><thead><tr><th>Date</th><th>What happens</th></tr></thead><tbody>{events.map((e) => <tr key={e.key}><td><button className="linkbtn" onClick={() => go(e.jd)}>{moment(e.jd)}</button></td><td><span className="named">{e.mark}{e.text}</span></td></tr>)}</tbody></table> : <p className="empty">Nothing happens in these dates with the planets chosen.</p>}
    </section>
    <Provenance chart={c} />
  </div>;
}
