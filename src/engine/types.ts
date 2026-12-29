import type { StarId } from "./stars";

export type SignId = "aries" | "taurus" | "gemini" | "cancer" | "leo" | "virgo" | "libra" | "scorpio" | "ophiuchus" | "sagittarius" | "capricorn" | "aquarius" | "pisces";
export type Segment = { sign: SignId; start: number };
/** What pins 0 degrees: the equinox, a named ayanamsha, or a star held at a fixed position. */
export type Fiducial =
  | { kind: "tropical" }
  | { kind: "ayanamsha"; mode: number }
  | { kind: "star"; star: string; at: number };
export type Zodiac = { id: string; name: string; version: number; fiducial: Fiducial; segments: Segment[]; note?: string };

export type HouseSystem = "equal" | "whole" | "placidus" | "koch" | "porphyry" | "regiomontanus" | "campanus" | "alcabitius" | "topocentric" | "morinus" | "equal-mc";
export type Observer = "topocentric" | "geocentric";
export type NodeType = "true" | "mean";
export type BodyId = "sun" | "moon" | "mercury" | "venus" | "mars" | "jupiter" | "saturn" | "uranus" | "neptune" | "pluto" | "chiron" | "node" | "southnode" | "ceres" | "pallas" | "juno" | "vesta" | "pholus" | "lilith";
export type AngleId = "asc" | "ds" | "mc" | "ic";
export type PointId = BodyId | AngleId;
/** Anything a transit can touch. */
export type TargetId = PointId | StarId;

export type ChartInput = {
  /** Clock date and time as entered, plus the offset actually used, in seconds east of UTC. */
  date: string; time: string; offset: number;
  lat: number; lon: number;
  zodiac: Zodiac; houses: HouseSystem; observer: Observer; nodes: NodeType;
  /** The birth time is not known. `time` is then midday, or the working moment of a return, and the chart has no angles or houses. */
  unknownTime?: true;
};
export type Point = { id: PointId; lon: number; decl: number; retro: boolean };
export type Chart = { jd: number; points: Point[]; cusps: number[]; zero: number; housesFellBack: boolean; aspects: Aspect[]; parallels: Parallel[]; stars?: Star[]; /** With no birth time: where each point stands as the day starts and ends. */ day?: { id: PointId; from: number; to: number }[] };
export type Star = { id: StarId; lon: number; lat: number; decl: number };

export type AspectId = "conjunction" | "semisextile" | "semisquare" | "sextile" | "square" | "trine" | "sesquisquare" | "quincunx" | "opposition";
export type AspectRule = { id: AspectId; angle: number; orb: number; on: boolean };
export type AspectSet = { rules: AspectRule[]; nodeOrb: number; declinationOrb: number; /** Extra bodies to include, and whether to show the fixed stars. */ bodies?: BodyId[]; stars?: boolean };
export type Aspect = { a: PointId; b: PointId; type: AspectId; orb: number; /** Missing when the birth time is unknown and it changes during the day. */ applying?: boolean };
export type Parallel = { a: PointId; b: PointId; type: "parallel" | "contraparallel"; orb: number };

/** What moves: the sky itself, the sky a day per year after birth, or the birth chart carried along by the progressed Sun. */
export type Layer = "transit" | "progressed" | "arc";
export type TransitBar = {
  id: string; layer: Layer; body: PointId; target: TargetId; type: AspectId;
  enter: number; leave: number; openStart: boolean; openEnd: boolean;
  exact: number[]; stations: number[]; closest: { jd: number; orb: number };
};
export type Ingress = { layer: Layer; body: PointId; kind: "sign" | "house"; to: string; jd: number; retro: boolean };
export type Station = { layer: Layer; body: PointId; jd: number; lon: number; turns: "retrograde" | "direct" };
export type TransitQuery = {
  from: number; to: number; bodies: BodyId[]; types: AspectId[]; orb: number;
  targets: { id: TargetId; lon: number; /** Limits the aspects looked for. Stars take conjunctions only. */ only?: AspectId[] }[]; cusps: number[];
  zodiac: Zodiac; lat: number; lon: number; observer: Observer;
  /** Birth moment and the points to progress. Leave out for transits alone. */
  birth?: number; progressed?: PointId[]; arc?: PointId[]; nodes?: NodeType;
  /** What replaces `types` and `orb` for one moving planet, or for a whole layer when `body` is left out. */
  own?: OwnOrbs[];
};
/** Aspects not listed are off. */
export type OwnOrbs = { layer: Layer; body?: PointId; orbs: { id: AspectId; orb: number }[] };
export type TransitResult = { bars: TransitBar[]; ingresses: Ingress[]; stations: Station[] };

export type Phase = { jd: number; phase: "new" | "first quarter" | "full" | "last quarter"; lon: number };
export type Eclipse = { jd: number; of: "sun" | "moon"; type: "total" | "annular" | "hybrid" | "partial" | "penumbral"; lon: number };
/** From the Moon's last major aspect in a sign until it leaves that sign. `last` is missing when it made none there. */
export type Void = { from: number; to: number; leaves: SignId; enters: SignId; last?: { body: BodyId; type: AspectId } };
export type MoonResult = { phases: Phase[]; eclipses: Eclipse[]; voids: Void[] };
export type Return = { jd: number; retro: boolean };
export type CrossAspect = { a: PointId; b: PointId; type: AspectId; orb: number };
