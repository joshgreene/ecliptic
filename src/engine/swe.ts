import type { Swe3 } from "swe3wasm";
import type { BodyId, NodeType, Observer, Zodiac } from "./types";
import { mod } from "./zodiac";

export type Swe = Swe3;
export const BODY: Record<Exclude<BodyId, "node" | "southnode">, number> = { sun: 0, moon: 1, mercury: 2, venus: 3, mars: 4, jupiter: 5, saturn: 6, uranus: 7, neptune: 8, pluto: 9, chiron: 15, pholus: 16, ceres: 17, pallas: 18, juno: 19, vesta: 20, lilith: 12 };

/** One observer and zodiac, with the longitude of zero remembered per moment. Create one per calculation. */
export class Sky {
  private zeros = new Map<number, number>();
  private flags: number;
  constructor(readonly swe: Swe, readonly zodiac: Zodiac, readonly lat: number, readonly lon: number, readonly observer: Observer, readonly nodes: NodeType) {
    swe.set_topo(lon, lat, 0);
    if (zodiac.fiducial.kind === "ayanamsha") swe.set_sid_mode(zodiac.fiducial.mode, 0, 0);
    this.flags = swe.SEFLG_SWIEPH | swe.SEFLG_SPEED | (observer === "topocentric" ? swe.SEFLG_TOPOCTR : 0);
  }
  private check<T extends { retflag: number; serr: string }>(r: T): T {
    if (r.retflag < 0) throw new Error(r.serr);
    return r;
  }
  /** Tropical longitude of the zodiac's zero point. */
  zero(jd: number): number {
    const f = this.zodiac.fiducial, s = this.swe;
    if (f.kind === "tropical") return 0;
    const seen = this.zeros.get(jd);
    if (seen !== undefined) return seen;
    const z = f.kind === "ayanamsha"
      ? this.check(s.get_ayanamsa_ex_ut(jd, s.SEFLG_SWIEPH)).daya
      // The star's own position, without the yearly wobble of aberration.
      : this.check(s.fixstar2_ut(f.star, jd, s.SEFLG_SWIEPH | s.SEFLG_NOABERR | s.SEFLG_NOGDEFL)).xx[0] - f.at;
    if (this.zeros.size > 5000) this.zeros.clear();
    this.zeros.set(jd, z);
    return z;
  }
  private raw(id: BodyId, jd: number, flags: number): number[] {
    const s = this.swe;
    if (id !== "node" && id !== "southnode") return this.check(s.calc_ut(jd, BODY[id], flags)).xx;
    // Seen from a place on Earth the two true nodes are not exactly opposite, so each is read separately.
    const r = this.check(s.nod_aps_ut(jd, s.SE_MOON, flags, this.nodes === "true" ? s.SE_NODBIT_OSCU : s.SE_NODBIT_MEAN));
    return id === "node" ? r.xnasc : r.xndsc;
  }
  body(id: BodyId, jd: number) {
    const e = this.raw(id, jd, this.flags), q = this.raw(id, jd, this.flags | this.swe.SEFLG_EQUATORIAL);
    return { lon: mod(e[0] - this.zero(jd)), speed: e[3], decl: q[1] };
  }
  /** Right ascension and declination of the date. */
  equator(id: BodyId, jd: number) { return this.raw(id, jd, this.flags | this.swe.SEFLG_EQUATORIAL); }
  number(id: BodyId) { return id === "node" || id === "southnode" ? undefined : BODY[id]; }
  star(name: string, jd: number, equatorial = false) { return this.check(this.swe.fixstar2_ut(name, jd, this.swe.SEFLG_SWIEPH | (equatorial ? this.swe.SEFLG_EQUATORIAL : 0))).xx; }
  /** Longitude and speed only, for searches. Nodes are taken from the Earth's centre, which removes a daily wobble. */
  motion(id: BodyId, jd: number) {
    const node = id === "node" || id === "southnode";
    const e = this.raw(id, jd, node ? this.flags & ~this.swe.SEFLG_TOPOCTR : this.flags);
    return { lon: mod(e[0] - this.zero(jd)), speed: e[3] };
  }
  angles(jd: number, system: string) {
    const s = this.swe, r = s.houses(jd, this.lat, this.lon, system), z = this.zero(jd);
    const eps = this.check(s.calc_ut(jd, s.SE_ECL_NUT, 0)).xx[0] * Math.PI / 180;
    const at = (trop: number) => ({ lon: mod(trop - z), decl: Math.asin(Math.sin(eps) * Math.sin(trop * Math.PI / 180)) * 180 / Math.PI });
    return { asc: at(r.ascmc[0]), ds: at(r.ascmc[0] + 180), mc: at(r.ascmc[1]), ic: at(r.ascmc[1] + 180), cusps: r.cusps.slice(1, 13).map((c) => mod(c - z)), ok: r.retflag >= 0 };
  }
}
