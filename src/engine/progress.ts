// Secondary progressions and solar arcs. A day of sky after birth stands for a year of life.
import type { AngleId, BodyId, HouseSystem, Layer, Point, PointId } from "./types";
import { cuspsFor, houseCode } from "./chart";
import type { Sky } from "./swe";
import type { Mover } from "./transits";
import { mod, norm180 } from "./zodiac";

/** Days in a tropical year. */
export const YEAR = 365.24219;
const RAD = Math.PI / 180, ANGLES = ["asc", "ds", "mc", "ic"];
const isAngle = (id: PointId): id is AngleId => ANGLES.includes(id);

export class Progression {
  private eps: number; private sun: number; private mcTropical: number; private natal = new Map<PointId, number>();
  constructor(private sky: Sky, readonly birth: number) {
    const s = sky.swe;
    this.eps = s.calc_ut(birth, s.SE_ECL_NUT, 0).xx[0];
    this.sun = sky.motion("sun", birth).lon;
    this.mcTropical = s.houses(birth, sky.lat, sky.lon, "O").ascmc[1];
  }
  /** The moment of sky that stands for a date in life. */
  moment = (jd: number) => this.birth + (jd - this.birth) / YEAR;
  /** How far the progressed Sun has moved since birth. Every solar arc point moves by this much. */
  arc(jd: number) { return norm180(this.sky.motion("sun", this.moment(jd)).lon - this.sun); }
  /** The Midheaven moves with the Sun. The Ascendant and houses follow from it at the birth latitude. */
  private frame(jd: number, code: string) {
    const mc = mod(this.mcTropical + this.arc(jd)), armc = mod(Math.atan2(Math.sin(mc * RAD) * Math.cos(this.eps * RAD), Math.cos(mc * RAD)) / RAD);
    return { mc, r: this.sky.swe.houses_armc(armc, this.sky.lat, this.eps, code) };
  }
  angle(id: AngleId, jd: number) {
    const { mc, r } = this.frame(jd, "O"), z = this.sky.zero(this.moment(jd)), t = id === "mc" ? mc : id === "ic" ? mc + 180 : id === "asc" ? r.ascmc[0] : r.ascmc[0] + 180;
    return { lon: mod(t - z), decl: Math.asin(Math.sin(this.eps * RAD) * Math.sin(t * RAD)) / RAD };
  }
  birthLon(id: PointId) {
    let v = this.natal.get(id);
    if (v === undefined) {
      if (isAngle(id)) { const a = this.sky.angles(this.birth, "O"); v = a[id].lon; } else v = this.sky.body(id, this.birth).lon;
      this.natal.set(id, v);
    }
    return v;
  }
  points(ids: PointId[], layer: Exclude<Layer, "transit">, jd: number): Point[] {
    const m = this.moment(jd), arc = this.arc(jd);
    return ids.map((id) => {
      if (layer === "arc") return { id, lon: mod(this.birthLon(id) + arc), decl: NaN, retro: false };
      if (isAngle(id)) return { id, ...this.angle(id, jd), retro: false };
      const b = this.sky.body(id, m); return { id, lon: b.lon, decl: b.decl, retro: b.speed < 0 };
    });
  }
  cusps(jd: number, system: HouseSystem) {
    const z = this.sky.zero(this.moment(jd)), r = this.frame(jd, houseCode(system)).r;
    return cuspsFor(system, mod(r.ascmc[0] - z), r.cusps.slice(1, 13).map((c) => mod(c - z)), this.sky.zodiac.segments);
  }
  mover(layer: Exclude<Layer, "transit">, id: PointId): Mover {
    const slow = { layer, id, step: 20, walk: 40, limit: 14600 };
    if (layer === "arc") { const from = this.birthLon(id); return { ...slow, motion: (jd) => ({ lon: mod(from + this.arc(jd)), speed: 1 / YEAR }) }; }
    if (isAngle(id)) return { ...slow, motion: (jd) => { const a = this.angle(id, jd).lon, b = this.angle(id, jd + 5).lon; return { lon: a, speed: norm180(b - a) / 5 }; } };
    return { ...slow, motion: (jd) => { const m = this.sky.motion(id as BodyId, this.moment(jd)); return { lon: m.lon, speed: m.speed / YEAR }; } };
  }
}
