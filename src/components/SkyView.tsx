"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { GLYPHS, type GlyphId } from "@/brand/glyphs";
import { turn, vec, type SkyResult, type Vec } from "@/engine/space";
import type { PointId, Segment } from "@/engine/types";
import { widthOf } from "@/engine/zodiac";
import { ELEMENT, POINT, cap } from "@/lib/names";
import type { SkyData } from "@/lib/skydata";

export type Layers = { figures: boolean; borders: boolean; signs: boolean; names: boolean };
type View = { az: number; alt: number; fov: number };
const RAD = Math.PI / 180, BELT = 8, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const TINT = { fire: "--sign-fire", earth: "--sign-earth", air: "--sign-air", water: "--sign-water", none: "--surface" };

/** The sky as seen by turning on the spot. Shapes keep their form (a stereographic projection), and what is below the horizon is shown through the ground. */
export function SkyView({ data, sky, segments, layers, selected, onSelect, label }: { data: SkyData; sky: SkyResult; segments: Segment[]; layers: Layers; selected?: PointId; onSelect: (id: PointId | undefined, more: boolean) => void; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), [view, setView] = useState<View>({ az: 180, alt: 25, fov: 110 }), [size, setSize] = useState({ w: 800, h: 480 }), [theme, setTheme] = useState(0);
  const touches = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0), hits = useRef<{ id: PointId; x: number; y: number }[]>([]);
  // Fixed directions, worked out once per set of data.
  const still = useMemo(() => ({
    stars: data.stars.map(([ra, dec, mag, name]) => ({ v: vec(ra, dec), mag, name })),
    figures: Object.values(data.figures).flat().map((l) => path(l)), borders: data.borders.map((l) => path(l)), names: data.constellations.map(([n, ra, dec, rank]) => ({ n, v: vec(ra, dec), rank })),
  }), [data]);
  const belt = useMemo(() => segments.map((s, i) => { const w = widthOf(segments, i), start = s.start + sky.zero, along = (lat: number) => Array.from({ length: Math.ceil(w / 2) + 1 }, (_, k, n = Math.ceil(w / 2)) => vec(start + w * k / n, lat)); return { sign: s.sign, edge: [vec(start, -BELT), vec(start, 0), vec(start, BELT)], area: [...along(BELT), ...along(-BELT).reverse()], mid: vec(start + w / 2, w < 9 ? 0 : -BELT + 2.5) }; }), [segments, sky.zero]);
  useEffect(() => { const el = canvas.current!, r = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) })), m = new MutationObserver(() => setTheme((t) => t + 1)); r.observe(el); m.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); return () => { r.disconnect(); m.disconnect(); }; }, []);
  // Choosing a planet, here or on the wheel, turns to face it, unless it is already well in view.
  useEffect(() => {
    const b = selected && sky.bodies.find((x) => x.id === selected), h = hits.current.find((x) => x.id === selected);
    if (b && !(h && h.x > size.w * 0.12 && h.x < size.w * 0.88 && h.y > size.h * 0.12 && h.y < size.h * 0.88)) setView((v) => ({ ...v, az: b.az, alt: clamp(b.alt, -85, 85) }));
  }, [selected]);

  useEffect(() => {
    const el = canvas.current!, c = el.getContext("2d")!, dpr = Math.min(3, devicePixelRatio || 1), { w, h } = size;
    if (!w || !h) return;
    el.width = w * dpr; el.height = h * dpr; c.scale(dpr, dpr);
    const css = getComputedStyle(document.documentElement), col = (n: string) => css.getPropertyValue(n).trim(), ink = col("--ink"), ground = col("--ground"), muted = col("--ink-muted"), sans = getComputedStyle(document.body).fontFamily;
    const sa = Math.sin(view.az * RAD), ca = Math.cos(view.az * RAD), se = Math.sin(view.alt * RAD), ce = Math.cos(view.alt * RAD), f: Vec = [sa * ce, ca * ce, se], r: Vec = [ca, -sa, 0], u: Vec = [-sa * se, -ca * se, ce];
    const scale = Math.max(w, h) / 2 / (2 * Math.tan(view.fov * RAD / 4)), dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    /** Screen position, or nothing for what is behind. */
    const at = (v: Vec): [number, number] | null => { const d = dot(f, v); if (d < -0.75) return null; const k = 2 / (1 + d); return [w / 2 + k * dot(r, v) * scale, h / 2 - k * dot(u, v) * scale]; };
    const inside = (p: [number, number] | null, pad = 20): p is [number, number] => !!p && p[0] > -pad && p[0] < w + pad && p[1] > -pad && p[1] < h + pad;
    const draw = (lines: Vec[][], m: SkyResult["stars"] | null) => { c.beginPath(); for (const l of lines) { let pen = false; for (const x of l) { const p = at(m ? turn(m, x) : x); if (!p || Math.abs(p[0]) > 6000 || Math.abs(p[1]) > 6000) { pen = false; continue; } if (pen) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); pen = true; } } };
    const text = (s: string, x: number, y: number, font: string, color: string) => { c.font = `${font} ${sans}`; c.lineJoin = "round"; c.lineWidth = 4; c.strokeStyle = ground; c.strokeText(s, x, y); c.fillStyle = color; c.fillText(s, x, y); };
    const glyph = (id: GlyphId, x: number, y: number, s: number, color: string, halo = true) => { c.save(); c.translate(x - s / 2, y - s / 2); c.scale(s / 24, s / 24); c.lineCap = c.lineJoin = "round"; const p = new Path2D(GLYPHS[id]); if (halo) { c.strokeStyle = ground; c.lineWidth = 7; c.stroke(p); } c.strokeStyle = color; c.lineWidth = 2; c.stroke(p); c.restore(); };
    c.fillStyle = ground; c.fillRect(0, 0, w, h); c.textAlign = "center"; c.textBaseline = "middle";

    if (layers.signs) {
      for (const s of belt) { const pts = s.area.map((v) => at(turn(sky.belt, v))); if (pts.some((p) => !p)) continue; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p![0], p![1]) : c.moveTo(p![0], p![1])); c.closePath(); c.globalAlpha = 0.75; c.fillStyle = col(TINT[ELEMENT[s.sign]]); c.fill(); c.globalAlpha = 1; }
      c.strokeStyle = ink; c.lineWidth = 1.5; draw(belt.map((s) => s.edge), sky.belt); c.stroke();
      c.lineWidth = 1; c.strokeStyle = muted; draw([Array.from({ length: 181 }, (_, i) => vec(i * 2, 0))], sky.belt); c.stroke();
    }
    if (layers.borders) { c.strokeStyle = muted; c.lineWidth = 1; c.setLineDash([2, 4]); draw(still.borders, sky.stars); c.stroke(); c.setLineDash([]); }
    if (layers.figures) { c.strokeStyle = col("--ease"); c.globalAlpha = 0.65; c.lineWidth = 1.25; draw(still.figures, sky.stars); c.stroke(); c.globalAlpha = 1; }
    const zoom = clamp(Math.sqrt(100 / view.fov), 0.7, 2.2), faint = view.fov > 90 ? 4.8 : view.fov > 50 ? 5.4 : 6.1;
    c.fillStyle = ink;
    for (const s of still.stars) { if (s.mag > faint) break; const p = at(turn(sky.stars, s.v)); if (!inside(p, 4)) continue; c.beginPath(); c.arc(p[0], p[1], Math.max(0.6, (3.6 - 0.62 * s.mag) * 0.8 + 0.35) * zoom, 0, 7); c.fill(); }

    // The ground, seen through: a great circle stays a circle in this projection.
    const n = Math.abs(se) < 1e-3 ? 1e-3 : se, R = 2 / Math.abs(n) * scale, y = h / 2 - 2 * ce / n * scale;
    c.save(); c.beginPath(); if (n > 0) c.rect(0, 0, w, h); c.arc(w / 2, y, R, 0, 2 * Math.PI, n > 0); c.globalAlpha = 0.72; c.fillStyle = col("--surface"); c.fill("evenodd"); c.restore();
    c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, y, R, 0, 2 * Math.PI); c.stroke();
    ["N", "NE", "E", "SE", "S", "SW", "W", "NW"].forEach((d, i) => { const p = at([Math.sin(i * 45 * RAD), Math.cos(i * 45 * RAD), 0]); if (inside(p)) text(d, p[0], p[1] + 14, d.length > 1 ? "600 13px" : "700 17px", ink); });

    const placed: { x: number; y: number }[] = [], free = (x: number, y: number, dx = 44, dy = 15) => !placed.some((q) => Math.abs(q.x - x) < dx && Math.abs(q.y - y) < dy) && !!placed.push({ x, y });
    const bodies = sky.bodies.map((b) => ({ b, p: at([Math.sin(b.az * RAD) * Math.cos(b.alt * RAD), Math.cos(b.az * RAD) * Math.cos(b.alt * RAD), Math.sin(b.alt * RAD)]) })).filter((x) => inside(x.p)).map((x) => ({ b: x.b, x: x.p![0], y: x.p![1] }));
    for (const q of bodies) placed.push(q);
    if (layers.signs) for (const s of belt) { const p = at(turn(sky.belt, s.mid)); if (inside(p) && free(p[0], p[1], 18, 18)) glyph(s.sign, p[0], p[1], 20, ink); }
    if (layers.names) {
      for (const k of still.names) { if (k.rank > (view.fov > 100 ? 1 : view.fov > 60 ? 2 : 3)) continue; const p = at(turn(sky.stars, k.v)); if (inside(p, 0) && free(p[0], p[1], 70, 16)) text(k.n, p[0], p[1], "600 13px", muted); }
      for (const s of still.stars) { if (s.mag > (view.fov > 90 ? 1.3 : view.fov > 50 ? 2.2 : 3.9)) break; if (!s.name) continue; const p = at(turn(sky.stars, s.v)); if (inside(p, 0) && free(p[0], p[1] + 13, 54, 14)) text(s.name, p[0], p[1] + 13, "400 13px", ink); }
    }
    hits.current = [];
    // Planets that would cover each other are moved apart, with a line back to the true spot.
    const marks = bodies.map((q) => ({ ...q, mx: q.x, my: q.y })); for (let k = 0; k < 60; k++) for (let i = 0; i < marks.length; i++) for (let j = i + 1; j < marks.length; j++) { const a = marks[i], b = marks[j], dx = b.mx - a.mx, dy = b.my - a.my, d = Math.hypot(dx, dy); if (d < 27) { const push = (27 - d) / 2, ux = d ? dx / d : 1, uy = d ? dy / d : 0; a.mx -= ux * push; a.my -= uy * push; b.mx += ux * push; b.my += uy * push; } }
    for (const m of marks) {
      if (Math.hypot(m.mx - m.x, m.my - m.y) > 4) { c.strokeStyle = ink; c.lineWidth = 1; c.beginPath(); c.moveTo(m.x, m.y); c.lineTo(m.mx, m.my); c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(m.x, m.y, 2.5, 0, 7); c.fill(); }
      const on = m.b.id === selected; c.beginPath(); c.arc(m.mx, m.my, 14, 0, 7); c.fillStyle = on ? col("--sun") : ground; c.fill(); c.lineWidth = on ? 2 : 1; c.strokeStyle = ink; c.stroke();
      glyph(m.b.id as GlyphId, m.mx, m.my, 18, on ? col("--on-sun") : ink, false); hits.current.push({ id: m.b.id, x: m.mx, y: m.my });
    }
  }, [view, size, sky, layers, still, belt, selected, theme]);

  const perPixel = () => view.fov / Math.max(size.w, size.h), look = (dx: number, dy: number) => setView((v) => ({ ...v, az: (v.az - dx * perPixel() / Math.max(0.2, Math.cos(v.alt * RAD)) + 720) % 360, alt: clamp(v.alt + dy * perPixel(), -89, 89) })), closer = (k: number) => setView((v) => ({ ...v, fov: clamp(v.fov * k, 15, 170) }));
  // A pinch on a trackpad arrives as a wheel event with Ctrl held. Plain scrolling still moves the page.
  useEffect(() => { const el = canvas.current!, f = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); closer(Math.exp(e.deltaY * 0.01)); }; el.addEventListener("wheel", f, { passive: false }); return () => el.removeEventListener("wheel", f); }, []);
  const facing = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(view.az / 45) % 8];
  return <div className="skybox">
    <canvas ref={canvas} className="skycanvas" role="img" tabIndex={0} aria-label={`${label}, facing ${facing}. Arrow keys look around, plus and minus zoom. The table below lists where each planet is.`}
      onKeyDown={(e) => { const s = 60, m = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (m) { e.preventDefault(); look(m[0], m[1]); } if (e.key === "+" || e.key === "=") closer(0.8); if (e.key === "-") closer(1.25); }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); if (!touches.current.size) moved.current = 0; touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
      onPointerMove={(e) => { const t = touches.current, was = t.get(e.pointerId); if (!was) return; const now = { x: e.clientX, y: e.clientY }; moved.current += Math.hypot(now.x - was.x, now.y - was.y);
        if (t.size === 2) { const o = [...t].find(([id]) => id !== e.pointerId)![1], a = Math.hypot(was.x - o.x, was.y - o.y), b = Math.hypot(now.x - o.x, now.y - o.y); if (a > 5 && b > 5) closer(a / b); } else look(now.x - was.x, now.y - was.y);
        t.set(e.pointerId, now); }}
      onPointerCancel={(e) => { touches.current.delete(e.pointerId); }}
      onPointerUp={(e) => { touches.current.delete(e.pointerId); if (moved.current > 6 || touches.current.size) return; const b = e.currentTarget.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, near = hits.current.map((k) => ({ ...k, d: Math.hypot(k.x - x, k.y - y) })).sort((a, z) => a.d - z.d)[0]; onSelect(near && near.d < 22 ? near.id : undefined, e.shiftKey || e.metaKey || e.ctrlKey); }} />
    <p className="skyfacing" aria-hidden="true">{view.alt > 80 ? "Looking overhead" : view.alt < -80 ? "Looking straight down" : `Looking ${facing}${view.alt < -3 ? ", below the horizon" : ""}`}</p>
    <div className="skytools noprint"><div className="steps" role="group" aria-label="Look">{([["North", 0, 25], ["East", 90, 25], ["South", 180, 25], ["West", 270, 25], ["Overhead", 180, 89]] as const).map(([n, az, alt]) => <button key={n} className="btn" onClick={() => setView((v) => ({ az, alt, fov: n === "Overhead" ? 170 : Math.min(v.fov, 110) }))}>{n}</button>)}</div>
      <div className="steps"><button className="btn" aria-label="Closer" onClick={() => closer(0.7)}>+</button><button className="btn" aria-label="Wider" onClick={() => closer(1 / 0.7)}>−</button></div></div>
    <p className="sr" aria-live="polite">{selected ? `${POINT[selected]} selected` : ""}{cap(facing)}</p>
  </div>;
}
/** Points along a line of right ascension and declination, close enough together to bend with the sky. */
function path(l: number[]): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i + 1 < l.length; i += 2) {
    if (i) { let d = l[i] - l[i - 2]; if (d > 180) d -= 360; if (d < -180) d += 360; const e = l[i + 1] - l[i - 1], n = Math.ceil(Math.max(Math.abs(d), Math.abs(e)) / 4); for (let k = 1; k < n; k++) out.push(vec(l[i - 2] + d * k / n, l[i - 1] + e * k / n)); }
    out.push(vec(l[i], l[i + 1]));
  }
  return out;
}
