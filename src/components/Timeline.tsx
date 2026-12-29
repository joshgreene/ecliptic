"use client";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { NATURE } from "@/engine/aspects";
import type { MoonResult, TransitBar } from "@/engine/types";
import { ASPECT, POINT, cap, degMin, eclipseName, mover, phaseName } from "@/lib/names";
import { jdToMs } from "@/lib/time";
import { PointMark } from "./Tables";
import { Glyph } from "./Glyph";

const ROW = 30, AXIS = 44;
type Row = { key: string; layer: TransitBar["layer"]; body: TransitBar["body"]; target: TransitBar["target"]; type: TransitBar["type"]; bars: TransitBar[] };
export const day = (jd: number, long = false) => new Intl.DateTimeFormat("en-GB", long ? { day: "numeric", month: "long", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" }).format(jdToMs(jd));
export const moment = (jd: number) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(jdToMs(jd));

const brief = (id: TransitBar["target"]) => id === "asc" ? "Asc" : id === "mc" ? "MC" : POINT[id];
function axis(from: number, to: number, width: number) {
  const a = new Date(jdToMs(from)), end = jdToMs(to), days = to - from, out: { ms: number; text: string; year: boolean }[] = [];
  if (days <= 70) { // weeks
    const d = new Date(a.getFullYear(), a.getMonth(), a.getDate()); d.setDate(d.getDate() + ((8 - d.getDay()) % 7));
    for (; d.getTime() < end; d.setDate(d.getDate() + 7)) out.push({ ms: d.getTime(), text: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }), year: false });
  } else {
    const every = [1, 2, 3, 6, 12, 24].find((n) => (days / 30.4 / n) * 52 < width) ?? 24;
    for (const d = new Date(a.getFullYear(), a.getMonth() + 1, 1); d.getTime() < end; d.setMonth(d.getMonth() + 1))
      if ((d.getFullYear() * 12 + d.getMonth()) % every === 0) out.push({ ms: d.getTime(), text: d.getMonth() ? d.toLocaleDateString("en-GB", { month: "short" }) : String(d.getFullYear()), year: !d.getMonth() });
  }
  return out;
}

type Props = { moon?: MoonResult; bars: TransitBar[]; from: number; to: number; at: number; onDate: (jd: number) => void; selected?: string; onSelect: (b: TransitBar) => void };
export function Timeline({ moon, bars, from, to, at, onDate, selected, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null), [width, setWidth] = useState(700), dragging = useRef(false);
  useEffect(() => { const r = new ResizeObserver(([e]) => setWidth(e.contentRect.width)); if (box.current) r.observe(box.current); return () => r.disconnect(); }, []);
  const label = width < 640 ? 132 : 268, W = Math.max(160, width - label), x = (jd: number) => ((Math.min(Math.max(jd, from), to) - from) / (to - from)) * W;
  const rows = useMemo(() => {
    const m = new Map<string, Row>();
    const within = (jd: number) => jd >= from && jd <= to;
    // While a new range is being worked out, the old results may reach outside it.
    for (const all of bars) { if (all.leave < from || all.enter > to) continue; const b = { ...all, exact: all.exact.filter(within), stations: all.stations.filter(within) }; const key = `${b.layer} ${b.body} ${b.type} ${b.target}`; const r = m.get(key); if (r) r.bars.push(b); else m.set(key, { key, layer: b.layer, body: b.body, target: b.target, type: b.type, bars: [b] }); }
    return [...m.values()];
  }, [bars, from, to]);
  const active = (r: Row) => r.bars.some((b) => b.enter <= at && b.leave >= at);
  const on = rows.filter(active), off = rows.filter((r) => !active(r)), ticks = axis(from, to, W);

  const toDate = (e: PointerEvent) => { const b = box.current!.getBoundingClientRect(); onDate(Math.min(to, Math.max(from, from + ((e.clientX - b.left - label) / W) * (to - from)))); };
  const start = (e: PointerEvent) => { dragging.current = true; (e.currentTarget as Element).setPointerCapture(e.pointerId); toDate(e); };
  const drag = { onPointerDown: start, onPointerMove: (e: PointerEvent) => { if (dragging.current) toDate(e); }, onPointerUp: () => { dragging.current = false; }, onPointerCancel: () => { dragging.current = false; } };

  const row = (r: Row) => <div className="tl-row" key={r.key} role="listitem">
    <div className="tl-name" style={{ width: label }}>{r.layer !== "transit" && <span className="lay" aria-hidden="true">{r.layer === "arc" ? "SA" : "P"}</span>}<PointMark id={r.body} /><Glyph id={r.type} size={18} className={NATURE[r.type]} /><PointMark id={r.target} />{label > 200 && <span>{r.layer === "arc" ? "Arc " : r.layer === "progressed" ? "Prog. " : ""}{brief(r.body)} {ASPECT[r.type]} {brief(r.target)}</span>}</div>
    <svg width={W} height={ROW} className="tl-track">
      {ticks.map((t) => { const p = x(t.ms / 86400e3 + 2440587.5); return <line key={t.ms} className="tl-grid" x1={p} x2={p} y1={0} y2={ROW} />; })}
      {r.bars.map((b) => { const a = x(b.enter), z = x(b.leave), text = `${mover(b.layer, b.body)} ${ASPECT[b.type]} ${POINT[b.target]}. ${b.openStart ? "Began before" : "From"} ${day(b.enter)} to ${day(b.leave)}. ${b.exact.length ? `Exact ${b.exact.map((e) => day(e)).join(", ")}` : `Closest ${day(b.closest.jd)}, ${degMin(b.closest.orb)} away`}.${b.stations.length ? ` Station ${b.stations.map((e) => day(e)).join(", ")}.` : ""}`;
        return <g key={b.id} className={`tl-bar ${NATURE[b.type]}${selected === b.id ? " on" : ""}`} role="button" tabIndex={0} aria-label={text} onClick={() => onSelect(b)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(b); } }}>
          <title>{text}</title><rect className="tl-hit" x={a - 3} y={0} width={Math.max(8, z - a + 6)} height={ROW} /><rect className="tl-fill" x={a} y={9} width={Math.max(3, z - a)} height={12} rx={2} />
          {b.stations.map((s) => <circle key={s} className="tl-station" cx={x(s)} cy={15} r={4.5} />)}
          {b.exact.map((s) => <path key={s} className="tl-exact" d={`M${x(s)} 4V26`} />)}
        </g>; })}
    </svg></div>;

  return <div className="tl" ref={box}>
    <div className="tl-axis" style={{ height: AXIS }}><div style={{ width: label }} />
      <svg width={W} height={AXIS} className="tl-scale" {...drag}>
        <rect width={W} height={AXIS} fill="transparent" />
        {ticks.map((t) => { const p = x(t.ms / 86400e3 + 2440587.5); return <g key={t.ms}><line className="tl-tick" x1={p} x2={p} y1={34} y2={AXIS} />{p < W - 26 && <text x={p + 3} y={32} className={t.year ? "yr" : ""}>{t.text}</text>}</g>; })}
      </svg></div>
    <div className="tl-line" style={{ left: label + x(at) }} role="slider" tabIndex={0} aria-label="Date" aria-valuemin={0} aria-valuemax={Math.round(to - from)} aria-valuenow={Math.round(at - from)} aria-valuetext={day(at, true)}
      onKeyDown={(e) => { const s = { ArrowLeft: -1, ArrowRight: 1, PageUp: 30, PageDown: -30 }[e.key]; if (s) { e.preventDefault(); onDate(Math.min(to, Math.max(from, at + s))); } }} {...drag}><span className={x(at) > W - 110 ? "flip" : ""}>{day(at)}</span></div>
    {moon && <MoonLane moon={moon} label={label} width={W} from={from} to={to} x={x} grid={ticks.map((t) => x(t.ms / 86400e3 + 2440587.5))} onDate={onDate} />}
    <div role="list" aria-label={`Active on ${day(at, true)}`}><p className="tl-group">Active on this date: {on.length}</p>{on.map(row)}</div>
    <div role="list" aria-label="Rest of the range"><p className="tl-group rule">Rest of the range: {off.length}</p>{off.map(row)}</div>
    {!rows.length && <p className="empty">Nothing falls within this orb in these dates. Try a wider orb, more planets or a longer range.</p>}
    <p className="caption legend"><span><svg width="26" height="14"><rect className="k-bar" y="2" width="26" height="10" rx="2" /></svg>in orb</span><span><svg width="6" height="18"><path className="tl-exact" d="M3 0V18" /></svg>exact</span><span><svg width="14" height="14"><circle className="tl-station" cx="7" cy="7" r="4.5" /></svg>planet turns retrograde or direct</span></p>
  </div>;
}
/** One row for the Moon itself: eclipses, phases, and the hours when it is void of course. Small marks give way when there is no room. */
function MoonLane({ moon, label, width, from, to, x, grid, onDate }: { moon: MoonResult; label: number; width: number; from: number; to: number; x: (jd: number) => number; grid: number[]; onDate: (jd: number) => void }) {
  const perDay = width / (to - from), inside = <T extends { jd: number }>(l: T[]) => l.filter((e) => e.jd >= from && e.jd <= to), eclipses = inside(moon.eclipses);
  const phases = perDay * 7 < 9 ? [] : inside(moon.phases).filter((p) => (perDay * 7 >= 18 || p.phase === "new" || p.phase === "full") && !eclipses.some((e) => Math.abs(e.jd - p.jd) < 1));
  const voids = perDay < 6 ? [] : moon.voids.filter((v) => v.to > from && v.from < to);
  if (!eclipses.length && !phases.length && !voids.length) return null;
  const mark = (jd: number, text: string, shape: React.ReactNode, cls: string) => <g key={text + jd} className={`moonmark ${cls}`} role="button" tabIndex={0} aria-label={text} onClick={() => onDate(jd)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onDate(jd); } }} transform={`translate(${x(jd)} 15)`}><title>{text}</title><rect x={-9} y={-15} width={18} height={ROW} fill="transparent" />{shape}</g>;
  return <div className="tl-row moonlane"><div className="tl-name" style={{ width: label }}><PointMark id="moon" /><span>{label > 200 ? voids.length ? "Moon, eclipses, void of course" : "Moon and eclipses" : "Moon"}</span></div>
    <svg width={width} height={ROW} className="tl-track">{grid.map((p) => <line key={p} className="tl-grid" x1={p} x2={p} y1={0} y2={ROW} />)}
      {voids.map((v) => { const text = `Moon void of course in ${cap(v.leaves)}, ${moment(v.from)} to ${moment(v.to)}`; return <g key={v.to} className="voidbar" role="button" tabIndex={0} aria-label={text} onClick={() => onDate(Math.max(from, v.from))} onKeyDown={(e) => { if (e.key === "Enter") onDate(Math.max(from, v.from)); }}><title>{text}</title><rect x={x(v.from)} y={23} width={Math.max(2, x(v.to) - x(v.from))} height={6} /></g>; })}
      {phases.map((p) => mark(p.jd, `${phaseName(p)}, ${moment(p.jd)}`, <PhaseShape phase={p.phase} />, ""))}
      {eclipses.map((e) => mark(e.jd, `${eclipseName(e)}, ${moment(e.jd)}`, <><circle r={8} className={e.of === "sun" ? "esun" : "emoon"} /><circle r={3.5} className="ecore" /></>, "eclipse"))}
    </svg></div>;
}
export const PhaseShape = ({ phase, r = 6 }: { phase: MoonResult["phases"][number]["phase"]; r?: number }) => <><circle r={r} className={phase === "new" ? "pdark" : "plight"} />{phase === "first quarter" && <path className="pdark" d={`M0 ${-r}A${r} ${r} 0 0 0 0 ${r}z`} />}{phase === "last quarter" && <path className="pdark" d={`M0 ${-r}A${r} ${r} 0 0 1 0 ${r}z`} />}</>;
