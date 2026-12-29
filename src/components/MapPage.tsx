"use client";
import tzlookup from "@photostructure/tz-lookup";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { BODIES } from "@/engine/chart";
import { useJob } from "@/engine/client";
import { distanceTo, mapLines, type AngleName, type MapLine } from "@/engine/space";
import type { BodyId } from "@/engine/types";
import { norm180 } from "@/engine/zodiac";
import { useLibrary } from "@/lib/library";
import { newId } from "@/lib/model";
import { POINT } from "@/lib/names";
import { nearestPlace } from "@/lib/places";
import { loadWorld, type WorldData } from "@/lib/skydata";
import { localAt } from "@/lib/time";
import type { GlyphId } from "@/brand/glyphs";
import { GlyphAt } from "./Glyph";
import { PlaceField } from "./PlaceField";
import { BIRTH, type Pick, type Whose } from "@/lib/picks";
import { useSelection } from "@/lib/selection";
import { Provenance, when } from "./Provenance";
import { PointMark, Positions } from "./Tables";
import { Wheel } from "./Wheel";

const ALL = [...BODIES, "node"] as BodyId[], NAME: Record<AngleName, string> = { rise: "Rising", culminate: "Highest", set: "Setting", anticulminate: "Lowest" }, SHORT: Record<AngleName, string> = { rise: "AC", culminate: "MC", set: "DC", anticulminate: "IC" };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), deg = (v: number, p: string, n: string) => `${Math.abs(v).toFixed(2)}° ${v < 0 ? n : p}`;
const MOVED: Whose = { ns: "moved:", who: "Moved chart’s " }, linePick = (l: MapLine): Pick => ({ code: `line-${l.id}-${l.angle}`, label: `${POINT[l.id]} ${NAME[l.angle].toLowerCase()} line`, detail: `the places where ${["sun", "moon"].includes(l.id) ? "the " : ""}${POINT[l.id]} was ${{ rise: "rising", culminate: "at its highest", set: "setting", anticulminate: "at its lowest" }[l.angle]} at birth`, parts: [l.id] });
type Spot = { label: string; lat: number; lon: number };
export function MapPage() {
  const { ready, current: c, settings, save, open } = useLibrary(), router = useRouter(), i = c.input, segs = i.zodiac.segments;
  const [world, setWorld] = useState<WorldData>(), [failed, setFailed] = useState(false), [on, setOn] = useState<BodyId[]>(["sun", "moon", "venus", "mars", "jupiter", "saturn"]), [box, setBox] = useState({ x: -180, y: -75, w: 360 }), [spot, setSpot] = useState<Spot>(), [text, setText] = useState(""), sel = useSelection();
  const svg = useRef<SVGSVGElement>(null), touches = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0), [width, setWidth] = useState(900);
  useEffect(() => { const el = svg.current; if (!el) return; const r = new ResizeObserver(([e]) => setWidth(e.contentRect.width || 900)); r.observe(el); return () => r.disconnect(); }, [ready]);
  useEffect(() => { loadWorld().then(setWorld, () => setFailed(true)); }, []);
  useEffect(() => { setSpot(undefined); setText(""); }, [c.clientId]);
  const extra = (settings.aspects.bodies ?? []).filter((b) => b !== "lilith"), spots = useJob(ready ? { kind: "spots", input: i, bodies: [...ALL, ...extra], stars: false } : null);
  const lines = useMemo(() => spots.data ? mapLines(spots.data.spots, spots.data.gst) : [], [spots.data]), here = spot ?? { label: c.place, lat: i.lat, lon: i.lon };
  const moved_chart = useJob(spots.data ? { kind: "chartAt", jd: spots.data.jd, input: { ...i, lat: here.lat, lon: here.lon }, aspects: settings.aspects } : null);
  const near = useMemo(() => lines.map((l) => ({ l, km: distanceTo(l, here.lat, here.lon) })).filter((x) => x.km <= 1000).sort((a, b) => a.km - b.km), [lines, here.lat, here.lon]);
  useEffect(() => sel.drop("moved:"), [here.lat, here.lon, sel.drop]);
  if (!ready) return <p className="empty">Opening your charts.</p>;
  // Labels and dots keep a readable size on a narrow screen.
  const H = box.w * 150 / 360, k = box.w / 360 * clamp(900 / width, 1, 1.9), shown = lines.filter((l) => on.includes(l.id as BodyId));
  /** A line stands out when it, or its planet, is picked. */
  const lit = (l: MapLine) => sel.has(linePick(l)) || sel.picks.some((p) => p.twin === l.id), any = shown.some(lit);
  const fit = (b: typeof box) => { const w = clamp(b.w, 24, 360), h = w * 150 / 360; return { w, x: clamp(b.x, -180, 180 - w), y: clamp(b.y, -90, 90 - h) }; }, zoom = (f: number, cx = box.x + box.w / 2, cy = box.y + H / 2) => setBox((b) => { const w = clamp(b.w * f, 24, 360), r = w / b.w; return fit({ w, x: cx - (cx - b.x) * r, y: cy - (cy - b.y) * r }); });
  const go = async (lat: number, lon: number) => { const s = { lat: +lat.toFixed(4), lon: +lon.toFixed(4) }; setSpot({ label: `${deg(s.lat, "N", "S")}, ${deg(s.lon, "E", "W")}`, ...s }); setText(""); const n = await nearestPlace(s.lat, s.lon).catch(() => undefined); if (n) setSpot((q) => q?.lat === s.lat && q.lon === s.lon ? { ...s, label: n.km < 8 ? n.label : `${Math.round(n.km)} km from ${n.label}` } : q); };
  const point = (e: PointerEvent) => { const b = svg.current!.getBoundingClientRect(); return { x: box.x + (e.clientX - b.left) / b.width * box.w, y: box.y + (e.clientY - b.top) / b.height * H }; };
  // A line is cut where it crosses the edge of the map, and labels go where the part in view begins.
  const path = (l: MapLine) => l.points.map(([x, y], n, a) => `${n && Math.abs(x - a[n - 1][0]) < 180 ? "L" : "M"}${x.toFixed(2)} ${(-y).toFixed(2)}`).join("");
  const labels = shown.flatMap((l) => { const flat = l.angle === "culminate" || l.angle === "anticulminate", y = flat ? box.y + 9 * k : box.y + H - 9 * k, x = flat ? l.points[0][0] : (() => { for (let n = 1; n < l.points.length; n++) { const [a, b] = [l.points[n - 1], l.points[n]]; if ((-a[1] - y) * (-b[1] - y) <= 0 && Math.abs(a[0] - b[0]) < 180) return a[0] + (b[0] - a[0]) * ((-y - a[1]) / (b[1] - a[1] || 1)); } return NaN; })(); return x > box.x && x < box.x + box.w ? [{ l, x, y, flat }] : []; });
  for (const flat of [true, false]) { const row = labels.filter((q) => q.flat === flat).sort((a, b) => a.x - b.x), gap = 12.5 * k; for (let n = 0; n < 40; n++) for (let m = 1; m < row.length; m++) { const d = row[m].x - row[m - 1].x; if (d < gap) { row[m - 1].x -= (gap - d) / 2; row[m].x += (gap - d) / 2; } }
    for (const q of row) q.x = clamp(q.x, box.x + 7 * k, box.x + box.w - 7 * k); }
  const zone = (() => { try { return tzlookup(here.lat, here.lon); } catch { return null; } })();
  const keep = () => { const t = localAt(spots.data!.jd, zone), id = newId(); save({ clientId: id, name: `${c.name}, moved to ${here.label}`.slice(0, 200), place: here.label, zone, offsetSource: "records", input: { ...i, ...t, lat: here.lat, lon: here.lon }, tags: ["relocated"], notes: "", updatedAt: Date.now() }); open(id); router.push("/"); };
  const error = spots.error ?? moved_chart.error;
  if (i.unknownTime) return <div className="page"><h1 className="title">Map for {c.name}</h1><p className="empty">The map needs a birth time. The lines move a quarter of the way round the world every six hours, so without one they could be anywhere. Add a time from the Chart page if you learn it.</p></div>;
  return <div className="page">
    <div className="head"><div><h1 className="title">Map for {c.name}</h1><p>{when(c)}, {c.place}</p></div><div className="tools noprint"><button className="btn" disabled={!spot || !spots.data} onClick={keep}>Save the moved chart</button><button className="btn dl" onClick={() => window.print()}>Print or save PDF</button></div></div>
    {(error || failed) && <p className="notice error" role="alert">{error ?? "The map could not load. Check your connection and open this page again."}</p>}
    <fieldset className="checks noprint"><legend className="sr">Planets on the map</legend>{[...ALL, ...extra].map((b) => <label key={b} className="check"><input type="checkbox" checked={on.includes(b)} onChange={() => setOn(on.includes(b) ? on.filter((x) => x !== b) : [...on, b])} /><PointMark id={b} />{POINT[b]}</label>)}</fieldset>
    <div className="mapbox"><svg ref={svg} className="map" viewBox={`${box.x} ${box.y} ${box.w} ${H}`} role="img" aria-label="World map of planet lines. Search for a place below to move the chart there."
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); if (!touches.current.size) moved.current = 0; touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
      onPointerMove={(e) => { const t = touches.current, was = t.get(e.pointerId); if (!was) return; const now = { x: e.clientX, y: e.clientY }, r = svg.current!.getBoundingClientRect(); moved.current += Math.hypot(now.x - was.x, now.y - was.y);
        if (t.size === 2) { const o = [...t].find(([id]) => id !== e.pointerId)![1], a = Math.hypot(was.x - o.x, was.y - o.y), b = Math.hypot(now.x - o.x, now.y - o.y); if (a > 5 && b > 5) { const p = point(e); zoom(a / b, p.x, p.y); } } else if (moved.current > 6) setBox((b) => fit({ ...b, x: b.x - (now.x - was.x) / r.width * b.w, y: b.y - (now.y - was.y) / r.width * b.w }));
        t.set(e.pointerId, now); }}
      onPointerCancel={(e) => { touches.current.delete(e.pointerId); }}
      onPointerUp={(e) => { touches.current.delete(e.pointerId); if (moved.current <= 6 && !touches.current.size) { const p = point(e); void go(clamp(-p.y, -89, 89), norm180(p.x)); } }}>
      <rect x={-180} y={-90} width={360} height={180} className="sea" />
      {world && <><path className="land" d={world.land} /><path className="frontier" d={world.borders} /></>}
      {shown.map((l) => <path key={l.id + l.angle} className={`ln ${l.angle}${any ? lit(l) ? " strong" : " dim" : ""}`} d={path(l)}><title>{`${POINT[l.id]} ${NAME[l.angle].toLowerCase()}`}</title></path>)}
      <g className="birthplace"><circle cx={i.lon} cy={-i.lat} r={2 * k} /><title>{c.place}</title></g>
      {spot && <g className="chosen"><circle cx={spot.lon} cy={-spot.lat} r={3.4 * k} /><circle className="ecore" cx={spot.lon} cy={-spot.lat} r={1.1 * k} /></g>}
      {labels.map(({ l, x, y }) => <g key={l.id + l.angle} {...sel.item(linePick(l))} onPointerDown={(e) => { e.stopPropagation(); sel.item(linePick(l)).onPointerDown(e); }} aria-label={linePick(l).label} className={`maplabel ${l.angle}${any && !lit(l) ? " dim" : ""}`} transform={`translate(${x} ${y}) scale(${k})`}><title>{`${POINT[l.id]} ${NAME[l.angle].toLowerCase()}`}</title><rect x={-6} y={-8} width={12} height={16} rx={1.5} /><GlyphAt id={l.id as GlyphId} x={0} y={-2.6} size={8.5} halo={false} /><text y={6}>{SHORT[l.angle]}</text></g>)}
    </svg></div>
    <div className="skytools noprint"><p className="caption legend">{(["rise", "culminate", "set", "anticulminate"] as const).map((a) => <span key={a}><svg width="28" height="8" viewBox="0 0 28 8"><path className={`ln key ${a}`} d="M0 4H28" /></svg>{NAME[a]} ({SHORT[a]})</span>)}</p>
      <div className="steps"><button className="btn" aria-label="Closer" onClick={() => spot ? zoom(0.6, spot.lon, -spot.lat) : zoom(0.6)}>+</button><button className="btn" aria-label="Wider" onClick={() => zoom(1 / 0.6)}>−</button><button className="btn" onClick={() => setBox({ x: -180, y: -75, w: 360 })}>Whole world</button></div></div>
    <div className="split">
      <div className="wheelbox">{moved_chart.data ? <Wheel id="moved" chart={moved_chart.data} segments={segs} title={`${c.name}, seen from ${here.label}`} whose={spot ? MOVED : BIRTH} again /> : !error && <p className="empty">Working out the chart.</p>}</div>
      <div className="side">
        <div className="noprint"><PlaceField label="Move the chart to" value={text} onText={setText} onPick={(p) => { setText(p.label); setSpot(p); setBox((b) => b.w < 360 ? fit({ ...b, x: p.lon - b.w / 2, y: -p.lat - b.w * 75 / 360 }) : b); }} /></div>
        <h2 className="heading">{spot ? here.label : `${c.place}, the birthplace`}</h2><p className="caption">{spot ? "The same moment, seen from here: the planets stay in their signs, and the angles and houses move." : "Choose a place on the map, or search for one, to see the chart from there."}</p>
        <h3 className="label">Lines within 1,000 km</h3>
        {near.length ? <table className="table"><tbody>{near.map(({ l, km }) => <tr key={l.id + l.angle} {...sel.row(linePick(l))}><td><button className="rowbtn" aria-pressed={sel.has(linePick(l))}><span className="named"><PointMark id={l.id} />{POINT[l.id]} {NAME[l.angle].toLowerCase()} ({SHORT[l.angle]})</span></button></td><td className="n"><b>{Math.round(km).toLocaleString("en-US")} km</b></td></tr>)}</tbody></table> : <p className="caption">No planet line passes this close.</p>}
        {moved_chart.data && <Positions chart={moved_chart.data} segments={segs} whose={spot ? MOVED : BIRTH} again />}
      </div>
    </div>
    <p className="caption">A line joins the places where that planet was exactly rising, highest, setting or lowest at the moment of the chart, by its true position in the sky. The time of birth moves every line: four minutes is one degree, about 111 km at the equator.</p>
    <Provenance chart={c} />
  </div>;
}
