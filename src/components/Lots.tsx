"use client";
import { RULER, MODERN, dignities, isDay, lots, type Dignity } from "@/engine/lots";
import type { BodyId, Chart, Segment } from "@/engine/types";
import { nearBoundary, place } from "@/engine/zodiac";
import { POINT, cap, degMin } from "@/lib/names";
import { Glyph } from "./Glyph";
import { lotPick, pointPick, signPick, housePick, standingPick } from "@/lib/picks";
import { useSelection } from "@/lib/selection";
import { PickCell, PointMark, useJoined } from "./Tables";

const WORD: Record<Dignity, string> = { home: "In its own sign", exalted: "Exalted", detriment: "In detriment", fall: "In fall" };
const Planet = ({ id }: { id: BodyId }) => <span className="named"><PointMark id={id} />{POINT[id]}</span>;
export function Lots({ chart, segments }: { chart: Chart; segments: Segment[] }) {
  const sel = useSelection(), row = useJoined(), at = (id: BodyId) => pointPick(chart.points.find((p) => p.id === id)!, segments, chart.cusps), list = lots(chart), day = isDay(chart), asc = chart.points.find((p) => p.id === "asc"), rising = asc && place(asc.lon, segments).sign, odd = segments.some((s) => s.sign === "ophiuchus");
  return <section className="lots">
    <h3 className="label">Lots</h3>
    {list.length ? <><table className="table"><thead><tr><th>Lot</th><th className="n">Position</th><th>Sign</th><th className="n">House</th></tr></thead><tbody>{list.map((l) => { const q = place(l.lon, segments), near = nearBoundary(l.lon, segments), pick = lotPick(l, segments); return <tr key={l.id} {...sel.row(pick)}><td><button className="rowbtn" aria-pressed={sel.has(pick)}>{l.name}</button><span className="near">{l.from}</span></td><td className="n"><b>{q.deg}°</b> {String(q.min).padStart(2, "0")}′</td><td><PickCell pick={signPick(q.sign, segments)}><span className="named"><Glyph id={q.sign} size={20} />{cap(q.sign)}</span></PickCell>{near && <span className="near">{degMin(near.by)} from {cap(near.sign)}</span>}</td><td className="n">{l.house && <PickCell pick={housePick(l.house, chart.cusps, segments)}>{l.house}</PickCell>}</td></tr>; })}</tbody></table>
      <p className="caption">A {day ? "day" : "night"} chart: the Sun is {day ? "above" : "below"} the horizon. Each lot is the distance shown, counted from the Ascendant. The formulas are those of Paulus of Alexandria. Some astrologers don’t turn them round at night.</p></> : <p className="empty">Lots need a birth time.</p>}
    <h3 className="label gap">Dignities</h3>
    <table className="table"><thead><tr><th>Planet</th><th>Sign</th><th>Dignity</th><th>Ruled by</th></tr></thead><tbody>{dignities(chart, segments).map((d) => { const pick = standingPick(d); return <tr key={d.id} {...row(pick)}><td><button className="rowbtn" aria-pressed={sel.has(pick)}><Planet id={d.id} /></button></td><td><PickCell pick={signPick(d.sign, segments)}><span className="named"><Glyph id={d.sign} size={20} />{cap(d.sign)}</span></PickCell></td><td className="wrap">{[...d.dignity.map((x) => WORD[x]), ...(d.exchange ? [`Exchanges signs with ${POINT[d.exchange]}`] : [])].join(". ")}</td><td>{d.ruler ? <PickCell pick={at(d.ruler)}>{POINT[d.ruler]}</PickCell> : "No ruler"}{d.modern && <span className="near">{POINT[d.modern]}, modern</span>}</td></tr>; })}</tbody></table>
    {rising && <p>{cap(rising)} is rising, {RULER[rising] ? <>so {["sun", "moon"].includes(RULER[rising]!) && "the "}<b>{POINT[RULER[rising]!]}</b>{MODERN[rising] && <> (or {POINT[MODERN[rising]!]}, in modern use)</>} rules the chart.</> : "which has no traditional ruler."}</p>}
    <p className="caption">These are the traditional rulerships, applied to the signs of this chart’s zodiac.{odd && " They were written for twelve signs, so Ophiuchus has no ruler here."}</p>
  </section>;
}
