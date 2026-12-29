"use client";
import type { GlyphId } from "@/brand/glyphs";
import { ANGLE, NATURE, separation } from "@/engine/aspects";
import { houseOf } from "@/engine/chart";
import type { Chart, CrossAspect, PointId, Segment, TargetId } from "@/engine/types";
import { isStar } from "@/engine/stars";
import { nearBoundary, place } from "@/engine/zodiac";
import { ASPECT, POINT, SHORT, cap, degMin } from "@/lib/names";
import { Glyph } from "./Glyph";

export const PointMark = ({ id }: { id: TargetId }) => isStar(id) ? <Glyph id="star" /> : SHORT[id] ? <span className="axmark" aria-hidden="true">{SHORT[id]}</span> : <Glyph id={id as GlyphId} />;
const Name = ({ id }: { id: TargetId }) => <span className="named"><PointMark id={id} />{POINT[id]}</span>;

/** With no birth time, where a point could be if it moved more than a degree or changed sign that day. */
export function dayRange(chart: Chart, id: PointId, segs: Segment[]) {
  const d = chart.day?.find((x) => x.id === id); if (!d) return undefined;
  const a = place(d.from, segs), b = place(d.to, segs); if (separation(d.from, d.to) <= 1.1 && a.sign === b.sign) return undefined;
  return `From ${a.deg}° ${a.sign === b.sign ? "" : `${cap(a.sign)} `}to ${b.deg}° ${cap(b.sign)} that day`;
}
export function Positions({ chart, segments, selected, onSelect }: { chart: Chart; segments: Segment[]; selected?: PointId; onSelect: (id?: PointId) => void }) {
  const timed = chart.cusps.length > 0;
  return <table className="table"><thead><tr><th>Point</th><th className="n">Position</th><th>Sign</th>{timed && <th className="n">House</th>}</tr></thead><tbody>
    {chart.points.map((p) => { const q = place(p.lon, segments), near = nearBoundary(p.lon, segments), range = dayRange(chart, p.id, segments);
      return <tr key={p.id} className={p.id === selected ? "on" : ""}>
        <td><button className="rowbtn" aria-pressed={p.id === selected} onClick={() => onSelect(p.id === selected ? undefined : p.id)}><Name id={p.id} />{p.retro && p.id !== "node" && p.id !== "southnode" && <Glyph id="retrograde" size={14} label="Retrograde" className="retro" />}</button></td>
        <td className="n"><b>{q.deg}°</b> {String(q.min).padStart(2, "0")}′</td>
        <td><span className="named"><Glyph id={q.sign} size={20} />{cap(q.sign)}</span>{range ? <span className="near">{range}</span> : near && <span className="near">{degMin(near.by)} from {cap(near.sign)}</span>}</td>
        {timed && <td className="n">{houseOf(p.lon, chart.cusps)}</td>}</tr>; })}
  </tbody></table>;
}
const TRIVIAL = new Set(["asc ds", "mc ic", "node southnode"]);
export function Aspects({ chart, selected, onAsk, asked }: { chart: Chart; selected?: PointId; /** Given while the Ask panel is open. */ onAsk?: (code: string) => void; asked?: string }) {
  const list = chart.aspects.filter((a) => !TRIVIAL.has(`${a.a} ${a.b}`) && (!selected || a.a === selected || a.b === selected));
  if (!list.length) return <p className="empty">No aspects within the current orbs.</p>;
  return <table className="table"><thead><tr><th>Aspect</th><th className="n">Orb</th><th>Motion</th></tr></thead><tbody>
    {list.map((a) => { const code = `${a.a}-${a.type}-${a.b}`, name = <span className="named"><Glyph id={a.type} className={NATURE[a.type]} />{POINT[a.a]} {ASPECT[a.type]} {POINT[a.b]}</span>; return <tr key={code} className={asked === code ? "on" : ""}><td>{onAsk ? <button className="rowbtn" aria-pressed={asked === code} onClick={() => onAsk(code)}>{name}</button> : name}</td><td className="n"><b>{degMin(a.orb)}</b></td><td>{a.applying === undefined ? "Depends on the time" : a.applying ? "Closing" : "Opening"}</td></tr>; })}
  </tbody></table>;
}
export function AspectGrid({ chart }: { chart: Chart }) {
  const ids = chart.points.map((p) => p.id), by = new Map(chart.aspects.flatMap((a) => [[`${a.a} ${a.b}`, a], [`${a.b} ${a.a}`, a]]));
  return <div className="scroll"><table className="grid"><caption className="caption">Orb in degrees and minutes. A is closing (applying), S is opening (separating).</caption><tbody>
    {ids.map((r, i) => <tr key={r}><th scope="row" title={POINT[r]}><PointMark id={r} /><span className="sr">{POINT[r]}</span></th>
      {ids.slice(0, i).map((c) => { const a = by.get(`${r} ${c}`); const m = a && Math.floor(a.orb * 60 + 1e-7);
        return <td key={c} title={a && `${POINT[r]} ${ASPECT[a.type]} ${POINT[c]}, ${ANGLE[a.type]}°`}>{a && <><Glyph id={a.type} size={16} className={NATURE[a.type]} label={ASPECT[a.type]} /><span>{Math.floor(m! / 60)}{a.applying === undefined ? "°" : a.applying ? "A" : "S"}{String(m! % 60).padStart(2, "0")}</span></>}</td>; })}
      <td className="diag"><PointMark id={r} /></td></tr>)}
  </tbody></table></div>;
}
export function Declination({ chart, selected }: { chart: Chart; selected?: PointId }) {
  const list = chart.parallels.filter((a) => !TRIVIAL.has(`${a.a} ${a.b}`) && (!selected || a.a === selected || a.b === selected));
  return <><table className="table"><thead><tr><th>Point</th><th className="n">Declination</th></tr></thead><tbody>
    {chart.points.map((p) => <tr key={p.id}><td><Name id={p.id} /></td><td className="n"><b>{degMin(p.decl)}</b> {p.decl < 0 ? "south" : "north"}</td></tr>)}</tbody></table>
    <h3 className="label gap">Parallels</h3>
    {list.length ? <table className="table"><thead><tr><th>Aspect</th><th className="n">Orb</th></tr></thead><tbody>{list.map((a) => <tr key={`${a.a}${a.b}${a.type}`}><td><span className="named"><Glyph id={a.type} />{POINT[a.a]} {a.type} {POINT[a.b]}</span></td><td className="n"><b>{degMin(a.orb)}</b></td></tr>)}</tbody></table> : <p className="empty">None within the current orb.</p>}
  </>;
}
/** Aspects from one chart to another. */
export function Between({ list, a, b, selected }: { list: CrossAspect[]; a: string; b: string; selected?: PointId }) {
  const shown = list.filter((x) => !["ds", "ic", "southnode"].includes(x.a) && !["ds", "ic", "southnode"].includes(x.b) && (!selected || x.a === selected));
  if (!shown.length) return <p className="empty">No aspects within the current orbs.</p>;
  return <table className="table"><thead><tr><th>{a}</th><th>Aspect</th><th>{b}</th><th className="n">Orb</th></tr></thead><tbody>{shown.map((x) => <tr key={`${x.a}${x.b}${x.type}`}><td><Name id={x.a} /></td><td><span className="named"><Glyph id={x.type} className={NATURE[x.type]} />{ASPECT[x.type]}</span></td><td><Name id={x.b} /></td><td className="n"><b>{degMin(x.orb)}</b></td></tr>)}</tbody></table>;
}
/** Fixed stars, with any point of the chart within a degree. */
export function Stars({ chart, segments }: { chart: Chart; segments: Segment[] }) {
  const rows = (chart.stars ?? []).map((s) => ({ s, with: chart.points.map((p) => ({ p, orb: separation(p.lon, s.lon) })).filter((x) => x.orb <= 1).sort((a, b) => a.orb - b.orb) })).sort((a, b) => +!!b.with.length - +!!a.with.length || a.s.lon - b.s.lon);
  return <table className="table"><thead><tr><th>Star</th><th className="n">Position</th><th>Sign</th><th>With, within 1°</th></tr></thead><tbody>{rows.map(({ s, with: near }) => { const q = place(s.lon, segments); return <tr key={s.id}><td><Name id={s.id} /></td><td className="n"><b>{q.deg}°</b> {String(q.min).padStart(2, "0")}′</td><td><span className="named"><Glyph id={q.sign} size={20} />{cap(q.sign)}</span></td><td className="wrap">{near.map((x) => `${POINT[x.p.id]} ${degMin(x.orb)}`).join(", ")}</td></tr>; })}</tbody></table>;
}
