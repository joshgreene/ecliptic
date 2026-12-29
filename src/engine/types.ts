export type SignId = "aries" | "taurus" | "gemini" | "cancer" | "leo" | "virgo" | "libra" | "scorpio" | "ophiuchus" | "sagittarius" | "capricorn" | "aquarius" | "pisces";
export type Segment = { sign: SignId; start: number };
/** What pins 0 degrees: the equinox, a named ayanamsha, or a star held at a fixed position. */
export type Fiducial =
  | { kind: "tropical" }
  | { kind: "ayanamsha"; mode: number }
  | { kind: "star"; star: string; at: number };
export type Zodiac = { id: string; name: string; version: number; fiducial: Fiducial; segments: Segment[]; note?: string };

export type HouseSystem = "equal" | "whole" | "placidus";
export type Observer = "topocentric" | "geocentric";
export type NodeType = "true" | "mean";
export type BodyId = "sun" | "moon" | "mercury" | "venus" | "mars" | "jupiter" | "saturn" | "uranus" | "neptune" | "pluto" | "chiron" | "node" | "southnode";
export type AngleId = "asc" | "ds" | "mc" | "ic";
export type PointId = BodyId | AngleId;

export type ChartInput = {
  /** Clock date and time as entered, plus the offset actually used, in seconds east of UTC. */
  date: string; time: string; offset: number;
  lat: number; lon: number;
  zodiac: Zodiac; houses: HouseSystem; observer: Observer; nodes: NodeType;
};
export type Point = { id: PointId; lon: number; decl: number; retro: boolean };
export type Chart = { jd: number; points: Point[]; cusps: number[]; zero: number; housesFellBack: boolean; aspects: Aspect[]; parallels: Parallel[] };

export type AspectId = "conjunction" | "semisextile" | "semisquare" | "sextile" | "square" | "trine" | "sesquisquare" | "quincunx" | "opposition";
export type AspectRule = { id: AspectId; angle: number; orb: number; on: boolean };
export type AspectSet = { rules: AspectRule[]; nodeOrb: number; declinationOrb: number };
export type Aspect = { a: PointId; b: PointId; type: AspectId; orb: number; applying: boolean };
export type Parallel = { a: PointId; b: PointId; type: "parallel" | "contraparallel"; orb: number };

export type TransitBar = {
  id: string; body: BodyId; target: PointId; type: AspectId;
  enter: number; leave: number; openStart: boolean; openEnd: boolean;
  exact: number[]; stations: number[]; closest: { jd: number; orb: number };
};
export type Ingress = { body: BodyId; kind: "sign" | "house"; to: string; jd: number; retro: boolean };
export type Station = { body: BodyId; jd: number; lon: number; turns: "retrograde" | "direct" };
export type TransitQuery = {
  from: number; to: number; bodies: BodyId[]; types: AspectId[]; orb: number;
  targets: { id: PointId; lon: number }[]; cusps: number[];
  zodiac: Zodiac; lat: number; lon: number; observer: Observer;
};
export type TransitResult = { bars: TransitBar[]; ingresses: Ingress[]; stations: Station[] };
