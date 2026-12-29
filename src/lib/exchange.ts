// Reads and writes charts as AAF, the exchange format most astrology programs share, and as CSV for spreadsheets.
import type { ChartInput } from "@/engine/types";
import { firstZodiac, newId, type SavedChart, type Settings } from "./model";
import { formatOffset, parseOffset } from "./time";

export type Read = { charts: SavedChart[]; skipped: string[] };
export type Raw = { name: string; date: string; /** Empty when it is not known. */ time: string; offset: number; lat: number; lon: number; place: string; tags?: string[]; notes?: string };
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
export const chart = (r: Raw, s: Settings): SavedChart => {
  const input: ChartInput = { date: r.date, time: r.time || "12:00", ...(r.time ? {} : { unknownTime: true as const }), offset: r.offset, lat: r.lat, lon: r.lon, zodiac: firstZodiac(s), houses: "equal", observer: "topocentric", nodes: "true" };
  return { clientId: newId(), name: r.name.slice(0, 200), place: r.place.slice(0, 300) || `${r.lat}, ${r.lon}`, zone: null, offsetSource: "typed", input, tags: r.tags ?? [], notes: r.notes ?? "", updatedAt: Date.now() };
};
/** Day number for a Gregorian date and time, used only to find the offset a file meant. */
const dayNumber = (date: string, time: string) => { const [y, m, d] = date.split("-").map(Number), [h, mi, s = 0] = time.split(":").map(Number), t = new Date(Date.UTC(2000, m - 1, d, h, mi, s)); t.setUTCFullYear(y, m - 1, d); return t.getTime() / 86400e3 + 2440587.5; };
export function checked(r: Raw): Raw {
  const [y, m, d] = r.date.split("-").map(Number), real = new Date(Date.UTC(2000, m - 1, d)); real.setUTCFullYear(y, m - 1, d);
  if (!(y >= 1200 && y < 2400) || real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) throw new Error("its date can’t be read");
  if (r.time && !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(r.time)) throw new Error("its time can’t be read");
  if (!(Math.abs(r.lat) < 90) || !(Math.abs(r.lon) <= 180)) throw new Error("its coordinates can’t be read");
  if (!Number.isFinite(r.offset) || Math.abs(r.offset) > 16 * 3600) throw new Error("its time offset can’t be read");
  return r;
}

const angle = (v: number, pos: string, neg: string) => { const s = Math.round(Math.abs(v) * 3600); return `${Math.floor(s / 3600)}${v < 0 ? neg : pos}${pad(Math.floor(s / 60) % 60)}${s % 60 ? `:${pad(s % 60)}` : ""}`; };
const readAngle = (t: string) => { const m = /^\s*(\d{1,3})\s*([nsew])\s*(\d{1,2})?(?::?(\d{1,2}))?/i.exec(t ?? ""); return m ? (+m[1] + +(m[3] ?? 0) / 60 + +(m[4] ?? 0) / 3600) * (/[sw]/i.test(m[2]) ? -1 : 1) : NaN; };
const readZone = (t: string) => { const m = /^\s*(\d{1,2})\s*h?\s*([ew])\s*(\d{1,2})?(?::?(\d{1,2}))?/i.exec(t ?? ""); return m ? (+m[1] * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0)) * (/w/i.test(m[2]) ? -1 : 1) : NaN; };

export function toAaf(charts: SavedChart[]) {
  const clean = (s: string) => s.replace(/[,\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  return charts.map((c) => {
    const [y, m, d] = c.input.date.split("-").map(Number), [h, mi, s = 0] = c.input.time.split(":").map(Number), i = c.input, cut = c.place.lastIndexOf(","), z = Math.abs(i.offset);
    const jd = dayNumber(i.date, i.time) - i.offset / 86400;
    return `#A93:*,${clean(c.name)},*,${d}.${m}.${y},${i.unknownTime ? "*" : `${h}:${pad(mi)}:${pad(s)}`},${clean(cut < 0 ? c.place : c.place.slice(0, cut))},${clean(cut < 0 ? "" : c.place.slice(cut + 1)) || "*"}\r\n#B93:${jd.toFixed(6)},${angle(i.lat, "n", "s")},${angle(i.lon, "e", "w")},${Math.floor(z / 3600)}h${i.offset < 0 ? "w" : "e"}${pad(Math.floor(z / 60) % 60)}${z % 60 ? `:${pad(z % 60)}` : ""},0\r\n`;
  }).join("");
}
export function fromAaf(text: string, settings: Settings): Read {
  const out: Read = { charts: [], skipped: [] }, lines = text.split(/\r?\n/).map((l) => l.trim());
  for (let k = 0; k < lines.length; k++) {
    if (!/^#A93:/i.test(lines[k])) continue;
    const a = lines[k].slice(5).split(","), given = (x?: string) => { const t = x?.trim() ?? ""; return t === "*" ? "" : t; }, name = [given(a[1]), given(a[0])].filter(Boolean).join(" ") || "Unnamed chart";
    try {
      let b: string | undefined;
      for (let n = k + 1; n < lines.length && !/^#A93:/i.test(lines[n]); n++) if (/^#B93:/i.test(lines[n])) { b = lines[n].slice(5); break; }
      if (!b) throw new Error("its coordinates are missing");
      const [jd, lat, lon, zone, dst] = b.split(","), d = /^\s*(\d{1,2})\.(\d{1,2})\.(\d{1,4})\s*([gj])?/i.exec(a[3] ?? ""), t = /^\s*(\d{1,2})[:h.](\d{1,2})(?:[:m.](\d{1,2}))?/i.exec(a[4] ?? ""), none = !given(a[4]);
      if (!d) throw new Error("its date can’t be read"); if (!t && !none) throw new Error("its time can’t be read");
      if (/j/i.test(d[4] ?? "")) throw new Error("it uses the Julian calendar");
      const date = `${pad(+d[3], 4)}-${pad(+d[2])}-${pad(+d[1])}`, time = t ? `${pad(+t[1])}:${pad(+t[2])}${+(t[3] ?? 0) ? `:${pad(+t[3])}` : ""}` : "";
      // The day number is in universal time, so it settles the offset even where programs disagree about zones and summer time.
      const said = readZone(zone) + (Number(dst) || 0) * 3600, byDay = Math.round((dayNumber(date, time || "12:00") - parseFloat(jd)) * 86400), sure = !!t && Number.isFinite(byDay) && Math.abs(byDay) <= 16 * 3600;
      const offset = sure ? (Math.abs(byDay - said) < 90 ? said : Math.round(byDay / 60) * 60) : said;
      out.charts.push(chart(checked({ name, date, time, offset, lat: readAngle(lat), lon: readAngle(lon), place: a.slice(5).map(given).filter(Boolean).join(", ") }), settings));
    } catch (e) { out.skipped.push(`${name}: ${(e as Error).message}`); }
  }
  return out;
}

export const COLUMNS = ["name", "date", "time", "utc offset", "latitude", "longitude", "place", "tags", "notes"] as const;
const OTHER: Record<string, (typeof COLUMNS)[number]> = { "birth date": "date", "birth time": "time", offset: "utc offset", "time zone": "utc offset", timezone: "utc offset", utc_offset: "utc offset", lat: "latitude", lon: "longitude", lng: "longitude", long: "longitude", city: "place", location: "place", birthplace: "place" };
export function toCsv(charts: SavedChart[]) {
  // A leading apostrophe stops a spreadsheet from running a name that looks like a formula. Reading takes it off again.
  const cell = (v: string, text = true) => { const s = text && /^[=+\-@\t']/.test(v) ? `'${v}` : v; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "\ufeff" + [COLUMNS.join(","), ...charts.map((c) => [cell(c.name), c.input.date, c.input.unknownTime ? "" : c.input.time, formatOffset(c.input.offset).replace("−", "-"), String(c.input.lat), String(c.input.lon), cell(c.place), cell(c.tags.join("; ")), cell(c.notes)].join(","))].join("\r\n") + "\r\n";
}
export function readTable(text: string): string[][] {
  const s = text.replace(/^\ufeff/, ""), first = s.split(/\r?\n/, 1)[0], sep = [",", ";", "\t"].reduce((a, b) => first.split(b).length > first.split(a).length ? b : a), rows: string[][] = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { rows.at(-1)!.push(cell); cell = ""; }
    else if (c === "\n") { rows.at(-1)!.push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); }
    else cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows.filter((r) => r.some((x) => x.trim()));
}
export function fromCsv(text: string, settings: Settings): Read {
  const [head = [], ...rows] = readTable(text), at = new Map(head.map((h, i) => { const k = h.trim().toLowerCase(); return [OTHER[k] ?? k, i] as const; })), out: Read = { charts: [], skipped: [] };
  const missing = COLUMNS.slice(0, 6).filter((c) => !at.has(c));
  if (missing.length) throw new Error(`The file needs a column called ${missing.join(", ")}.`);
  for (const row of rows) {
    const get = (c: (typeof COLUMNS)[number]) => { const i = at.get(c); return (i === undefined ? "" : row[i] ?? "").trim().replace(/^'(?=[=+\-@\t'])/, ""); }, name = get("name") || "Unnamed chart";
    try {
      const d = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(get("date")); if (!d) throw new Error("its date is not written as year-month-day");
      const t = /^(\d{1,2}):(\d\d)(:\d\d)?$/.exec(get("time")); if (!t && get("time")) throw new Error("its time can’t be read");
      const num = (c: "latitude" | "longitude") => get(c) === "" ? NaN : Number(get(c));
      out.charts.push(chart(checked({ name, date: `${d[1]}-${pad(+d[2])}-${pad(+d[3])}`, time: t ? `${pad(+t[1])}:${t[2]}${t[3] ?? ""}` : "", offset: parseOffset(get("utc offset")) ?? NaN, lat: num("latitude"), lon: num("longitude"), place: get("place"), tags: get("tags").split(";").map((x) => x.trim()).filter(Boolean), notes: get("notes") }), settings));
    } catch (e) { out.skipped.push(`${name}: ${(e as Error).message}`); }
  }
  return out;
}
/** Older programs save in Windows text, which is not valid UTF-8 once a name has an accent. */
export function decode(bytes: ArrayBuffer) { try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); } }
