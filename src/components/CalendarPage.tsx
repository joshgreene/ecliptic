"use client";
import { useEffect, useMemo, useState } from "react";
import { BODIES } from "@/engine/chart";
import { useJob } from "@/engine/client";
import type { BodyId, Point } from "@/engine/types";
import { ZODIACS, place } from "@/engine/zodiac";
import { useLibrary } from "@/lib/library";
import { POINT, cap, eclipseName, phaseName } from "@/lib/names";
import { addMonths, iso, jdToMs, msToJd } from "@/lib/time";
import { Glyph } from "./Glyph";
import { datesPick, eclipsePick, ingressPick, movingPick, phasePick, stationPick, voidPick } from "@/lib/picks";
import { useSelection } from "@/lib/selection";
import { PickCell, PointMark } from "./Tables";
import { PhaseShape, day, moment } from "./Timeline";

const ALL = [...BODIES, "node"] as BodyId[], clock = (jd: number) => new Date(jdToMs(jd)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export function CalendarPage() {
  const sel = useSelection(), { ready, current: c, settings } = useLibrary(), all = [c.input.zodiac, ...[...settings.zodiacs, ...ZODIACS].filter((z) => z.id !== c.input.zodiac.id)];
  const [start, setStart] = useState(0), [picked, pick] = useState<string>(), [view, setView] = useState<"Month" | "Table">("Month");
  const first = () => { const d = new Date(); return msToJd(new Date(d.getFullYear(), d.getMonth(), 1).getTime()); };
  useEffect(() => setStart(first()), []);
  const z = all.find((x) => x.id === picked) ?? all[0], end = start && addMonths(start, 1), segs = z.segments;
  // Local midnights, so a day is 23 or 25 hours long when the clocks change.
  const days = useMemo(() => { if (!start) return []; const d = new Date(jdToMs(start)), n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return Array.from({ length: n + 1 }, (_, k) => msToJd(new Date(d.getFullYear(), d.getMonth(), k + 1).getTime())); }, [start]);
  const frame = { zodiac: z, lat: 0, lon: 0, observer: "geocentric", nodes: "true" } as const;
  const at = useJob(ready && days.length ? { kind: "positions", days, bodies: ALL, ...frame } : null);
  const moon = useJob(ready && start ? { kind: "moon", zodiac: z, from: start, to: end, phases: true, eclipses: true, voids: true } : null);
  const moves = useJob(ready && start ? { kind: "transits", query: { from: start, to: end, bodies: ALL, types: [], orb: 1, targets: [], cusps: [], ...frame } } : null);
  if (!ready || !start) return <p className="empty">Opening your charts.</p>;
  const title = new Date(jdToMs(start) + 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" }), lead = (new Date(jdToMs(start) + 1).getDay() + 6) % 7, today = iso(msToJd(Date.now())), error = at.error ?? moon.error ?? moves.error;
  const on = <T extends { jd: number }>(l: T[] | undefined, k: number) => (l ?? []).filter((e) => e.jd >= days[k] && e.jd < days[k + 1]);
  const dayPick = (k: number) => datesPick(days[k], days[k + 1]), sky = (p: Point, k: number) => movingPick(p, "Transiting", days[k] + 1e-4, segs, []);
  const sign = (lon: number) => place(lon, segs).sign, busy = at.busy || moon.busy || moves.busy;
  return <div className="page">
    <div className="head"><div><h1 className="title">{title}</h1><p>Dates and times are in {Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " ")}. Signs are in {z.name}.</p></div>
      <div className="tools noprint"><button className="btn" aria-label="Month before" onClick={() => setStart(addMonths(start, -1))}>− Month</button><button className="btn" onClick={() => setStart(first())}>This month</button><button className="btn" aria-label="Month after" onClick={() => setStart(addMonths(start, 1))}>+ Month</button><button className="btn dl" onClick={() => window.print()}>Print or save PDF</button></div></div>
    <div className="options noprint"><label className="field">Month<input type="month" value={iso(start).slice(0, 7)} onChange={(e) => { const [y, m] = e.target.value.split("-").map(Number); if (y >= 1300 && y < 2300) setStart(msToJd(new Date(y, m - 1, 1).getTime())); }} /></label>
      <label className="field">Zodiac<select value={z.id} onChange={(e) => pick(e.target.value)}>{all.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
    <div className="tabs noprint" role="tablist">{(["Month", "Table"] as const).map((v) => <button key={v} role="tab" aria-selected={v === view} onClick={() => setView(v)}>{v === "Table" ? "Table of positions" : v}</button>)}</div>
    {error && <p className="notice error" role="alert">{error}</p>}
    {!at.data || !moon.data || !moves.data || busy ? !error && <p className="empty">Working out the month.</p> : view === "Month" ? <ol className="cal">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <li key={d} className="calhead" aria-hidden="true">{d}</li>)}
      {days.slice(0, -1).map((jd, k) => { const eclipses = on(moon.data!.eclipses, k), phases = on(moon.data!.phases, k), enters = on(moves.data!.ingresses, k), turns = on(moves.data!.stations, k).filter((s) => s.body !== "node"), s = sign(at.data![k][1].lon), voids = moon.data!.voids.filter((v) => v.from < days[k + 1] && v.to > days[k]);
        return <li key={jd} className={`${iso(jd) === today ? "today" : ""}${sel.has(dayPick(k)) ? " on" : ""}`} style={k ? undefined : { gridColumnStart: lead + 1 }}>
          <p className="calday"><button className="cellbtn" title="Pick this day" {...sel.button(dayPick(k))} aria-label={`Pick ${day(jd + 0.01)}`}><b>{k + 1}</b></button><span className="calwd"> {new Date(jdToMs(jd) + 1).toLocaleDateString("en-GB", { weekday: "long" })}</span><PickCell pick={sky(at.data![k][1], k)}><span className="named" title={`Moon in ${cap(s)} as the day starts`}><Glyph id="moon" size={16} /><Glyph id={s} size={18} label={`Moon in ${cap(s)}`} /></span></PickCell></p>
          {phases.map((p) => <p key={p.jd}><PickCell pick={phasePick(p, segs)}><span className="named"><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true"><PhaseShape phase={p.phase} r={6.5} /></svg>{phaseName(p)} {clock(p.jd)}</span></PickCell></p>)}
          {eclipses.map((e) => <p key={e.jd} className="eclipsed"><PickCell pick={eclipsePick(e, segs)}>{eclipseName(e)}, {clock(e.jd)}</PickCell></p>)}
          {enters.map((g) => <p key={`${g.body}${g.jd}`}><PickCell pick={ingressPick(g)}>{POINT[g.body]} {g.retro ? "back into" : "enters"} {cap(g.to)} {clock(g.jd)}</PickCell></p>)}
          {turns.map((t) => <p key={t.body}><PickCell pick={stationPick(t, segs)}>{POINT[t.body]} turns {t.turns} {clock(t.jd)}</PickCell></p>)}
          {voids.map((v) => <p key={v.to} className="caption"><PickCell pick={voidPick(v)}>Moon void {v.from < days[k] ? v.to < days[k + 1] ? `until ${clock(v.to)}` : "all day" : v.to < days[k + 1] ? `${clock(v.from)} to ${clock(v.to)}` : `from ${clock(v.from)}`}</PickCell></p>)}
        </li>; })}</ol>
      : <div className="scroll"><table className="table eph"><thead><tr><th>Midnight</th>{ALL.map((b) => <th key={b} className="n"><PointMark id={b} /><span className="sr">{POINT[b]}</span></th>)}</tr></thead><tbody>{days.slice(0, -1).map((jd, k) => <tr key={jd}><td className={sel.has(dayPick(k)) ? "on" : ""}><PickCell pick={dayPick(k)}>{day(jd + 0.01).replace(/ \d{4}$/, "")}</PickCell></td>{at.data![k].map((p, n) => { const q = place(p.lon, segs), first = k === 0 || q.sign !== sign(at.data![k - 1][n].lon); return <td key={p.id} className={`n${sel.has(sky(p, k)) ? " on" : ""}`}><PickCell pick={sky(p, k)}><span className="named"><span>{q.deg}° {String(q.min).padStart(2, "0")}′</span>{first ? <Glyph id={q.sign} size={16} label={cap(q.sign)} /> : <span className="gspace" />}{p.retro && p.id !== "node" ? <Glyph id="retrograde" size={12} label="Retrograde" /> : <span className="rspace" />}</span></PickCell></td>; })}</tr>)}</tbody></table></div>}
    <p className="caption">Seen from the Earth’s center. Void of course means the Moon makes no more conjunctions, sextiles, squares, trines or oppositions to the Sun or planets before it leaves its sign, using the sign boundaries of {z.name}, version {z.version}.{moon.data?.eclipses.length ? ` ${moon.data.eclipses.map((e) => `${eclipseName(e)}, greatest at ${moment(e.jd)}`).join(". ")}.` : ""}</p>
  </div>;
}
