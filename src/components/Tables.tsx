"use client";
import type { MouseEvent, ReactNode } from "react";
import type { GlyphId } from "@/brand/glyphs";
import { ANGLE, NATURE, separation } from "@/engine/aspects";
import { houseOf } from "@/engine/chart";
import type { Chart, CrossAspect, PointId, Segment, TargetId } from "@/engine/types";
import { isStar } from "@/engine/stars";
import { nearBoundary, place } from "@/engine/zodiac";
import { ASPECT, POINT, SHORT, cap, degMin } from "@/lib/names";
import { aspectPick, crossPick, housePick, pointPick, signPick, starPick, type Pick, type Whose } from "@/lib/picks";
import { useSelection } from "@/lib/selection";
import { Glyph } from "./Glyph";

export const PointMark = ({ id }: { id: TargetId }) => isStar(id) ? <Glyph id="star" /> : SHORT[id] ? <span className="axmark" aria-hidden="true">{SHORT[id]}</span> : <Glyph id={id as GlyphId} />;
/** A sign, a house or anything else in a cell of its own that can be picked apart from its row. */
export function PickCell({ pick, children }: { pick?: Pick; children: ReactNode }) { const sel = useSelection(); return pick ? <button className="cellbtn" title={`Pick ${pick.label}`} {...sel.button(pick)}>{children}</button> : <>{children}</>; }
const Name = ({ id }: { id: TargetId }) => <span className="named"><PointMark id={id} />{POINT[id]}</span>;

/** With no birth time, where a point could be if it moved more than a degree or changed sign that day. */
export function dayRange(chart: Chart, id: PointId, segs: Segment[]) {
  const d = chart.day?.find((x) => x.id === id); if (!d) return undefined;
  const a = place(d.from, segs), b = place(d.to, segs); if (separation(d.from, d.to) <= 1.1 && a.sign === b.sign) return undefined;
  return `From ${a.deg}° ${a.sign === b.sign ? "" : `${cap(a.sign)} `}to ${b.deg}° ${cap(b.sign)} that day`;
}
/** Give `whose` where things can be picked, or `selected` and `onSelect` on a page made for showing. */
type Choice = { whose?: Whose; again?: boolean; selected?: PointId; onSelect?: (id?: PointId) => void };
export function Positions({ chart, segments, whose, again, selected, onSelect }: { chart: Chart; segments: Segment[] } & Choice) {
  const sel = useSelection(), timed = chart.cusps.length > 0;
  return <table className="table"><thead><tr><th>Point</th><th className="n">Position</th><th>Sign</th>{timed && <th className="n">House</th>}</tr></thead><tbody>
    {chart.points.map((p) => { const q = place(p.lon, segments), near = nearBoundary(p.lon, segments), range = dayRange(chart, p.id, segments), pick = whose && pointPick(p, segments, chart.cusps, whose, again || !whose.ns ? p.id : undefined), h = houseOf(p.lon, chart.cusps), on = pick ? sel.has(pick) : p.id === selected;
      return <tr key={p.id} {...(pick ? sel.row(pick) : { className: on ? "on" : "" })}>
        <td><button className="rowbtn" aria-pressed={on} onClick={pick ? undefined : () => onSelect?.(on ? undefined : p.id)}><Name id={p.id} />{p.retro && p.id !== "node" && p.id !== "southnode" && <Glyph id="retrograde" size={14} label="Retrograde" className="retro" />}</button></td>
        <td className="n"><b>{q.deg}°</b> {String(q.min).padStart(2, "0")}′</td>
        <td><PickCell pick={whose && signPick(q.sign, segments, whose)}><span className="named"><Glyph id={q.sign} size={20} />{cap(q.sign)}</span></PickCell>{range ? <span className="near">{range}</span> : near && <span className="near">{degMin(near.by)} from {cap(near.sign)}</span>}</td>
        {timed && <td className="n">{h && <PickCell pick={whose && housePick(h, chart.cusps, segments, whose)}>{h}</PickCell>}</td>}</tr>; })}
  </tbody></table>;
}
const TRIVIAL = new Set(["asc ds", "mc ic", "node southnode"]);
/** A row for something that joins others. It is marked when one of them is picked. */
export const useJoined = () => { const sel = useSelection(); return (p: Pick) => { const x = sel.row(p); return { ...x, className: `${x.className}${!sel.has(p) && p.parts?.some((c) => sel.has(c)) ? " joined" : ""}` }; }; };
export function Aspects({ chart, whose, selected }: { chart: Chart } & Choice) {
  const sel = useSelection(), row = useJoined();
  const list = chart.aspects.filter((a) => !TRIVIAL.has(`${a.a} ${a.b}`) && (!selected || a.a === selected || a.b === selected));
  if (!list.length) return <p className="empty">No aspects within the current orbs.</p>;
  return <table className="table"><thead><tr><th>Aspect</th><th className="n">Orb</th><th>Motion</th></tr></thead><tbody>
    {list.map((a) => { const pick = whose && aspectPick(a, whose), name = <span className="named"><Glyph id={a.type} className={NATURE[a.type]} />{POINT[a.a]} {ASPECT[a.type]} {POINT[a.b]}</span>; return <tr key={`${a.a}${a.b}${a.type}`} {...(pick ? row(pick) : {})}><td>{pick ? <button className="rowbtn" aria-pressed={sel.has(pick)}>{name}</button> : name}</td><td className="n"><b>{degMin(a.orb)}</b></td><td>{a.applying === undefined ? "Depends on the time" : a.applying ? "Closing" : "Opening"}</td></tr>; })}
  </tbody></table>;
}
export function AspectGrid({ chart, segments }: { chart: Chart; segments: Segment[] }) {
  const sel = useSelection(), at = (id: PointId) => pointPick(chart.points.find((p) => p.id === id)!, segments, chart.cusps), ids = chart.points.map((p) => p.id), by = new Map(chart.aspects.flatMap((a) => [[`${a.a} ${a.b}`, a], [`${a.b} ${a.a}`, a]]));
  return <div className="scroll"><table className="grid"><caption className="caption">Orb in degrees and minutes. A is closing (applying), S is opening (separating).</caption><tbody>
    {ids.map((r, i) => <tr key={r}><th scope="row" title={POINT[r]}><button className="cellbtn" {...sel.button(at(r))}><PointMark id={r} /><span className="sr">{POINT[r]}</span></button></th>
      {ids.slice(0, i).map((c) => { const a = by.get(`${r} ${c}`); const m = a && Math.floor(a.orb * 60 + 1e-7);
        const pick = a && aspectPick(a), both = sel.has(r) && sel.has(c);
        // An empty square still picks its two points, to see how far apart they are.
        return <td key={c} className={pick && sel.has(pick) || both ? "on" : sel.has(r) || sel.has(c) ? "lane" : ""} {...(pick ? sel.item(pick) : { role: "button", tabIndex: -1, "aria-pressed": both, "aria-label": `${POINT[r]} and ${POINT[c]}`, onClick: (e: MouseEvent) => { if (!e.shiftKey && !sel.many) sel.clear(); sel.add([at(r), at(c)]); } })} title={a ? `${POINT[r]} ${ASPECT[a.type]} ${POINT[c]}, ${ANGLE[a.type]}°` : `${POINT[r]} and ${POINT[c]}`}>{a && <><Glyph id={a.type} size={16} className={NATURE[a.type]} label={ASPECT[a.type]} /><span>{Math.floor(m! / 60)}{a.applying === undefined ? "°" : a.applying ? "A" : "S"}{String(m! % 60).padStart(2, "0")}</span></>}</td>; })}
      <td className="diag"><button className="cellbtn" tabIndex={-1} title={POINT[r]} {...sel.button(at(r))}><PointMark id={r} /></button></td></tr>)}
  </tbody></table></div>;
}
export function Declination({ chart, segments }: { chart: Chart; segments: Segment[] }) {
  const sel = useSelection(), row = useJoined(), list = chart.parallels.filter((a) => !TRIVIAL.has(`${a.a} ${a.b}`));
  return <><table className="table"><thead><tr><th>Point</th><th className="n">Declination</th></tr></thead><tbody>
    {chart.points.map((p) => { const pick = pointPick(p, segments, chart.cusps); return <tr key={p.id} {...sel.row(pick)}><td><button className="rowbtn" aria-pressed={sel.has(pick)}><Name id={p.id} /></button></td><td className="n"><b>{degMin(p.decl)}</b> {p.decl < 0 ? "south" : "north"}</td></tr>; })}</tbody></table>
    <h3 className="label gap">Parallels</h3>
    {list.length ? <table className="table"><thead><tr><th>Aspect</th><th className="n">Orb</th></tr></thead><tbody>{list.map((a) => { const pick = aspectPick(a); return <tr key={`${a.a}${a.b}${a.type}`} {...row(pick)}><td><button className="rowbtn" aria-pressed={sel.has(pick)}><span className="named"><Glyph id={a.type} />{POINT[a.a]} {a.type} {POINT[a.b]}</span></button></td><td className="n"><b>{degMin(a.orb)}</b></td></tr>; })}</tbody></table> : <p className="empty">None within the current orb.</p>}
  </>;
}
/** Aspects from one chart to another. */
export function Between({ list, a, b, from, to }: { list: CrossAspect[]; a: string; b: string; from: Whose; to: Whose }) {
  const sel = useSelection(), row = useJoined(), shown = list.filter((x) => !["ds", "ic", "southnode"].includes(x.a) && !["ds", "ic", "southnode"].includes(x.b));
  if (!shown.length) return <p className="empty">No aspects within the current orbs.</p>;
  return <table className="table"><thead><tr><th>{a}</th><th>Aspect</th><th>{b}</th><th className="n">Orb</th></tr></thead><tbody>{shown.map((x) => { const pick = crossPick(x, from, to); return <tr key={`${x.a}${x.b}${x.type}`} {...row(pick)}><td><button className="rowbtn" aria-pressed={sel.has(pick)}><Name id={x.a} /></button></td><td><span className="named"><Glyph id={x.type} className={NATURE[x.type]} />{ASPECT[x.type]}</span></td><td><Name id={x.b} /></td><td className="n"><b>{degMin(x.orb)}</b></td></tr>; })}</tbody></table>;
}
/** Fixed stars, with any point of the chart within a degree. */
export function Stars({ chart, segments }: { chart: Chart; segments: Segment[] }) {
  const sel = useSelection(), rows = (chart.stars ?? []).map((s) => ({ s, with: chart.points.map((p) => ({ p, orb: separation(p.lon, s.lon) })).filter((x) => x.orb <= 1).sort((a, b) => a.orb - b.orb) })).sort((a, b) => +!!b.with.length - +!!a.with.length || a.s.lon - b.s.lon);
  return <table className="table"><thead><tr><th>Star</th><th className="n">Position</th><th>Sign</th><th>With, within 1°</th></tr></thead><tbody>{rows.map(({ s, with: near }) => { const q = place(s.lon, segments), pick = starPick(s, segments, chart.cusps); return <tr key={s.id} {...sel.row(pick)}><td><button className="rowbtn" aria-pressed={sel.has(pick)}><Name id={s.id} /></button></td><td className="n"><b>{q.deg}°</b> {String(q.min).padStart(2, "0")}′</td><td><PickCell pick={signPick(q.sign, segments)}><span className="named"><Glyph id={q.sign} size={20} />{cap(q.sign)}</span></PickCell></td><td className="wrap">{near.map((x, i) => <span key={x.p.id}>{i > 0 && ", "}<PickCell pick={pointPick(x.p, segments, chart.cusps)}>{POINT[x.p.id]}</PickCell> {degMin(x.orb)}</span>)}</td></tr>; })}</tbody></table>;
}
