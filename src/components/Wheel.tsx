"use client";
import type { ReactElement } from "react";
import type { AspectId, Chart, Point, PointId, Segment } from "@/engine/types";
import type { GlyphId } from "@/brand/glyphs";
import { ANGLE, MAJOR, NATURE, separation } from "@/engine/aspects";
import { mod, place, widthOf } from "@/engine/zodiac";
import { ASPECT, ELEMENT, POINT, SHORT, cap, degMin } from "@/lib/names";
import { aspectPick, degreePick, housePick, pointPick, signPick, starPick, type Pick, type Whose } from "@/lib/picks";
import { useSelection } from "@/lib/selection";
import { GlyphAt } from "./Glyph";

type Label = { p: Point; x: number };
/** Pushes labels apart around the circle until none is closer than `gap` degrees. */
export function spread(points: Point[], gap: number): Label[] {
  const a = points.map((p) => ({ p, x: p.lon })).sort((m, n) => m.x - n.x);
  if (a.length < 2) return a;
  for (let k = 0; k < 500; k++) {
    let moved = false;
    for (let i = 0; i < a.length; i++) {
      const u = a[i], v = a[(i + 1) % a.length]; let d = mod(v.x - u.x); if (d > 270) d -= 360;
      if (d < gap - 0.01) { const f = (gap - d) / 2; u.x -= f; v.x += f; moved = true; }
    }
    if (!moved) break;
  }
  return a;
}

type Props = { chart: Chart; segments: Segment[]; title: string; rings?: Ring[]; skyOrb?: number; /** The orb for a point in the outer ring and an aspect, or none when it is off. */ orbOf?: (id: PointId, type: AspectId) => number | undefined; id?: string;
  /** Whose chart this is. Leave it out where nothing can be picked, and give `selected` and `onSelect` instead. */
  whose?: Whose; /** This is the birth chart drawn another way, so its planets light up with the birth chart’s. */ again?: boolean; selected?: PointId; onSelect?: (id: PointId | undefined) => void };
/** Outer rings, from the inside out. Lines are drawn from the outermost ring to the birth chart. */
export type Ring = { name: string; points: Point[]; /** Makes its points something to pick. */ pick?: (p: Point) => Pick };
export function Wheel({ chart, segments, title, selected, onSelect, rings, skyOrb = 1, orbOf = (_, t) => MAJOR.includes(t) ? skyOrb : undefined, id, whose, again }: Props) {
  const sel = useSelection(), w = whose, mine = (p: Point) => pointPick(p, segments, chart.cusps, w, again || !w?.ns ? p.id : undefined);
  /** The points of this chart that are chosen. With none, nothing is dimmed. */
  const lit = new Set<PointId>(w ? chart.points.filter((p) => sel.has(mine(p))).map((p) => p.id) : selected ? [selected] : []);
  // The wheel's own lines, signs and houses are also in the tables, so the Tab key doesn't stop at each of them here.
  const part = (p: Pick, cls: string) => { const { tabIndex, ...x } = sel.item(p); return { ...x, tabIndex: -1, "aria-label": p.label, className: `${cls} part${x["aria-pressed"] ? " picked" : ""}` }; };
  const extra = rings?.length ? rings.length - 1 : 0, sky = rings?.at(-1)?.points;
  const C = 330 + extra * 72, R = 322 + extra * 72, S = sky ? R - 36 : 276, N = sky ? 214 : S, A = sky ? 116 : 112;
  const timed = chart.points.some((p) => p.id === "asc");
  // With no birth time there is no Ascendant to put on the left, so the first sign goes there.
  const asc = chart.points.find((p) => p.id === "asc")?.lon ?? segments[0].start;
  const pt = (lon: number, r: number) => { const t = (180 + mod(lon - asc)) * Math.PI / 180; return [C + r * Math.cos(t), C - r * Math.sin(t)] as const; };
  const P = (lon: number, r: number) => pt(lon, r).map((n) => n.toFixed(1)).join(" ");
  const line = (lon: number, a: number, b: number) => `M${P(lon, a)}L${P(lon, b)}`;
  const shown = sky ? chart.points.filter((p) => p.id !== "ds" && p.id !== "ic") : chart.points;
  const lon = Object.fromEntries(chart.points.map((p) => [p.id, p.lon])) as Record<PointId, number>;
  // The axis stops for its own label instead of striking it through.
  const broken = (l: number) => line(l, N, N - 12) + line(l, sky ? 136 : 144, A);
  const twelve = chart.cusps.length === 12;
  const ticks = Array.from({ length: 360 }, (_, d) => line(d, S, S - (d % 10 ? d % 5 ? 4 : 7 : 11))).join("");

  const marks = (labels: Label[], edge: number, rg: number, rd: number, rm: number | null, rs: number | null, size: number, natal: boolean, ring = "") => labels.map(({ p, x }) => {
    const pick = natal ? w && mine(p) : rings?.find((r) => r.name === ring)?.pick?.(p), q = place(p.lon, segments), g = pt(x, rg), d = pt(x, rd), on = natal ? lit.size ? lit.has(p.id) : p.id === "sun" : !!pick && sel.has(pick), short = SHORT[p.id];
    const end = pt(x, (rm ?? rd) + 4), body: ReactElement = <>
      {pick && <path className="pickbody" d={`M${g[0]} ${g[1]}L${end[0]} ${end[1]}`} />}
      <path className="lead" d={`M${P(p.lon, edge)}L${P(p.lon, edge - 11)}L${P(x, rg + size * 0.72)}`} />
      {on && <circle className="sundisc" cx={g[0]} cy={g[1]} r={size * 0.7} />}
      <g className={on ? "on" : ""}>{short ? <text className="ax" x={g[0]} y={g[1] + 6}>{short}</text> : <GlyphAt id={p.id as GlyphId} x={g[0]} y={g[1]} size={size} halo={!on} />}</g>
      <text className="deg" x={d[0]} y={d[1] + 6}>{q.deg}°</text>
      {rs && <GlyphAt id={q.sign} x={pt(x, rs)[0]} y={pt(x, rs)[1]} size={14} />}
      {rm && <text className="min" x={pt(x, rm)[0]} y={pt(x, rm)[1] + 5}>{String(q.min).padStart(2, "0")}′</text>}
      {p.retro && rm && !short && p.id !== "node" && p.id !== "southnode" && <GlyphAt id="retrograde" x={pt(x, rm - 19)[0]} y={pt(x, rm - 19)[1]} size={12} />}
    </>;
    const label = `${natal ? "" : `${ring} `}${POINT[p.id]}, ${q.deg}° ${q.min}′ ${cap(q.sign)}`;
    if (pick) return <g key={p.id} {...sel.item(pick)} className="hit" aria-label={label}><title>{label}</title>{body}</g>;
    return natal && onSelect
      ? <g key={p.id} className="hit" role="button" tabIndex={0} aria-label={label} aria-pressed={selected === p.id} onClick={() => onSelect(selected === p.id ? undefined : p.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(selected === p.id ? undefined : p.id); } }}><title>{label}</title>{body}</g>
      : <g key={p.id}><title>{label}</title>{body}</g>;
  });

  const outer = rings?.at(-1);
  const links = (sky ? sky.flatMap((s) => shown.flatMap((n) => (Object.keys(ANGLE) as AspectId[]).map((t) => ({ t, orb: Math.abs(separation(s.lon, n.lon) - ANGLE[t]) })).filter(({ t, orb }) => orb <= (orbOf(s.id, t) ?? -1)).map(({ t, orb }) => {
      const from = w && outer?.pick?.(s), to = w && mine(n); return { a: s.lon, b: n.lon, type: t, ends: [from && sel.has(from), lit.has(n.id)], key: `${s.id}${n.id}${t}`, pick: from && to ? { code: `${from.code.split("@")[0]}-${t}-${to.code}${from.code.includes("@") ? `@${from.code.split("@")[1]}` : ""}`, label: `${from.label} ${ASPECT[t]} ${w.ns ? to.label : `natal ${to.label}`}`, detail: `orb ${degMin(orb)}`, parts: [from.code, to.code], span: from.span } as Pick : undefined };
    })))
    : chart.aspects.filter((a) => !["ascds", "dsasc", "mcic", "icmc"].includes(a.a + a.b)).map((a) => ({ a: lon[a.a], b: lon[a.b], type: a.type, ends: [lit.has(a.a), lit.has(a.b)], key: `${a.a}${a.b}${a.type}`, pick: w && aspectPick(a, w) }))).map((l) => ({ ...l, own: !!l.pick && sel.has(l.pick) }));
  // With one point chosen, its lines stand out. With more, the lines that join them do.
  const chosen = lit.size + (outer?.pick ? sky!.filter((s) => sel.has(outer.pick!(s))).length : 0), joined = links.some((l) => l.ends[0] && l.ends[1]), lone = links.some((l) => l.own);
  const linked = links.map((l) => ({ ...l, on: l.own || (!chosen ? !lone : chosen > 1 && joined ? !!(l.ends[0] && l.ends[1]) : !!(l.ends[0] || l.ends[1])) }));
  // Each line carries its aspect's symbol, moved along the line until it is clear of the others.
  const placed: { x: number; y: number; id: GlyphId; nature: string; on: boolean; key: string }[] = [];
  if (!sky) for (const l of linked) {
    if (l.type === "conjunction") continue;
    const u = pt(l.a, A), v = pt(l.b, A), at = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82].map((t) => ({ x: u[0] + (v[0] - u[0]) * t, y: u[1] + (v[1] - u[1]) * t }));
    const room = (q: { x: number; y: number }) => Math.min(...placed.map((o) => Math.hypot(o.x - q.x, o.y - q.y)), 99);
    placed.push({ ...(at.find((q) => room(q) > 14) ?? at.reduce((m, q) => room(q) > room(m) ? q : m)), id: l.type, nature: NATURE[l.type], on: l.on, key: l.key });
  }
  // Stars sit on the inner edge of the signs. Only those within a degree of something in the chart are named, outside the house cusps.
  const stars = sky ? [] : (chart.stars ?? []).map((s) => ({ s, met: chart.points.some((p) => separation(p.lon, s.lon) <= 1) })), named = stars.filter((x) => x.met).map((x) => ({ p: { ...x.s, id: "sun" as PointId, retro: false }, name: POINT[x.s.id], x: x.s.lon })).sort((a, b) => a.x - b.x);
  for (let k = 0; k < 40; k++) for (let i = 0; i < named.length; i++) { const u = named[i], v = named[(i + 1) % named.length]; if (u === v) break; let d = mod(v.x - u.x); if (d > 270) d -= 360; if (d < 2.4) { u.x -= (2.4 - d) / 2; v.x += (2.4 - d) / 2; } }
  const M = sky ? 0 : named.length ? 112 : 40;

  return (
    <svg id={id} className={sky ? "wheel" : "wheel full"} viewBox={`${-M} ${-M} ${2 * C + 2 * M} ${2 * C + 2 * M}`} role="group" aria-label={`Chart wheel, ${title}`}>
      {segments.map((s, i) => {
        const w = widthOf(segments, i), e = s.start + w, big = w > 180 ? 1 : 0, m = pt(s.start + w / 2, (R + S) / 2);
        return <g key={s.sign} {...(whose ? part(signPick(s.sign, segments, whose), "sign") : {})}><title>{cap(s.sign)}</title><path className={`seg ${ELEMENT[s.sign]}`} d={`M${P(s.start, R)}A${R} ${R} 0 ${big} 0 ${P(e, R)}L${P(e, S)}A${S} ${S} 0 ${big} 1 ${P(s.start, S)}z`} /><GlyphAt id={s.sign} x={m[0]} y={m[1]} size={w < 10 ? 20 : 27} halo={false} /></g>;
      })}
      <path className="tick" d={ticks} />
      {w && <path className="pickdegree" d={`M${C - S + 6} ${C}A${S - 6} ${S - 6} 0 1 0 ${C + S - 6} ${C}A${S - 6} ${S - 6} 0 1 0 ${C - S + 6} ${C}`} onClick={(e) => { const b = e.currentTarget.ownerSVGElement!.getBoundingClientRect(), k = (2 * C + 2 * M) / b.width, x = (e.clientX - b.left) * k - M - C, y = (e.clientY - b.top) * k - M - C, d = degreePick(mod(asc + Math.atan2(-y, x) * 180 / Math.PI - 180), segments, chart.cusps, w); if (e.shiftKey || e.metaKey || e.ctrlKey || sel.many) sel.toggle(d); else sel.only(d); }}><title>Pick this degree</title></path>}
      {w && sel.picks.filter((p) => p.pos?.id === "degree" && p.pos.set === w.ns).map((p) => <path key={p.code} className="degreemark" d={line(p.pos!.lon, S, S - 20)} />)}
      {stars.map(({ s, met }) => { const [x, y] = pt(s.lon, S), q = place(s.lon, segments), t = `${POINT[s.id]}, ${q.deg}° ${q.min}′ ${cap(q.sign)}`; return <g key={s.id} {...(w && !w.ns ? part(starPick(s, segments, chart.cusps), met ? "fixstar met" : "fixstar") : { className: met ? "fixstar met" : "fixstar" })}><title>{t}</title><circle cx={x} cy={y} r={met ? 5 : 3} /></g>; })}
      {named.map((n) => { const [x, y] = pt(n.x, R + 46), a = 180 - mod(n.x - asc), t = mod(a), flip = t > 90 && t < 270; return <g key={n.name} className="starname"><path className="lead" d={`M${P(n.p.lon, R)}L${P(n.p.lon, R + 6)}L${P(n.x, R + 42)}`} /><text transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(flip ? t + 180 : t).toFixed(1)})`} style={{ textAnchor: flip ? "end" : "start" }} dy={4}>{n.name}</text></g>; })}
      {chart.cusps.map((c, i) => { const w = mod(chart.cusps[(i + 1) % chart.cusps.length] - c), mid = c + w / 2, n = pt(mid + ([lon.mc, lon.ic].some((l) => separation(l, mid) < 5) ? w / 4 : 0), A + 12); return <g key={i}>{(sky || ![lon.asc, lon.ds, lon.mc, lon.ic].some((l) => separation(l, c) < 0.5)) && <path className="house" d={line(c, N - (sky ? 0 : 11), A)} />}<g {...(whose ? part(housePick(i + 1, chart.cusps, segments, whose), "hn-g") : {})}>{whose && <circle className="pickspot" cx={n[0]} cy={n[1]} r={13} />}<text className="hn" x={n[0]} y={n[1] + 5}>{i + 1}</text></g></g>; })}
      {timed && <><path className="axis" d={broken(lon.asc) + (sky ? line(lon.ds, N, A) : broken(lon.ds))} />
      <path className={twelve ? "axis thin" : "axis"} d={broken(lon.mc) + (sky ? line(lon.ic, N, A) : broken(lon.ic))} /></>}
      {[R, S, A, ...(sky ? [N] : []), ...Array.from({ length: extra }, (_, k) => N + 72 * (k + 1))].map((r) => <circle key={r} className="ring" cx={C} cy={C} r={r} />)}
      {linked.filter((l) => l.type !== "conjunction").map((l) => <path key={l.key} className={`asp ${NATURE[l.type]} ${l.type}${l.on ? "" : " dim"}`} d={`M${P(l.a, A)}L${P(l.b, A)}`} />)}
      {linked.filter((l) => l.type !== "conjunction" && l.pick).map((l) => <g key={l.key} {...part(l.pick!, "line")}><title>{`${l.pick!.label}, ${l.pick!.detail}`}</title><path className="pickline" d={`M${P(l.a, A)}L${P(l.b, A)}`} /></g>)}
      {placed.map((q) => <g key={q.key} className={`aspmark ${q.nature}${q.on ? "" : " dim"}`}><GlyphAt id={q.id} x={q.x} y={q.y} size={11} /></g>)}
      {!sky && chart.cusps.map((c, i) => { const q = place(c, segments), [x, y] = pt(c, R + 24); return <g key={i} {...(w ? part(housePick(i + 1, chart.cusps, segments, w), "cusp") : { className: "cusp" })}><title>{`House ${i + 1} starts at ${q.deg}° ${q.min}′ ${cap(q.sign)}`}</title><text x={x} y={y - 3}>{q.deg}° {String(q.min).padStart(2, "0")}′</text><GlyphAt id={q.sign} x={x} y={y + 9} size={13} halo={false} /></g>; })}
      {rings?.map((r, k) => { const e = N + 72 * (k + 1), id = `ring${k}`; return <g key={id}>{k < extra && <path className="tick" d={Array.from({ length: 72 }, (_, d) => line(d * 5, e, e - (d % 2 ? 4 : 7))).join("")} />}{marks(spread(r.points, k ? 7.5 : 9), e, e - 22, e - 53, null, null, 21, false, r.name)}</g>; })}
      {sky ? marks(spread(shown, 11.5), N, 186, 153, null, null, 23, true) : marks(spread(shown, 10.5), S, 242, 211, 162, 186, 25, true)}
    </svg>
  );
}
