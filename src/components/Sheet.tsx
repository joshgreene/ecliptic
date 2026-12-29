"use client";
import type { ReactNode } from "react";
import type { GlyphId } from "@/brand/glyphs";
import { NATURE } from "@/engine/aspects";
import { houseOf } from "@/engine/chart";
import type { AspectId, Chart, Parallel, PointId, Segment } from "@/engine/types";
import { place } from "@/engine/zodiac";
import type { SavedChart } from "@/lib/model";
import { ASPECT, POINT, SHORT, cap, degMin } from "@/lib/names";
import { GlyphAt } from "./Glyph";
import { provenanceText, when } from "./Provenance";
import { dayRange } from "./Tables";
import { Wheel } from "./Wheel";

const W = 1240, WHEEL = 800, TOP = 104, GAP = 40;
/** Splits text into lines of about `n` letters, since a drawing does not wrap its own. */
export const wrap = (text: string, n: number) => text.split(" ").reduce<string[]>((l, w) => { const last = l.at(-1)!; if (last && `${last} ${w}`.length > n) l.push(w); else l[l.length - 1] = last ? `${last} ${w}` : w; return l; }, [""]);
const Mark = ({ id, x, y, size }: { id: PointId; x: number; y: number; size: number }) => SHORT[id] ? <text className="s-ax" x={x} y={y + 5} style={{ fontSize: size * 0.72 }}>{SHORT[id]}</text> : <GlyphAt id={id as GlyphId} x={x} y={y} size={size} halo={false} />;

/** Half a square: every point against every other, with the points named down the diagonal. */
function Half({ ids, x, y, width, title, cell }: { ids: PointId[]; x: number; y: number; width: number; title: string; cell: (a: PointId, b: PointId) => { id: GlyphId; text: string; name: string; nature?: string } | undefined }) {
  const s = width / ids.length;
  return <g transform={`translate(${x} ${y})`}><text className="s-head" x={0} y={-12}>{title}</text>
    {ids.map((r, i) => <g key={r}>{ids.slice(0, i).map((c, k) => { const v = cell(r, c); return <g key={c}><rect className="s-cell" x={k * s} y={i * s} width={s} height={s} />
      {v && <g className={v.nature}><title>{`${POINT[r]} ${v.name} ${POINT[c]}, ${v.text}`}</title><GlyphAt id={v.id} x={(k + 0.5) * s} y={(i + 0.34) * s} size={s * 0.46} halo={false} /><text className="s-orb" x={(k + 0.5) * s} y={(i + 0.9) * s} style={{ fontSize: s * 0.33 }}>{v.text}</text></g>}</g>; })}
      <Mark id={r} x={(i + 0.5) * s} y={(i + 0.5) * s} size={s * 0.66} /></g>)}
  </g>;
}
/** The whole chart on one page. The same drawing is printed, saved as a PDF and saved as an image, so all three match. */
export function Sheet({ chart, data, segments }: { chart: SavedChart; data: Chart; segments: Segment[] }) {
  const ids = data.points.map((p) => p.id), timed = data.cusps.length > 0, side = WHEEL + GAP + 10, half = (W - GAP) / 2;
  const row = Math.min(40, (WHEEL - 30) / ids.length), grids = TOP + WHEEL + 62, foot = grids + half + 40;
  const apart = (a: { a: PointId; b: PointId }) => !["asc ds", "mc ic", "node southnode"].includes(`${a.a} ${a.b}`);
  const both = <T extends { a: PointId; b: PointId }>(l: T[]) => new Map(l.filter(apart).flatMap((a) => [[`${a.a} ${a.b}`, a], [`${a.b} ${a.a}`, a]] as const)), aspects = both(data.aspects), flat = both<Parallel>(data.parallels);
  const orb = (o: number, mid: string) => { const m = Math.floor(o * 60 + 1e-7); return `${Math.floor(m / 60)}${mid}${String(m % 60).padStart(2, "0")}`; };
  const notes = wrap(provenanceText(chart), 190), key = `Orbs are in degrees and minutes. A is closing, S is opening.${timed ? "" : " ° means it depends on the birth time. Only aspects that hold all day are shown."}`;
  const H = foot + (notes.length + 1) * 20 + 4, size = Math.min(40, 1900 / Math.max(1, chart.name.length));
  const cell = (x: number, y: number, children: ReactNode, cls = "s-text") => <text className={cls} x={x} y={y + 6}>{children}</text>;
  return <svg id="sheet" className="sheet" viewBox={`0 0 ${W} ${H.toFixed(0)}`} role="img" aria-label={`Chart page for ${chart.name}`}>
    <text className="s-title" x={0} y={40} style={{ fontSize: size }}>{chart.name}</text><text className="s-sub" x={0} y={74}>{`${when(chart)}, ${chart.place}`.slice(0, 125)}</text>
    <svg x={0} y={TOP} width={WHEEL} height={WHEEL}><Wheel id="sheetwheel" chart={data} segments={segments} title={chart.name} /></svg>
    <g transform={`translate(${side} ${TOP})`}>{cell(0, 6, "Point", "s-head")}{cell(170, 6, "Position", "s-head")}{timed && <text className="s-head s-end" x={W - side} y={12}>House</text>}
      {data.points.map((p, i) => { const y = 30 + (i + 0.5) * row, q = place(p.lon, segments), range = dayRange(data, p.id, segments); return <g key={p.id}><path className="s-rule" d={`M0 ${30 + i * row}H${W - side}`} /><Mark id={p.id} x={11} y={y} size={20} />
        {cell(30, y, POINT[p.id].replace("Black Moon ", ""))}{p.retro && p.id !== "node" && p.id !== "southnode" && <GlyphAt id="retrograde" x={150} y={y} size={14} halo={false} />}
        <text className="s-text s-end" x={234} y={y + (range ? -1 : 6)}><tspan className="s-bold">{q.deg}°</tspan> {String(q.min).padStart(2, "0")}′</text><GlyphAt id={q.sign} x={252} y={y - (range ? 7 : 0)} size={18} halo={false} />{cell(266, y - (range ? 7 : 0), cap(q.sign))}
        {range && <text className="s-small" x={170} y={y + 14}>{range}</text>}{timed && <text className="s-text s-end" x={W - side} y={y + 6}>{houseOf(p.lon, data.cusps)}</text>}</g>; })}
    </g>
    <Half ids={ids} x={0} y={grids} width={half} title="Aspects" cell={(a, b) => { const v = aspects.get(`${a} ${b}`); return v && { id: v.type, text: orb(v.orb, v.applying === undefined ? "°" : v.applying ? "A" : "S"), name: ASPECT[v.type as AspectId], nature: NATURE[v.type] }; }} />
    <Half ids={ids} x={half + GAP} y={grids} width={half} title="Declination" cell={(a, b) => { const v = flat.get(`${a} ${b}`); return v && { id: v.type, text: orb(v.orb, "°"), name: v.type }; }} />
    <g transform={`translate(${W} ${grids - 4})`}><Heights points={data.points} /></g>
    {[key, ...notes].map((t, i) => <text key={i} className="s-small" x={0} y={foot + i * 20}>{t}</text>)}
  </svg>;
}
/** Each point's own declination, in the empty half of the declination square. */
function Heights({ points }: { points: Chart["points"] }) {
  const step = Math.min(22, 420 / points.length);
  return <>{points.map((p, i) => <g key={p.id}><Mark id={p.id} x={-112} y={i * step} size={16} /><text className="s-small s-end" x={0} y={i * step + 5}>{degMin(p.decl)} {p.decl < 0 ? "S" : "N"}</text></g>)}</>;
}
