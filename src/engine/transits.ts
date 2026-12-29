import type { BodyId, Ingress, Layer, PointId, Station, TransitBar, TransitQuery, TransitResult } from "./types";
import { ANGLE } from "./aspects";
import { Sky, type Swe } from "./swe";
import { indexAt, mod, norm180 } from "./zodiac";
import { houseOf } from "./chart";
import { Progression } from "./progress";

type Sample = { jd: number; lon: number };
/** Anything with a longitude that changes over time. `step` is short enough that it turns round at most once in between. */
export type Mover = { layer: Layer; id: PointId; motion: (jd: number) => { lon: number; speed: number }; step: number; walk: number; limit: number };
export const bodyMover = (sky: Sky, id: BodyId): Mover => ({ layer: "transit", id, motion: (jd) => sky.motion(id, jd), step: id === "moon" ? 0.25 : 1, walk: id === "moon" ? 0.25 : 2, limit: 1500 });
const PRECISION = 1 / 86400; // one second

/** Narrows a sign change of f between a and b down to a second. */
export function solve(f: (jd: number) => number, a: number, b: number, fa: number, fb: number) {
  let side = 0;
  for (let i = 0; i < 60 && b - a > PRECISION; i++) {
    let m = (a * fb - b * fa) / (fb - fa);
    if (!(m > a && m < b) || i % 4 === 3) m = (a + b) / 2;
    const fm = f(m);
    if (fm === 0) return m;
    if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; if (side === 1) fb /= 2; side = 1; } else { b = m; fb = fm; if (side === -1) fa /= 2; side = -1; }
  }
  return Math.abs(fa) < Math.abs(fb) ? a : b;
}

/**
 * Between two neighbouring samples a body moves one way only, because its stations are samples too.
 * That is what guarantees that no crossing is missed.
 */
export function track(m: Mover, from: number, to: number) {
  const step = m.step, times: number[] = [], stations: Station[] = [];
  for (let t = from; t < to; t += step) times.push(t);
  times.push(to);
  const samples: Sample[] = []; let prev: { jd: number; speed: number } | undefined;
  for (const jd of times) {
    const now = m.motion(jd);
    if (prev && Math.sign(prev.speed) !== Math.sign(now.speed)) {
      const s = solve((t) => m.motion(t).speed, prev.jd, jd, prev.speed, now.speed), lon = m.motion(s).lon;
      samples.push({ jd: s, lon });
      stations.push({ layer: m.layer, body: m.id, jd: s, lon, turns: now.speed < 0 ? "retrograde" : "direct" });
    }
    samples.push({ jd, lon: now.lon }); prev = { jd, speed: now.speed };
  }
  return { samples, stations };
}
/** Every time the body crosses a longitude. */
export function crossings(m: Mover, samples: Sample[], target: number) {
  const f = (jd: number) => norm180(m.motion(jd).lon - target), out: { jd: number; forward: boolean }[] = [];
  for (let i = 1; i < samples.length; i++) {
    const a = norm180(samples[i - 1].lon - target), b = norm180(samples[i].lon - target);
    if (Math.abs(a) > 90 || Math.abs(b) > 90 || (a < 0) === (b < 0)) continue;
    out.push({ jd: solve(f, samples[i - 1].jd, samples[i].jd, a, b), forward: b > a });
  }
  return out;
}

function bars(m: Mover, q: TransitQuery, samples: Sample[], stations: Station[]): TransitBar[] {
  const out: TransitBar[] = [];
  // Slow planets can hold an aspect for years. Follow it outside the range, but not forever.
  const LIMIT = m.limit, walk = m.walk;
  const edge = (at: number, target: number, orb: number, dir: 1 | -1) => {
    const f = (jd: number) => Math.abs(norm180(m.motion(jd).lon - target)) - orb;
    for (let t = at, ft = f(at); Math.abs(t - at) < LIMIT;) {
      const n = t + dir * walk, fn = f(n);
      if (fn > 0) return { jd: dir > 0 ? solve(f, t, n, ft, fn) : solve(f, n, t, fn, ft), open: false };
      t = n; ft = fn;
    }
    return { jd: at + dir * LIMIT, open: true };
  };
  const own = q.own?.find((o) => o.layer === m.layer && o.body === m.id) ?? q.own?.find((o) => o.layer === m.layer && !o.body), wanted = own?.orbs ?? q.types.map((id) => ({ id, orb: q.orb }));
  for (const { id: target, lon, only } of q.targets) for (const { id: type, orb } of wanted) {
    if (only && !only.includes(type)) continue;
    const angle = ANGLE[type];
    for (const at of angle % 180 ? [mod(lon + angle), mod(lon - angle)] : [mod(lon + angle)]) {
      const off = (s: Sample) => norm180(s.lon - at);
      const lo = crossings(m, samples, mod(at - orb)), hi = crossings(m, samples, mod(at + orb));
      const inside = Math.abs(off(samples[0])) <= orb;
      if (!inside && !lo.length && !hi.length) continue;
      const flips = [...lo.map((c) => ({ jd: c.jd, enters: c.forward })), ...hi.map((c) => ({ jd: c.jd, enters: !c.forward }))].sort((a, b) => a.jd - b.jd);
      const hits = crossings(m, samples, at).map((c) => c.jd);
      let start: { jd: number; open: boolean } | undefined = inside ? edge(q.from, at, orb, -1) : undefined;
      const close = (end: { jd: number; open: boolean }) => {
        const s = start!, a = Math.max(s.jd, q.from), b = Math.min(end.jd, q.to);
        const exact = hits.filter((h) => h >= a && h <= b), st = stations.filter((x) => x.jd >= a && x.jd <= b);
        const best = exact.length ? { jd: exact[0], orb: 0 }
          : [a, b, ...st.map((x) => x.jd)].map((jd) => ({ jd, orb: Math.abs(norm180(m.motion(jd).lon - at)) })).sort((x, y) => x.orb - y.orb)[0];
        out.push({ id: `${m.layer}-${m.id}-${type}-${target}-${at.toFixed(3)}-${s.jd.toFixed(3)}`, layer: m.layer, body: m.id, target, type, enter: s.jd, leave: end.jd, openStart: s.open, openEnd: end.open, exact, stations: st.map((x) => x.jd), closest: best });
        start = undefined;
      };
      for (const x of flips) { if (x.enters) start ??= { jd: x.jd, open: false }; else if (start) close({ jd: x.jd, open: false }); }
      if (start) close(edge(q.to, at, orb, 1));
    }
  }
  return out;
}

export function findTransits(swe: Swe, q: TransitQuery): TransitResult {
  if (!(q.to > q.from)) throw new Error("The end date must be after the start date.");
  if (q.to - q.from > 3700) throw new Error("Choose a range of ten years or less.");
  const sky = new Sky(swe, q.zodiac, q.lat, q.lon, q.observer, q.nodes ?? "true"), segs = q.zodiac.segments;
  const result: TransitResult = { bars: [], ingresses: [], stations: [] };
  const movers = q.bodies.map((b) => bodyMover(sky, b));
  if (q.birth !== undefined) {
    const life = new Progression(sky, q.birth);
    movers.push(...(q.progressed ?? []).map((p) => life.mover("progressed", p)), ...(q.arc ?? []).map((p) => life.mover("arc", p)));
  }
  for (const m of movers) {
    const { samples, stations } = track(m, q.from, q.to);
    if (m.id !== "node" && m.id !== "southnode") result.stations.push(...stations);
    result.bars.push(...bars(m, q, samples, stations));
    const enter = (starts: number[], kind: Ingress["kind"], name: (lon: number) => string) => {
      for (const s of starts) for (const c of crossings(m, samples, s))
        result.ingresses.push({ layer: m.layer, body: m.id, kind, jd: c.jd, retro: !c.forward, to: name(mod(s + (c.forward ? 1e-6 : -1e-6))) });
    };
    enter(segs.map((s) => s.start), "sign", (l) => segs[indexAt(l, segs)].sign);
    enter(q.cusps, "house", (l) => String(houseOf(l, q.cusps)));
  }
  result.bars.sort((a, b) => a.enter - b.enter);
  result.ingresses.sort((a, b) => a.jd - b.jd);
  result.stations.sort((a, b) => a.jd - b.jd);
  return result;
}
