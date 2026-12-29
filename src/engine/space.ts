// Where things stand in the sky over a place, when they rise and set, and where on Earth each one is on an angle.
import type { BodyId, ChartInput, PointId } from "./types";
import { STARS, STAR_IDS, type StarId } from "./stars";
import { Sky, type Swe } from "./swe";
import { mod, norm180 } from "./zodiac";

const RAD = Math.PI / 180, sin = (x: number) => Math.sin(x * RAD), cos = (x: number) => Math.cos(x * RAD), tan = (x: number) => Math.tan(x * RAD);
export type Matrix = [number, number, number, number, number, number, number, number, number];
export type Vec = [number, number, number];
export const turn = (m: Matrix, [x, y, z]: Vec): Vec => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
const times = (a: Matrix, b: Matrix) => Array.from({ length: 9 }, (_, i) => { const r = Math.floor(i / 3) * 3, c = i % 3; return a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6]; }) as Matrix;
export const vec = (lon: number, lat: number): Vec => [cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)];

/** Turns J2000 right ascension and declination into those of the date. Precession after Lieske, 1976. */
export function precession(jd: number): Matrix {
  const t = (jd - 2451545) / 36525, z1 = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t ** 3) / 3600, z2 = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t ** 3) / 3600, th = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t ** 3) / 3600;
  const a = cos(z1), b = sin(z1), c = cos(z2), d = sin(z2), e = cos(th), f = sin(th);
  return [a * e * c - b * d, -b * e * c - a * d, -f * c, a * e * d + b * c, -b * e * d + a * c, -f * d, a * f, -b * f, e];
}
/** Turns equatorial directions of the date into east, north and up at a place. `lst` is the local sidereal time in degrees. */
export const horizon = (lst: number, lat: number): Matrix => { const s = sin(lst), c = cos(lst), p = sin(lat), q = cos(lat); return [-s, c, 0, -p * c, -p * s, q, q * c, q * s, p]; };
export const toHorizon = (v: Vec) => ({ az: mod(Math.atan2(v[0], v[1]) / RAD), alt: Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD });
/** Turns ecliptic directions of the date into equatorial ones. */
export const tilt = (eps: number): Matrix => [1, 0, 0, 0, cos(eps), -sin(eps), 0, sin(eps), cos(eps)];

export type AngleName = "rise" | "culminate" | "set" | "anticulminate";
export const ANGLES: AngleName[] = ["rise", "culminate", "set", "anticulminate"];
export type SkyBody = { id: PointId; ra: number; dec: number; az: number; alt: number; mag?: number; times: Partial<Record<AngleName, number>> };
export type SkyResult = { stars: Matrix; belt: Matrix; zero: number; bodies: SkyBody[] };

/** True positions, without the lift that air gives near the horizon. Rising and setting times do allow for it. `day` is the start of the day for those times. */
export function skyAt(swe: Swe, jd: number, input: ChartInput, bodies: BodyId[], day: number): SkyResult {
  const sky = new Sky(swe, input.zodiac, input.lat, input.lon, "topocentric", input.nodes), eps = swe.calc_ut(jd, swe.SE_ECL_NUT, 0).xx[0], lst = mod(swe.sidtime(jd) * 15 + input.lon), here = horizon(lst, input.lat);
  const event: [AngleName, number][] = [["rise", swe.SE_CALC_RISE], ["culminate", swe.SE_CALC_MTRANSIT], ["set", swe.SE_CALC_SET], ["anticulminate", swe.SE_CALC_ITRANSIT]];
  return {
    stars: times(here, precession(jd)), belt: times(here, tilt(eps)), zero: sky.zero(jd),
    bodies: bodies.map((id) => {
      const [ra, dec] = sky.equator(id, jd), n = sky.number(id), when: SkyBody["times"] = {};
      if (n !== undefined) for (const [name, code] of event) { const r = swe.rise_trans(day, n, "", swe.SEFLG_SWIEPH, code, [input.lon, input.lat, 0], 0, 0); if (r.retflag >= 0 && r.tret < day + 1.001) when[name] = r.tret; }
      const mag = n !== undefined && n < 10 ? swe.pheno_ut(jd, n, swe.SEFLG_SWIEPH).attr[4] : undefined;
      return { id, ra, dec, ...toHorizon(turn(here, vec(ra, dec))), ...(mag !== undefined ? { mag } : {}), times: when };
    }),
  };
}

export type Spot = { id: PointId | StarId; ra: number; dec: number };
/** Seen from the Earth's centre, as map lines and parans usually are. */
export function spots(swe: Swe, jd: number, input: Pick<ChartInput, "zodiac" | "nodes">, bodies: BodyId[], stars: boolean): { spots: Spot[]; gst: number } {
  const sky = new Sky(swe, input.zodiac, 0, 0, "geocentric", input.nodes);
  return { gst: mod(swe.sidtime(jd) * 15), spots: [...bodies.map((id): Spot => { const [ra, dec] = sky.equator(id, jd); return { id, ra, dec }; }), ...(stars ? STAR_IDS.map((id): Spot => { const [ra, dec] = sky.star(STARS[id], jd, true); return { id, ra, dec }; }) : [])] };
}
/** Local sidereal time when something at this position stands on an angle, or none if it never does at this latitude. */
export function lstOn(angle: AngleName, s: { ra: number; dec: number }, lat: number): number | undefined {
  if (angle === "culminate") return s.ra;
  if (angle === "anticulminate") return mod(s.ra + 180);
  const c = -tan(lat) * tan(s.dec);
  if (!(Math.abs(c) <= 1)) return undefined;
  const h = Math.acos(c) / RAD;
  return mod(s.ra + (angle === "rise" ? -h : h));
}
export type MapLine = { id: Spot["id"]; angle: AngleName; points: [number, number][] };
/** Longitude and latitude of the places where something was on an angle at the moment of the chart. */
export function mapLines(list: Spot[], gst: number, step = 1): MapLine[] {
  return list.flatMap((s) => ANGLES.map((angle): MapLine => {
    const edge = 90 - Math.abs(s.dec), lats = angle === "culminate" || angle === "anticulminate" ? [-89.9, 89.9] : [];
    if (!lats.length) { for (let y = -edge; y < edge; y += step) lats.push(y); lats.push(edge); }
    return { id: s.id, angle, points: lats.flatMap((lat) => { const t = lstOn(angle, s, Math.max(-89.99, Math.min(89.99, lat * 0.9999999))); return t === undefined ? [] : [[norm180(t - gst), lat] as [number, number]]; }) };
  }));
}
/** Kilometres from a place to the nearest point of a line. */
export function distanceTo(line: MapLine, lat: number, lon: number) {
  let best = Infinity; const flat = (p: [number, number]) => [norm180(p[0] - lon) * cos((p[1] + lat) / 2) * 111.195, (p[1] - lat) * 111.195];
  if (line.points.length === 2) return Math.asin(Math.min(1, Math.abs(sin(line.points[0][0] - lon)) * cos(lat))) * 6371 + (cos(line.points[0][0] - lon) < 0 ? 1e5 : 0);
  for (let i = 1; i < line.points.length; i++) {
    const [ax, ay] = flat(line.points[i - 1]), [bx, by] = flat(line.points[i]), dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}
export type Paran = { a: Spot["id"]; b: Spot["id"]; on: AngleName; at: AngleName; orb: number };
/** Pairs that stand on two angles at the same time at this latitude, some time that day. The orb is in degrees of the sky's turning, four minutes each. */
export function parans(list: Spot[], lat: number, limit: number, isStar: (id: string) => boolean): Paran[] {
  const out: Paran[] = [];
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    if (isStar(a.id) && isStar(b.id)) return;
    for (const on of ANGLES) for (const at of ANGLES) { const x = lstOn(on, a, lat), y = lstOn(at, b, lat); if (x === undefined || y === undefined) continue; const orb = Math.abs(norm180(x - y)); if (orb <= limit) out.push({ a: a.id, b: b.id, on, at, orb }); }
  }));
  return out.sort((x, y) => x.orb - y.orb);
}
