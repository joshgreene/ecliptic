// Reads charts from any spreadsheet, once someone has said which column holds what.
import tzlookup from "@photostructure/tz-lookup";
import { chart, checked } from "./exchange";
import type { SavedChart, Settings } from "./model";
import { findPlace } from "./places";
import { offsetsFor, parseOffset } from "./time";

export const FIELDS = { name: "Name", last: "Last name", date: "Birth date", time: "Birth time", place: "Town or full place", region: "State or region", country: "Country", latitude: "Latitude", longitude: "Longitude", offset: "UTC offset or time zone", tags: "Tags", notes: "Notes" } as const;
export type Field = keyof typeof FIELDS;
export type Match = Partial<Record<Field, number>>;
export type DateOrder = "day" | "month";
export type RowRead = { row: number; name: string; chart?: SavedChart; problem?: string; /** What to check by eye. */ doubts: string[] };

const WORDS: [Field, RegExp][] = [
  ["last", /^(last|family|sur) ?name$|^surname$/], ["name", /^(full |first |given |client('s)? |chart )?name$|^client$|^person$/], ["date", /^((birth|natal) ?)?date( of birth)?$|^dob$|^birth ?day$|^born( on)?$/],
  ["time", /^((birth|natal|local) ?)?time( of birth)?$|^tob$/], ["offset", /^(utc|gmt)( ?offset)?$|^(time ?)?zone$|^time ?zone.*$|^offset$|^tz$/], ["latitude", /^lat(itude)?$/], ["longitude", /^(lon|lng|long)(gitude)?$/],
  ["region", /^(birth )?(state|region|province|county)$/], ["country", /^(birth )?country$/], ["place", /^(birth ?)?(place|city|town|location)( of birth)?$|^pob$|^birthplace$/], ["tags", /^(tags?|groups?|categor(y|ies))$/], ["notes", /^(notes?|comments?|remarks?)$/],
];
export function guess(head: string[]): Match {
  const m: Match = {}; head.forEach((h, i) => { const k = h.toLowerCase().replace(/[_\-.]+/g, " ").replace(/\s*\(.*\)/, "").trim(), f = WORDS.find(([f, w]) => m[f] === undefined && w.test(k)); if (f) m[f[0]] = i; });
  return m;
}
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], pad = (n: number, w = 2) => String(n).padStart(w, "0");
const SLASHED = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{2}|\d{4})(?=$|[ T,])/;
/** Which way round a column of dates is, when any of them can only be read one way. */
export function dateOrder(dates: string[]): DateOrder | undefined {
  const m = dates.map((d) => SLASHED.exec(d.trim())).filter((x) => !!x); if (m.some((x) => +x[1] > 12)) return "day"; return m.some((x) => +x[2] > 12) ? "month" : undefined;
}
export const needsOrder = (dates: string[]) => dates.some((d) => SLASHED.test(d.trim()));
/** A date as year-month-day, with a time if one was written beside it. */
export function readDate(text: string, order: DateOrder): { date: string; time?: string; guessed?: boolean } | undefined {
  const t = text.trim(); let y = 0, m = 0, d = 0, short = false, rest = "", x;
  if (/^\d{1,6}(\.\d+)?$/.test(t)) { // the day count spreadsheets use
    const n = +t; if (n < 61 || n > 200000) return undefined; const s = new Date(Date.UTC(1899, 11, 30) + Math.round(n * 86400) * 1000), sec = s.getUTCSeconds();
    return { date: `${pad(s.getUTCFullYear(), 4)}-${pad(s.getUTCMonth() + 1)}-${pad(s.getUTCDate())}`, ...(n % 1 ? { time: `${pad(s.getUTCHours())}:${pad(s.getUTCMinutes())}${sec ? `:${pad(sec)}` : ""}` } : {}) };
  }
  if ((x = /^(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})(?=$|[ T,])/.exec(t))) [y, m, d] = [+x[1], +x[2], +x[3]];
  else if ((x = SLASHED.exec(t))) { [d, m] = order === "day" ? [+x[1], +x[2]] : [+x[2], +x[1]]; y = +x[3]; short = x[3].length === 2; }
  else if ((x = /^(?:[a-z]+,? )?(\d{1,2})(?:st|nd|rd|th)?[ \-./]+([a-z]{3,})[a-z.]*[ \-./,]+(\d{4}|\d{2})(?=$|[ T,])/i.exec(t))) { d = +x[1]; m = MONTHS.indexOf(x[2].slice(0, 3).toLowerCase()) + 1; y = +x[3]; short = x[3].length === 2; }
  else if ((x = /^(?:[a-z]+, )?([a-z]{3,})[.]? +(\d{1,2})(?:st|nd|rd|th)?[, ]+(\d{4}|\d{2})(?=$|[ T,])/i.exec(t))) { d = +x[2]; m = MONTHS.indexOf(x[1].slice(0, 3).toLowerCase()) + 1; y = +x[3]; short = x[3].length === 2; }
  else return undefined;
  rest = t.slice(x[0].length).replace(/^[T, ]+/, "").replace(/(\.\d+)?Z$/, ""); if (!m) return undefined;
  if (short) y += y > new Date().getFullYear() % 100 ? 1900 : 2000;
  const time = rest ? readTime(rest) : undefined; if (time === null) return undefined;
  return { date: `${pad(y, 4)}-${pad(m)}-${pad(d)}`, ...(time ? { time } : {}), ...(short ? { guessed: true } : {}) };
}
/** A clock time, "" when it says the time is not known, or null when it can't be read. */
export function readTime(text: string): string | null {
  const t = text.trim().toLowerCase(); if (/^(|\*|\?+|-+|n\/?a|none|unknown|not known|unk\.?|no time)$/.test(t)) return "";
  if (/^0?\.\d+$|^[01](\.0+)?$/.test(t)) { const s = Math.round(+t * 86400) % 86400; return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}${s % 60 ? `:${pad(s % 60)}` : ""}`; }
  if (t === "noon" || t === "midday") return "12:00"; if (t === "midnight") return "00:00";
  const x = /^(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?|a|p|h|hrs?)?$/.exec(t) ?? /^(\d{2})(\d{2})()\s*(a\.?m\.?|p\.?m\.?|h|hrs?)?$/.exec(t);
  if (!x) return null; const half = /^[ap]/.exec(x[4] ?? "")?.[0]; let h = +x[1]; if (!x[2] && !x[4]) return null;
  if (half) { if (h < 1 || h > 12) return null; h = h % 12 + (half === "p" ? 12 : 0); }
  return h > 23 || +(x[2] ?? 0) > 59 || +(x[3] || 0) > 59 ? null : `${pad(h)}:${x[2] ?? "00"}${+(x[3] || 0) ? `:${x[3]}` : ""}`;
}
/** 41.88, -87.6, 41°52'48"N, 41n52 or 87 W 38. */
export function readAngle(text: string): number {
  const t = text.trim().replace(/−/g, "-").replace(/,(?=\d)/, "."), side = /[nsew]/i.exec(t)?.[0].toLowerCase(), n = t.match(/\d+(\.\d+)?/g)?.map(Number);
  if (!n || n.length > 3 || n.slice(1).some((v) => v >= 60) || /[^\d.\s°º'’′"”″nsewNSEW:+\-]/.test(t)) return NaN;
  return (n[0] + (n[1] ?? 0) / 60 + (n[2] ?? 0) / 3600) * (/^\s*-/.test(t) || side === "s" || side === "w" ? -1 : 1);
}
const isZone = (z: string) => { try { new Intl.DateTimeFormat("en", { timeZone: z }); return /\//.test(z); } catch { return false; } };

export async function readRows(rows: string[][], m: Match, order: DateOrder, settings: Settings, first = 1): Promise<RowRead[]> {
  const out: RowRead[] = [], cache = new Map<string, Awaited<ReturnType<typeof findPlace>>>();
  for (const [k, row] of rows.entries()) {
    const get = (f: Field) => (m[f] === undefined ? "" : row[m[f]!] ?? "").trim().replace(/^'(?=[=+\-@\t'])/, ""), name = [get("name"), get("last")].filter(Boolean).join(" ") || "Unnamed chart", doubts: string[] = [];
    try {
      const d = readDate(get("date"), order); if (!d) throw new Error(get("date") ? "its date can’t be read" : "it has no date"); if (d.guessed) doubts.push(`Year read as ${d.date.slice(0, 4)}`);
      let time = get("time") ? readTime(get("time")) : d.time ?? "";
      // A time cell can hold a whole date and time.
      if (time === null) time = readDate(get("time"), order)?.time ?? null; if (time === null) throw new Error("its time can’t be read"); if (!time) doubts.push("No birth time"); else if (/^0?\.\d{1,2}$/.test(get("time"))) doubts.push(`Time read as ${time}`);
      const written = [get("place"), get("region"), get("country")].filter(Boolean).join(", "); let lat = readAngle(get("latitude")), lon = readAngle(get("longitude")), place = written;
      if (!get("latitude") && !get("longitude")) {
        if (!written) throw new Error("it has no place"); if (!cache.has(written)) cache.set(written, await findPlace(written)); const found = cache.get(written);
        if (!found) throw new Error(`“${written}” is not in our list of places`); ({ lat, lon, label: place } = found.place); if (!found.sure) doubts.push(`Check the place: ${place}`);
      }
      // Checked before the zone is looked up, which needs a real date and place.
      const raw = checked({ name, date: d.date, time, offset: 0, lat, lon, place, tags: get("tags").split(/[;,]/).map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 50), notes: get("notes").slice(0, 100000) });
      const said = get("offset"), typed = parseOffset(said.replace(/^(utc|gmt)\s*(?=[+\-−\d])/i, "").replace(/^([+\-−]?\d{1,2})\.(\d+)$/, (_, h, f) => `${h}:${pad(Math.round(+`0.${f}` * 60))}`)); let zone: string | null = null;
      if (typed !== null) raw.offset = typed;
      else {
        zone = isZone(said) ? said : tzlookup(lat, lon); if (said && zone !== said) doubts.push(`“${said}” was not used: the offset comes from time zone records`);
        const o = offsetsFor(zone, d.date, time || "12:00"); raw.offset = o.choices[0]; if (time && o.kind === "twice") doubts.push("The clocks went back that night, so this time happened twice"); if (time && o.kind === "skipped") doubts.push("The clocks skipped this time"); if (time && o.warning) doubts.push("Before 1970, so check the offset");
      }
      out.push({ row: first + k, name, chart: { ...chart(checked(raw), settings), ...(zone ? { zone, offsetSource: "records" as const } : {}) }, doubts });
    } catch (e) { out.push({ row: first + k, name, problem: (e as Error).message, doubts }); }
  }
  return out;
}

/** The first sheet of an Excel file, as text. Only plain values are read: no formulas run. */
export async function readXlsx(bytes: ArrayBuffer): Promise<string[][]> {
  const v = new DataView(bytes), u = new Uint8Array(bytes); let e = bytes.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("zip");
  const files = new Map<string, { at: number; size: number; packed: number; full: number }>();
  for (let n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); n--;) { const l = v.getUint16(p + 28, true); files.set(new TextDecoder().decode(u.subarray(p + 46, p + 46 + l)), { packed: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) }); p += 46 + l + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
  const read = async (name: string) => { const f = files.get(name); if (!f) return undefined; if (f.full > 50e6) throw new Error("The file needs to be smaller."); const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), body = u.slice(s, s + f.size); return new DOMParser().parseFromString(f.packed ? await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() : new TextDecoder().decode(body), "application/xml"); };
  const text = (x: Element) => [...x.getElementsByTagNameNS("*", "t")].filter((t) => t.parentElement?.localName !== "rPh").map((t) => t.textContent).join("");
  const book = await read("xl/workbook.xml"), rels = await read("xl/_rels/workbook.xml.rels"), sheet = book?.getElementsByTagNameNS("*", "sheet")[0], id = sheet?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ?? sheet?.getAttribute("r:id");
  const target = [...(rels?.getElementsByTagNameNS("*", "Relationship") ?? [])].find((r) => r.getAttribute("Id") === id)?.getAttribute("Target") ?? "worksheets/sheet1.xml", page = await read(target.startsWith("/") ? target.slice(1) : `xl/${target}`); if (!page) throw new Error("sheet");
  const shared = [...((await read("xl/sharedStrings.xml"))?.getElementsByTagNameNS("*", "si") ?? [])].map(text), shift = book?.getElementsByTagNameNS("*", "workbookPr")[0]?.getAttribute("date1904"), old = shift === "1" || shift === "true";
  const rows = [...page.getElementsByTagNameNS("*", "row")].map((r) => { const out: string[] = []; for (const c of r.getElementsByTagNameNS("*", "c")) { const col = [...(c.getAttribute("r") ?? "").replace(/\d/g, "")].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1, t = c.getAttribute("t"), raw = c.getElementsByTagNameNS("*", "v")[0]?.textContent ?? ""; out[col < 0 ? out.length : col] = t === "s" ? shared[+raw] ?? "" : t === "inlineStr" ? text(c) : t === "e" ? "" : old && !t && +raw > 1000 ? String(+raw + 1462) : raw; } return Array.from(out, (x) => x ?? ""); });
  return rows.filter((r) => r.some((x) => x.trim()));
}
