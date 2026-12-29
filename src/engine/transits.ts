import type { BodyId, Ingress, Station, TransitBar, TransitQuery, TransitResult } from "./types";
import { ANGLE } from "./aspects";
import { Sky, type Swe } from "./swe";
import { indexAt, mod, norm180 } from "./zodiac";
import { houseOf } from "./chart";

type Sample = { jd: number; lon: number };
const PRECISION = 1 / 86400; // one second

/** Narrows a sign change of f between a and b down to a second. */
function solve(f: (jd: number) => number, a: number, b: number, fa: number, fb: number) {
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
function track(sky: Sky, body: BodyId, from: number, to: number) {
  const step = body === "moon" ? 0.25 : 1, times: number[] = [], stations: Station[] = [];
  for (let t = from; t < to; t += step) times.push(t);
  times.push(to);
  const samples: Sample[] = []; let prev: { jd: number; speed: number } | undefined;
  for (const jd of times) {
    const m = sky.motion(body, jd);
    if (prev && Math.sign(prev.speed) !== Math.sign(m.speed)) {
      const s = solve((t) => sky.motion(body, t).speed, prev.jd, jd, prev.speed, m.speed), lon = sky.motion(body, s).lon;
      samples.push({ jd: s, lon });
      stations.push({ body, jd: s, lon, turns: m.speed < 0 ? "retrograde" : "direct" });
    }
    samples.push({ jd, lon: m.lon }); prev = { jd, speed: m.speed };
  }
  return { samples, stations };
}
/** Every time the body crosses a longitude. */
function crossings(sky: Sky, body: BodyId, samples: Sample[], target: number) {
  const f = (jd: number) => norm180(sky.motion(body, jd).lon - target), out: { jd: number; forward: boolean }[] = [];
  for (let i = 1; i < samples.length; i++) {
    const a = norm180(samples[i - 1].lon - target), b = norm180(samples[i].lon - target);
    if (Math.abs(a) > 90 || Math.abs(b) > 90 || (a < 0) === (b < 0)) continue;
    out.push({ jd: solve(f, samples[i - 1].jd, samples[i].jd, a, b), forward: b > a });
  }
  return out;
}

function bars(sky: Sky, q: TransitQuery, body: BodyId, samples: Sample[], stations: Station[]): TransitBar[] {
  const out: TransitBar[] = [];
  // Slow planets can hold an aspect for years. Follow it outside the range, but not forever.
  const LIMIT = 1500, walk = body === "moon" ? 0.25 : 2;
  const edge = (at: number, target: number, dir: 1 | -1) => {
    const f = (jd: number) => Math.abs(norm180(sky.motion(body, jd).lon - target)) - q.orb;
    for (let t = at, ft = f(at); Math.abs(t - at) < LIMIT;) {
      const n = t + dir * walk, fn = f(n);
      if (fn > 0) return { jd: dir > 0 ? solve(f, t, n, ft, fn) : solve(f, n, t, fn, ft), open: false };
      t = n; ft = fn;
    }
    return { jd: at + dir * LIMIT, open: true };
  };
  for (const { id: target, lon } of q.targets) for (const type of q.types) {
    const angle = ANGLE[type];
    for (const at of angle % 180 ? [mod(lon + angle), mod(lon - angle)] : [mod(lon + angle)]) {
      const off = (s: Sample) => norm180(s.lon - at);
      const lo = crossings(sky, body, samples, mod(at - q.orb)), hi = crossings(sky, body, samples, mod(at + q.orb));
      const inside = Math.abs(off(samples[0])) <= q.orb;
      if (!inside && !lo.length && !hi.length) continue;
      const flips = [...lo.map((c) => ({ jd: c.jd, enters: c.forward })), ...hi.map((c) => ({ jd: c.jd, enters: !c.forward }))].sort((a, b) => a.jd - b.jd);
      const hits = crossings(sky, body, samples, at).map((c) => c.jd);
      let start: { jd: number; open: boolean } | undefined = inside ? edge(q.from, at, -1) : undefined;
      const close = (end: { jd: number; open: boolean }) => {
        const s = start!, a = Math.max(s.jd, q.from), b = Math.min(end.jd, q.to);
        const exact = hits.filter((h) => h >= a && h <= b), st = stations.filter((x) => x.jd >= a && x.jd <= b);
        const best = exact.length ? { jd: exact[0], orb: 0 }
          : [a, b, ...st.map((x) => x.jd)].map((jd) => ({ jd, orb: Math.abs(norm180(sky.motion(body, jd).lon - at)) })).sort((x, y) => x.orb - y.orb)[0];
        out.push({ id: `${body}-${type}-${target}-${at.toFixed(3)}-${s.jd.toFixed(3)}`, body, target, type, enter: s.jd, leave: end.jd, openStart: s.open, openEnd: end.open, exact, stations: st.map((x) => x.jd), closest: best });
        start = undefined;
      };
      for (const x of flips) { if (x.enters) start ??= { jd: x.jd, open: false }; else if (start) close({ jd: x.jd, open: false }); }
      if (start) close(edge(q.to, at, 1));
    }
  }
  return out;
}

export function findTransits(swe: Swe, q: TransitQuery): TransitResult {
  if (!(q.to > q.from)) throw new Error("The end date must be after the start date.");
  if (q.to - q.from > 3700) throw new Error("Choose a range of ten years or less.");
  const sky = new Sky(swe, q.zodiac, q.lat, q.lon, q.observer, "true"), segs = q.zodiac.segments;
  const result: TransitResult = { bars: [], ingresses: [], stations: [] };
  for (const body of q.bodies) {
    const { samples, stations } = track(sky, body, q.from, q.to);
    if (body !== "node" && body !== "southnode") result.stations.push(...stations);
    result.bars.push(...bars(sky, q, body, samples, stations));
    const enter = (starts: number[], kind: Ingress["kind"], name: (lon: number) => string) => {
      for (const s of starts) for (const c of crossings(sky, body, samples, s))
        result.ingresses.push({ body, kind, jd: c.jd, retro: !c.forward, to: name(mod(s + (c.forward ? 1e-6 : -1e-6))) });
    };
    enter(segs.map((s) => s.start), "sign", (l) => segs[indexAt(l, segs)].sign);
    enter(q.cusps, "house", (l) => String(houseOf(l, q.cusps)));
  }
  result.bars.sort((a, b) => a.enter - b.enter);
  result.ingresses.sort((a, b) => a.jd - b.jd);
  result.stations.sort((a, b) => a.jd - b.jd);
  return result;
}
