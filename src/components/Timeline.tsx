"use client";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { NATURE } from "@/engine/aspects";
import type { MoonResult, Segment, Station, TransitBar } from "@/engine/types";
import { ASPECT, POINT, cap, degMin, eclipseName, mover, phaseName } from "@/lib/names";
import { addDay, day, fromIso, iso, jdToMs, moment } from "@/lib/time";
import { barPick, datesPick, eclipsePick, hitPick, phasePick, stationPick, voidPick, type Pick } from "@/lib/picks";
import { useSelection } from "@/lib/selection";
import { PointMark } from "./Tables";
import { Glyph } from "./Glyph";

const ROW = 30, AXIS = 44;
type Row = { key: string; layer: TransitBar["layer"]; body: TransitBar["body"]; target: TransitBar["target"]; type: TransitBar["type"]; bars: TransitBar[] };
export { day, moment };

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

type Props = { moon?: MoonResult; bars: TransitBar[]; from: number; to: number; at: number; onDate: (jd: number) => void; segments: Segment[]; cusps: number[]; turns: Station[]; /** Runs when a bar is chosen by itself. */ onSelect: (b: TransitBar) => void };
export function Timeline({ moon, bars, from, to, at, segments, cusps, turns, onDate, onSelect }: Props) {
  const sel = useSelection(), [sweep, setSweep] = useState<{ a: number; b: number }>(), sweeping = useRef<{ x: number; jd: number; id: number; on: boolean }>(undefined), swept = useRef(false);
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

  const jdAt = (e: PointerEvent) => { const b = box.current!.getBoundingClientRect(); return Math.min(to, Math.max(from, from + ((e.clientX - b.left - label) / W) * (to - from))); };
  const toDate = (e: PointerEvent) => onDate(jdAt(e));
  /** Dragging across the rows picks a stretch of whole days. A drag up or down on a touch screen still scrolls the page. */
  const days = (x: number, y: number) => ({ a: fromIso(iso(Math.min(x, y))), b: addDay(fromIso(iso(Math.min(Math.max(x, y), to - 0.01)))) });
  const across = {
    onPointerDown: (e: PointerEvent) => { swept.current = false; if (e.button || (e.target as Element).closest(".tl-name")) return; sweeping.current = { x: e.clientX, jd: jdAt(e), id: e.pointerId, on: false }; },
    onPointerMove: (e: PointerEvent) => { const s = sweeping.current; if (!s || s.id !== e.pointerId) return; if (!s.on && Math.abs(e.clientX - s.x) > 8) { s.on = true; (e.currentTarget as Element).setPointerCapture(e.pointerId); } if (s.on) setSweep(days(s.jd, jdAt(e))); },
    onPointerUp: (e: PointerEvent) => { const s = sweeping.current; sweeping.current = undefined; setSweep(undefined); if (!s?.on) return; swept.current = true; const d = days(s.jd, jdAt(e)), p = datesPick(d.a, d.b); if (e.shiftKey || sel.many) sel.add([p]); else sel.only(p); },
    onPointerCancel: () => { sweeping.current = undefined; setSweep(undefined); },
    onClickCapture: (e: React.MouseEvent) => { if (swept.current) { swept.current = false; e.stopPropagation(); } },
  };
  const spans = [...sel.picks.filter((p) => /^(day|dates)@/.test(p.code) && p.span!.to > from && p.span!.from < to).map((p) => ({ key: p.code, a: p.span!.from, b: p.span!.to })), ...(sweep ? [{ key: "sweep", ...sweep }] : [])];
  const start = (e: PointerEvent) => { dragging.current = true; (e.currentTarget as Element).setPointerCapture(e.pointerId); toDate(e); };
  const drag = { onPointerDown: start, onPointerMove: (e: PointerEvent) => { if (dragging.current) toDate(e); }, onPointerUp: () => { dragging.current = false; }, onPointerCancel: () => { dragging.current = false; } };

  const row = (r: Row) => <div className={`tl-row${r.bars.some((b) => sel.has(barPick(b)) || barPick(b).parts!.some((c) => sel.has(c))) ? " joined" : ""}`} key={r.key} role="listitem">
    <div className="tl-name" style={{ width: label }} title="Pick the nearest one" onClick={(e) => { const p = barPick(r.bars.toSorted((a, b) => Math.abs((a.exact[0] ?? a.closest.jd) - at) - Math.abs((b.exact[0] ?? b.closest.jd) - at))[0]); if (e.shiftKey || sel.many) sel.toggle(p); else sel.only(p); }}>{r.layer !== "transit" && <span className="lay" aria-hidden="true">{r.layer === "arc" ? "SA" : "P"}</span>}<PointMark id={r.body} /><Glyph id={r.type} size={18} className={NATURE[r.type]} /><PointMark id={r.target} />{label > 200 && <span>{r.layer === "arc" ? "Arc " : r.layer === "progressed" ? "Prog. " : ""}{brief(r.body)} {ASPECT[r.type]} {brief(r.target)}</span>}</div>
    <svg width={W} height={ROW} className="tl-track">
      {ticks.map((t) => { const p = x(t.ms / 86400e3 + 2440587.5); return <line key={t.ms} className="tl-grid" x1={p} x2={p} y1={0} y2={ROW} />; })}
      {r.bars.map((b) => { const a = x(b.enter), z = x(b.leave), text = `${mover(b.layer, b.body)} ${ASPECT[b.type]} ${POINT[b.target]}. ${b.openStart ? "Began before" : "From"} ${day(b.enter)} to ${day(b.leave)}. ${b.exact.length ? `Exact ${b.exact.map((e) => day(e)).join(", ")}` : `Closest ${day(b.closest.jd)}, ${degMin(b.closest.orb)} away`}.${b.stations.length ? ` Station ${b.stations.map((e) => day(e)).join(", ")}.` : ""}`;
        return <g key={b.id} {...sel.item(barPick(b), () => onSelect(b))} className={`tl-bar ${NATURE[b.type]}${sel.has(barPick(b)) ? " on" : ""}`} aria-label={text}>
          <title>{text}</title><rect className="tl-hit" x={a - 3} y={0} width={Math.max(8, z - a + 6)} height={ROW} /><rect className="tl-fill" x={a} y={9} width={Math.max(3, z - a)} height={12} rx={2} />
          {b.stations.map((s) => { const t = turns.find((y) => y.layer === b.layer && y.body === b.body && Math.abs(y.jd - s) < 0.01), p = t && stationPick(t, segments); if (!p) return <circle key={s} className="tl-station" cx={x(s)} cy={15} r={4.5} />; return <g key={s} {...sel.item(p, () => onDate(s))} tabIndex={-1} className={`tl-mark${sel.has(p) ? " on" : ""}`} aria-label={p.label}><title>{p.label}</title><rect className="tl-hit" x={x(s) - 7} y={3} width={14} height={24} /><circle className="tl-station" cx={x(s)} cy={15} r={4.5} /></g>; })}
          {b.exact.map((s) => { const p = hitPick(b, s); return <g key={s} {...sel.item(p, () => onDate(s))} tabIndex={-1} className={`tl-mark${sel.has(p) ? " on" : ""}`} aria-label={p.label}><title>{p.label}</title><rect className="tl-hit" x={x(s) - 5} y={0} width={10} height={ROW} />{sel.has(p) && <circle className="tl-dot" cx={x(s)} cy={15} r={8} />}<path className="tl-exact" d={`M${x(s)} 4V26`} /></g>; })}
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
    {spans.map((q) => <div key={q.key} className="tl-span" style={{ left: label + x(q.a), width: Math.max(3, x(q.b) - x(q.a)) }} aria-hidden="true" />)}
    <div className="tl-rows" {...across}>
    {moon && <MoonLane moon={moon} label={label} width={W} from={from} to={to} x={x} grid={ticks.map((t) => x(t.ms / 86400e3 + 2440587.5))} onDate={onDate} segments={segments} cusps={cusps} />}
    <div role="list" aria-label={`Active on ${day(at, true)}`}><p className="tl-group">Active on this date: {on.length}</p>{on.map(row)}</div>
    <div role="list" aria-label="Rest of the range"><p className="tl-group rule">Rest of the range: {off.length}</p>{off.map(row)}</div>
    </div>
    {!rows.length && <p className="empty">Nothing falls within this orb in these dates. Try a wider orb, more planets or a longer range.</p>}
    <p className="caption legend"><span><svg width="26" height="14"><rect className="k-bar" y="2" width="26" height="10" rx="2" /></svg>in orb</span><span><svg width="6" height="18"><path className="tl-exact" d="M3 0V18" /></svg>exact</span><span>drag across the rows to pick a stretch of time</span><span><svg width="14" height="14"><circle className="tl-station" cx="7" cy="7" r="4.5" /></svg>planet turns retrograde or direct</span></p>
  </div>;
}
/** One row for the Moon itself: eclipses, phases, and the hours when it is void of course. Small marks give way when there is no room. */
function MoonLane({ moon, label, width, from, to, x, grid, onDate, segments, cusps }: { segments: Segment[]; cusps: number[]; moon: MoonResult; label: number; width: number; from: number; to: number; x: (jd: number) => number; grid: number[]; onDate: (jd: number) => void }) {
  const perDay = width / (to - from), inside = <T extends { jd: number }>(l: T[]) => l.filter((e) => e.jd >= from && e.jd <= to), eclipses = inside(moon.eclipses);
  const phases = perDay * 7 < 9 ? [] : inside(moon.phases).filter((p) => (perDay * 7 >= 18 || p.phase === "new" || p.phase === "full") && !eclipses.some((e) => Math.abs(e.jd - p.jd) < 1));
  const voids = perDay < 6 ? [] : moon.voids.filter((v) => v.to > from && v.from < to);
  if (!eclipses.length && !phases.length && !voids.length) return null;
  const sel = useSelection(), mark = (p: Pick, jd: number, text: string, shape: React.ReactNode, cls: string) => <g key={text + jd} {...sel.item(p, () => onDate(jd))} className={`moonmark ${cls}${sel.has(p) ? " on" : ""}`} aria-label={text} transform={`translate(${x(jd)} 15)`}><title>{text}</title><rect className="moonhit" x={-9} y={-15} width={18} height={ROW} />{shape}</g>;
  return <div className="tl-row moonlane"><div className="tl-name" style={{ width: label }}><PointMark id="moon" /><span>{label > 200 ? voids.length ? "Moon, eclipses, void of course" : "Moon and eclipses" : "Moon"}</span></div>
    <svg width={width} height={ROW} className="tl-track">{grid.map((p) => <line key={p} className="tl-grid" x1={p} x2={p} y1={0} y2={ROW} />)}
      {voids.map((v) => { const text = `Moon void of course in ${cap(v.leaves)}, ${moment(v.from)} to ${moment(v.to)}`; return <g key={v.to} {...sel.item(voidPick(v), () => onDate(Math.max(from, v.from)))} className={`voidbar${sel.has(voidPick(v)) ? " on" : ""}`} aria-label={text}><title>{text}</title><rect x={x(v.from)} y={23} width={Math.max(2, x(v.to) - x(v.from))} height={6} /></g>; })}
      {phases.map((p) => mark(phasePick(p, segments, cusps), p.jd, `${phaseName(p)}, ${moment(p.jd)}`, <PhaseShape phase={p.phase} />, ""))}
      {eclipses.map((e) => mark(eclipsePick(e, segments, cusps), e.jd, `${eclipseName(e)}, ${moment(e.jd)}`, <><circle r={8} className={e.of === "sun" ? "esun" : "emoon"} /><circle r={3.5} className="ecore" /></>, "eclipse"))}
    </svg></div>;
}
export const PhaseShape = ({ phase, r = 6 }: { phase: MoonResult["phases"][number]["phase"]; r?: number }) => <><circle r={r} className={phase === "new" ? "pdark" : "plight"} />{phase === "first quarter" && <path className="pdark" d={`M0 ${-r}A${r} ${r} 0 0 0 0 ${r}z`} />}{phase === "last quarter" && <path className="pdark" d={`M0 ${-r}A${r} ${r} 0 0 1 0 ${r}z`} />}</>;
