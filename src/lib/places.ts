export type Place = { name: string; label: string; lat: number; lon: number };
type Row = [string, string, string, number, number];
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
let rows: Promise<{ key: string; row: Row }[]> | undefined;
const load = () => rows ??= fetch(`${process.env.NEXT_PUBLIC_ASSETS ?? ""}/places.json`).then((r) => { if (!r.ok) throw new Error("places"); return r.json(); }).then((l: Row[]) => l.map((row) => ({ key: plain(row[0]), row }))).catch((e) => { rows = undefined; throw e; });
/** "Springfield, US" and "Springfield, IL" both narrow the search. */
export async function searchPlaces(text: string): Promise<Place[]> {
  const [city, ...rest] = plain(text).split(",").map((s) => s.trim());
  if (city.length < 2) return [];
  const names = new Intl.DisplayNames(["en"], { type: "region" }), out: Place[] = [];
  for (const { key, row: [name, admin, country, lat, lon] } of await load()) {
    if (!key.startsWith(city)) continue;
    const where = names.of(country) ?? country;
    if (!rest.every((r) => !r || plain(where).startsWith(r) || plain(country) === r || plain(admin) === r)) continue;
    out.push({ name, lat, lon, label: [name, admin && country !== "GB" ? admin : "", where].filter(Boolean).join(", ") });
    if (out.length === 8) break;
  }
  return out;
}
/** The closest town in the list, with its distance. */
export async function nearestPlace(lat: number, lon: number) {
  const names = new Intl.DisplayNames(["en"], { type: "region" }), k = Math.cos(lat * Math.PI / 180); let best: Row | undefined, d = Infinity;
  for (const { row } of await load()) { const y = row[3] - lat; let x = Math.abs(row[4] - lon); if (x > 180) x = 360 - x; const q = y * y + x * x * k * k; if (q < d) { d = q; best = row; } }
  return best && { label: [best[0], best[1] && best[2] !== "GB" ? best[1] : "", names.of(best[2]) ?? best[2]].filter(Boolean).join(", "), km: Math.sqrt(d) * 111.195 };
}

const STATES = "alabama AL,alaska AK,arizona AZ,arkansas AR,california CA,colorado CO,connecticut CT,delaware DE,district of columbia DC,florida FL,georgia GA,hawaii HI,idaho ID,illinois IL,indiana IN,iowa IA,kansas KS,kentucky KY,louisiana LA,maine ME,maryland MD,massachusetts MA,michigan MI,minnesota MN,mississippi MS,missouri MO,montana MT,nebraska NE,nevada NV,new hampshire NH,new jersey NJ,new mexico NM,new york NY,north carolina NC,north dakota ND,ohio OH,oklahoma OK,oregon OR,pennsylvania PA,rhode island RI,south carolina SC,south dakota SD,tennessee TN,texas TX,utah UT,vermont VT,virginia VA,washington WA,west virginia WV,wisconsin WI,wyoming WY,england ENG,scotland SCT,wales WLS,northern ireland NIR";
const ADMIN = new Map(STATES.split(",").map((s) => [s.slice(0, s.lastIndexOf(" ")), s.slice(s.lastIndexOf(" ") + 1).toLowerCase()]));
const COUNTRY: Record<string, string> = { usa: "us", "united states of america": "us", america: "us", uk: "gb", "great britain": "gb", britain: "gb", holland: "nl", "czech republic": "cz", turkey: "tr", burma: "mm" };
/** The town a written address means. `sure` is false when other towns share the name, or part of the address did not match. */
export async function findPlace(text: string): Promise<{ place: Place; sure: boolean } | undefined> {
  const [city, ...rest] = plain(text).split(",").map((s) => s.replace(/\./g, "").trim()).filter(Boolean); if (!city) return undefined;
  const names = new Intl.DisplayNames(["en"], { type: "region" }), same = (await load()).filter((x) => x.key === city).map((x) => x.row);
  const fits = ([, admin, country]: Row, r: string) => plain(admin) === (ADMIN.get(r) ?? r) || plain(country) === (COUNTRY[r] ?? r) || plain(names.of(country) ?? "") === r;
  const score = (row: Row) => rest.filter((r) => fits(row, r)).length, top = Math.max(0, ...same.map(score)), best = same.filter((row) => score(row) === top), b = best[0];
  // With an address that names a country or state, a town elsewhere is the wrong town.
  if (!b || (rest.length > 0 && !top)) return undefined;
  const far = best.some((o) => Math.hypot(o[3] - b[3], o[4] - b[4]) > 0.5);
  return { sure: !far && top === rest.length, place: { name: b[0], lat: b[3], lon: b[4], label: [b[0], b[1] && b[2] !== "GB" ? b[1] : "", names.of(b[2]) ?? b[2]].filter(Boolean).join(", ") } };
}
