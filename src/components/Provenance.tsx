import type { SavedChart } from "@/lib/model";
import type { Zodiac } from "@/engine/types";
import { HOUSES, degMin } from "@/lib/names";
import { formatOffset } from "@/lib/time";
const STAR: Record<string, string> = { Sheratan: "Beta Arietis" };
export function zeroText(z: Zodiac) {
  const f = z.fiducial;
  if (f.kind === "tropical") return "from the equinox";
  if (f.kind === "star") return `${STAR[f.star] ?? f.star} at ${degMin(f.at)} Aries`;
  return f.mode === 18 ? "J2000 frame" : "";
}
export const when = (c: SavedChart) => {
  const [y, m, d] = c.input.date.split("-").map(Number), t = new Date(Date.UTC(2000, m - 1, d)); t.setUTCFullYear(y);
  return `${new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(t)}, ${c.input.unknownTime ? "birth time unknown" : c.input.time}`;
};
/** Everything needed to work the chart out again, printed on every chart. */
export function provenanceText(chart: SavedChart) {
  const i = chart.input, z = i.zodiac, zero = zeroText(z), houses = i.houses === "equal" ? "Equal houses from the Ascendant" : i.houses === "equal-mc" ? "Equal houses from the Midheaven" : `${HOUSES[i.houses]} houses`;
  return `${z.name}, version ${z.version}${zero && ` (${zero})`}. ${i.unknownTime ? "Birth time unknown, so positions are for midday and there are no houses or angles" : houses}. ${i.observer === "topocentric" ? "Topocentric" : "Geocentric"}. ${i.nodes === "true" ? "True" : "Mean"} nodes. UTC ${formatOffset(i.offset)}, ${chart.offsetSource === "records" ? "from time zone records" : "entered by hand"}. ${chart.adjustedFrom ? `Birth time adjusted by the astrologer, first entered as ${chart.adjustedFrom.time || "unknown"}. ` : ""}${Math.abs(i.lat).toFixed(4)}° ${i.lat < 0 ? "S" : "N"}, ${Math.abs(i.lon).toFixed(4)}° ${i.lon < 0 ? "W" : "E"}.`;
}
export const Provenance = ({ chart }: { chart: SavedChart }) => <p className="caption provenance">{provenanceText(chart)}</p>;
