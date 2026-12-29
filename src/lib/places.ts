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
