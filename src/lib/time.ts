const cache = new Map<string, Intl.DateTimeFormat>();
/** Seconds east of UTC in a zone at a moment. */
export function offsetAt(zone: string, utcMs: number) {
  let f = cache.get(zone);
  if (!f) cache.set(zone, f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", era: "short", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }));
  const p = Object.fromEntries(f.formatToParts(utcMs).map((x) => [x.type, x.value]));
  return Math.round((wall(+p.year, +p.month, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(utcMs / 1000) * 1000) / 1000);
}
function wall(y: number, m: number, d: number, h: number, mi: number, s: number) {
  const t = new Date(Date.UTC(2000, 0, 1, h, mi, s)); t.setUTCFullYear(y, m - 1, d); return t.getTime();
}
export type Offsets = { choices: number[]; kind: "normal" | "twice" | "skipped"; warning?: string };

/** The offsets a clock time could have had. Two when the clock went back, and a warning when records are thin. */
export function offsetsFor(zone: string, date: string, time: string): Offsets {
  const [y, m, d] = date.split("-").map(Number), [h, mi, s = 0] = time.split(":").map(Number);
  const local = wall(y, m, d, h, mi, s), day = 86400e3;
  const near = [...new Set([offsetAt(zone, local - day), offsetAt(zone, local + day), offsetAt(zone, local)])];
  const choices = near.filter((o) => offsetAt(zone, local - o * 1000) === o).sort((a, b) => b - a);
  const warning = y < 1970 ? "Clock records before 1970 can be wrong for some places. Check the offset against a local source." : undefined;
  if (choices.length) return { choices, kind: choices.length > 1 ? "twice" : "normal", warning };
  // The clock jumped over this time. Use the offset from before the jump.
  return { choices: [offsetAt(zone, local - day)], kind: "skipped", warning };
}
export function formatOffset(sec: number) {
  const a = Math.abs(sec), p = (n: number) => String(n).padStart(2, "0"), s = a % 60;
  return `${sec < 0 ? "−" : "+"}${p(Math.floor(a / 3600))}:${p(Math.floor(a / 60) % 60)}${s ? `:${p(s)}` : ""}`;
}
export function parseOffset(text: string): number | null {
  const m = /^\s*([+\-−])?(\d{1,2})(?::?(\d{2}))?(?::(\d{2}))?\s*$/.exec(text);
  if (!m) return null;
  const v = +m[2] * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0);
  return v > 16 * 3600 || +(m[3] ?? 0) > 59 || +(m[4] ?? 0) > 59 ? null : m[1] && m[1] !== "+" ? -v : v;
}
export const jdToMs = (jd: number) => (jd - 2440587.5) * 86400e3;
export const msToJd = (ms: number) => ms / 86400e3 + 2440587.5;

/** The clock time at a place for a moment, with the offset that was in force there. */
export function localAt(jd: number, zone: string | null) {
  const ms = Math.round(jdToMs(jd) / 1000) * 1000, offset = zone ? offsetAt(zone, ms) : 0, t = new Date(ms + offset * 1000), p = (n: number, w = 2) => String(n).padStart(w, "0");
  return { date: `${p(t.getUTCFullYear(), 4)}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}`, time: `${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:${p(t.getUTCSeconds())}`, offset };
}
// Dates below are in the reader's own time zone.
export const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const iso = (jd: number) => { const d = new Date(jdToMs(jd) + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const fromIso = (s: string) => { const [y, m, d] = s.split("-").map(Number); return msToJd(new Date(y, m - 1, d).getTime()); };
export const addMonths = (jd: number, n: number) => { const d = new Date(jdToMs(jd)); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return msToJd(d.getTime()); };

/** A date for reading, and a date with its clock time. */
export const day = (jd: number, long = false) => new Intl.DateTimeFormat("en-GB", long ? { day: "numeric", month: "long", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" }).format(jdToMs(jd));
export const moment = (jd: number) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(jdToMs(jd));
export const addDay = (jd: number) => { const d = new Date(jdToMs(jd) + 1); return msToJd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime()); };
