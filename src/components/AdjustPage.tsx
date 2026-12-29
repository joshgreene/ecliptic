"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { shifted } from "@/engine/adjust";
import { houseOf } from "@/engine/chart";
import { useJob } from "@/engine/client";
import { place } from "@/engine/zodiac";
import { useLibrary } from "@/lib/library";
import { newId, type LifeEvent, type SavedChart } from "@/lib/model";
import { ASPECT, POINT, cap, degMin, mover } from "@/lib/names";
import { pointPick, type Whose } from "@/lib/picks";
import { useSelection } from "@/lib/selection";
import { when } from "./Provenance";
import { PickCell, PointMark } from "./Tables";
import { Wheel } from "./Wheel";

const ADJUSTED: Whose = { ns: "adjusted:", who: "Adjusted " };
const STEPS = [[-600, "−10 min", "Ten minutes earlier"], [-60, "−1 min", "A minute earlier"], [-10, "−10 s", "Ten seconds earlier"], [10, "+10 s", "Ten seconds later"], [60, "+1 min", "A minute later"], [600, "+10 min", "Ten minutes later"]] as const;
const far = (s: number) => { const a = Math.abs(s), h = Math.floor(a / 3600), m = Math.floor(a / 60) % 60, x = a % 60; return s === 0 ? "The saved time" : `${[h && `${h} h`, m && `${m} min`, x && `${x} s`].filter(Boolean).join(" ")} ${s < 0 ? "earlier" : "later"}`; };
const noon = (d: string) => Date.parse(`${d}T12:00:00Z`) / 86400e3 + 2440587.5;
/** Moves the birth time and shows what changes, and tests each time against dates in the person's life. */
export function AdjustPage() {
  const { ready, current } = useLibrary();
  if (!ready) return <p className="empty">Opening your charts.</p>;
  return <Adjust key={current.clientId} c={current} />;
}
function Adjust({ c }: { c: SavedChart }) {
  const { settings, save, open } = useLibrary(), router = useRouter(), unknown = !!c.input.unknownTime, [sec, setSec] = useState(0), [range, setRange] = useState(unknown ? 43200 : 1800), sel = useSelection(), [date, setDate] = useState(""), [what, setWhat] = useState("");
  const input = shifted(c.input, sec), base = useJob({ kind: "chart", input: shifted(c.input, 0), aspects: settings.aspects }).data, now = useJob({ kind: "chart", input, aspects: settings.aspects }).data, segs = c.input.zodiac.segments, events = c.events ?? [];
  const hits = useJob(events.length ? { kind: "contacts", input, aspects: settings.aspects, days: events.map((e) => noon(e.date)) } : null).data;
  useEffect(() => { sel.drop("adjusted:"); }, [sec, sel.drop]);
  const move = (n: number) => { const k = Math.max(-43200, Math.min(43200, n)); setSec(k); if (Math.abs(k) > range) setRange(43200); };
  const setEvents = (l: LifeEvent[]) => save({ ...c, events: l, updatedAt: Date.now() });
  const add = () => { if (!date || !what.trim()) return; setEvents([...events, { id: newId(), date, what: what.trim() }].sort((a, b) => a.date.localeCompare(b.date))); setDate(""); setWhat(""); };
  const was = c.adjustedFrom ?? { date: c.input.date, time: unknown ? "" : c.input.time }, back = input.date === was.date && input.time === was.time;
  const fixed = (): SavedChart => { const { adjustedFrom, ...rest } = c; return { ...rest, input, ...(back ? {} : { adjustedFrom: was }), updatedAt: Date.now() }; };
  const say = (lon: number) => { const q = place(lon, segs); return `${q.deg}° ${String(q.min).padStart(2, "0")}′ ${cap(q.sign)}`; };
  const rows = base && now ? now.points.map((p) => { const b = base.points.find((x) => x.id === p.id)!, h = [houseOf(b.lon, base.cusps), houseOf(p.lon, now.cusps)]; return { p, b, h, sign: place(b.lon, segs).sign !== place(p.lon, segs).sign }; }).filter((r) => r.p.id === "asc" || r.p.id === "mc" || r.p.id === "moon" || r.sign || (r.h[0] !== r.h[1] && !["ds", "ic"].includes(r.p.id))) : [];
  return <div className="page">
    <div className="head"><div><h1 className="title">Adjust the birth time</h1><p>{c.name}. {unknown ? "The time isn’t known, so this starts from midday." : `Saved as ${when(c)}.`}{c.adjustedFrom && ` First entered as ${c.adjustedFrom.time || "unknown"}.`}</p></div><div className="tools"><Link className="btn" href="/">Back to the chart</Link></div></div>
    <section className="adjust"><p className="big" aria-live="polite"><b>{input.time}</b>{input.date !== c.input.date && `, ${input.date}`} <span className="caption">{far(sec)}</span></p>
      <label className="field">Birth time<input type="range" min={-range} max={range} step={range > 7200 ? 60 : 10} value={sec} aria-valuetext={`${input.time}, ${far(sec)}`} onChange={(e) => setSec(+e.target.value)} /></label>
      <div className="steps">{STEPS.map(([n, t, l]) => <button key={n} className="btn" aria-label={l} onClick={() => move(sec + n)}>{t}</button>)}<button className="btn quiet" disabled={!sec} onClick={() => setSec(0)}>Reset</button>
        <label className="inline">Slider covers <select value={range} onChange={(e) => { const r = +e.target.value; setRange(r); setSec(Math.max(-r, Math.min(r, sec))); }}><option value={1800}>30 minutes either way</option><option value={7200}>2 hours either way</option><option value={43200}>12 hours either way</option></select></label></div></section>
    <div className="split"><div className="wheelbox">{now && <Wheel id="adjusted" chart={now} segments={segs} title={`${c.name}, ${input.time}`} whose={ADJUSTED} again />}</div>
      <div className="side">
        <section><h2 className="heading">What changes</h2><table className="table"><thead><tr><th>Point</th><th>{unknown ? "Midday" : "Saved time"}</th><th>This time</th></tr></thead><tbody>{rows.map(({ p, b, h, sign }) => { const pick = pointPick(p, segs, now?.cusps ?? [], ADJUSTED, p.id); return <tr key={p.id} {...sel.row(pick)}><td><button className="rowbtn" aria-pressed={sel.has(pick)}><span className="named"><PointMark id={p.id} />{POINT[p.id]}</span></button></td><td>{say(b.lon)}{h[0] !== h[1] && <span className="near">House {h[0]}</span>}</td><td className={sign ? "changed" : ""}>{sign ? <b>{say(p.lon)}</b> : say(p.lon)}{h[0] !== h[1] && <span className="near">House {h[1]}</span>}</td></tr>; })}</tbody></table></section>
        <section><h2 className="heading">Dates to test against</h2><p className="caption">Add events with known dates, such as a move or a marriage. Each shows contacts within 1° of the Ascendant or Midheaven at the time above.</p>
          <form className="eventform" onSubmit={(e) => { e.preventDefault(); add(); }}><label className="field">Event date<input type="date" min="1200-01-01" max="2399-12-31" value={date} onChange={(e) => setDate(e.target.value)} /></label><label className="field">What happened<input value={what} maxLength={200} onChange={(e) => setWhat(e.target.value)} /></label><button className="btn" disabled={!date || !what.trim() || events.length >= 50}>Add event</button></form>
          {events.map((e, i) => <article key={e.id} className="event"><div className="head"><h3 className="label">{e.date}, {e.what}</h3><button className="btn quiet" aria-label={`Remove ${e.what}`} onClick={() => setEvents(events.filter((x) => x.id !== e.id))}>Remove</button></div>{hits?.[i]?.length ? <ul>{hits[i].slice(0, 6).map((h) => <li key={h.layer + h.id + h.type + h.to}><PickCell pick={{ code: `${h.layer}-${h.id}-${h.type}-${h.to}@${e.date}`, label: `${mover(h.layer, h.id)} ${ASPECT[h.type]} ${POINT[h.to]}, ${e.date}`, detail: `orb ${degMin(h.orb)}`, parts: [`${h.layer}:${h.id}`, ADJUSTED.ns + h.to], span: { from: noon(e.date), to: noon(e.date) } }}>{mover(h.layer, h.id)} {ASPECT[h.type]} {POINT[h.to]}</PickCell>, <b>{degMin(h.orb)}</b></li>)}</ul> : hits && <p className="caption">No close contacts at this time.</p>}</article>)}
          {events.length > 0 && <p className="caption">Close contacts also turn up by chance. Several events agreeing on one time says more than a single exact hit.</p>}</section>
        <section className="steps"><button className="btn primary" disabled={!sec && !unknown} onClick={() => { save(fixed()); router.push("/"); }}>Use this time</button><button className="btn" disabled={!sec && !unknown} onClick={() => { const id = newId(); save({ ...fixed(), clientId: id, name: `${c.name}, ${input.time}`.slice(0, 200) }); open(id); router.push("/"); }}>Save as a separate chart</button></section>
      </div></div>
  </div>;
}
