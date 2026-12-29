"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { checkSegments } from "@/engine/zodiac";
import { download } from "@/lib/export";
import { COLUMNS, decode, fromAaf, fromCsv, readTable, toAaf, toCsv } from "@/lib/exchange";
import { readXlsx } from "@/lib/spreadsheet";
import { ImportMatch, sameChart } from "./ImportMatch";
import { useLibrary } from "@/lib/library";
import { HOUSES } from "@/lib/names";
import { newId, today, type SavedChart } from "@/lib/model";
import { when } from "./Provenance";

/** The client file and time-testing dates in a backup, leaving out anything malformed. */
const extras = (c: any): Partial<SavedChart> => {
  const day = (d: unknown) => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d), s = (x: unknown, n: number) => String(x ?? "").slice(0, n), id = (x: unknown) => typeof x === "string" && x.length <= 64 ? x : newId(), rows = (l: unknown): any[] => Array.isArray(l) ? l.filter((r) => day(r?.date)) : [];
  const readings = rows(c.readings).slice(0, 500).map((r) => ({ id: id(r.id), date: r.date, title: s(r.title, 200), notes: s(r.notes, 50000) })), events = rows(c.events).slice(0, 50).map((e) => ({ id: id(e.id), date: e.date, what: s(e.what, 200) }));
  return { ...(readings.length ? { readings } : {}), ...(events.length ? { events } : {}), ...(day(c.followUp?.date) ? { followUp: { date: c.followUp.date, what: s(c.followUp.what, 300) } } : {}), ...(day(c.adjustedFrom?.date) ? { adjustedFrom: { date: c.adjustedFrom.date, time: s(c.adjustedFrom.time, 8) } } : {}) };
};
/** AAF has no room for commas, so they don’t count when looking for a chart that is already here. */
/** Accepts only files this app wrote, and only charts that can be drawn. */
export function readBackup(text: string): SavedChart[] {
  const j = JSON.parse(text);
  if (j?.format !== "astrology-backup" || !Array.isArray(j.charts)) throw new Error("format");
  return j.charts.map((c: any): SavedChart => {
    const i = c?.input, num = (x: unknown) => typeof x === "number" && Number.isFinite(x);
    if (typeof c?.name !== "string" || !i || !/^\d{4}-\d\d-\d\d$/.test(i.date) || !/^\d\d:\d\d(:\d\d)?$/.test(i.time) || ![i.offset, i.lat, i.lon].every(num) || !Array.isArray(i.zodiac?.segments) || checkSegments(i.zodiac.segments) || !["tropical", "ayanamsha", "star"].includes(i.zodiac.fiducial?.kind)) throw new Error("chart");
    const z = i.zodiac, one = <T extends string>(v: any, l: readonly T[]) => l.includes(v) ? v as T : l[0];
    return { clientId: typeof c.clientId === "string" && c.clientId.length <= 64 ? c.clientId : newId(), name: c.name.slice(0, 200), place: String(c.place ?? "").slice(0, 300), zone: typeof c.zone === "string" ? c.zone : null, offsetSource: one(c.offsetSource, ["records", "typed"]), tags: Array.isArray(c.tags) ? c.tags.map(String) : [], notes: String(c.notes ?? ""), updatedAt: num(c.updatedAt) ? c.updatedAt : Date.now(), ...extras(c),
      input: { date: i.date, time: i.time, offset: i.offset, lat: i.lat, lon: i.lon, houses: one(i.houses, Object.keys(HOUSES) as (keyof typeof HOUSES)[]), observer: one(i.observer, ["topocentric", "geocentric"]), nodes: one(i.nodes, ["true", "mean"]), ...(i.unknownTime === true ? { unknownTime: true as const } : {}),
        zodiac: { id: String(z.id), name: String(z.name), version: num(z.version) ? z.version : 1, ...(z.note ? { note: String(z.note) } : {}), segments: z.segments.map((s: any) => ({ sign: s.sign, start: s.start })), fiducial: z.fiducial } } };
  });
}
export function LibraryPage() {
  const { ready, charts, deleted, settings, open, remove, restore, save, saveSettings, account } = useLibrary(), router = useRouter(), file = useRef<HTMLInputElement>(null);
  const [find, setFind] = useState(""), [tag, setTag] = useState<string>(), [said, setSaid] = useState<string>(), [skipped, setSkipped] = useState<string[]>([]), [table, setTable] = useState<{ name: string; rows: string[][] }>();
  if (!ready) return <p className="empty">Opening your charts.</p>;
  const due = charts.filter((c) => c.followUp).sort((a, b) => a.followUp!.date.localeCompare(b.followUp!.date)), last = (c: SavedChart) => (c.readings ?? []).map((r) => r.date).sort().at(-1) ?? "", now = today(), tags = [...new Set(charts.flatMap((c) => c.tags))].sort(), f = find.trim().toLowerCase();
  const list = charts.filter((c) => (!tag || c.tags.includes(tag)) && (!f || [c.name, c.place, c.notes, c.input.date, ...c.tags, ...(c.readings ?? []).flatMap((r) => [r.date, r.title, r.notes])].some((s) => s.toLowerCase().includes(f))));
  const saveAs = (text: string, type: string, ext: string) => download(new Blob([text], { type }), `Charts ${new Date().toLocaleDateString("en-CA")}.${ext}`), count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
  const take = async (x: File) => {
    setSkipped([]);
    try {
      const bytes = await x.arrayBuffer(); setTable(undefined); setSaid(undefined);
      if (new Uint8Array(bytes.slice(0, 2)).join() === "80,75") { const rows = await readXlsx(bytes); if (rows.length) setTable({ name: x.name, rows }); else setSaid("That spreadsheet is empty."); return; }
      const text = decode(bytes);
      if (/^\s*\{/.test(text)) {
        const got = readBackup(text); got.forEach(save); const s = JSON.parse(text).settings;
        const mine = Array.isArray(s?.zodiacs) ? s.zodiacs.filter((z: any) => z?.segments && z.fiducial && !checkSegments(z.segments) && !settings.zodiacs.some((o) => o.id === z.id)) : [];
        const had = settings.setups ?? [], sets = Array.isArray(s?.setups) ? s.setups.filter((x: any) => typeof x?.id === "string" && typeof x.name === "string" && Array.isArray(x.transits?.bodies) && Array.isArray(x.transits.types) && typeof x.transits.orb === "number" && !had.some((o) => o.id === x.id)) : [];
        if (mine.length || sets.length) saveSettings({ ...settings, zodiacs: [...settings.zodiacs, ...mine], ...(sets.length ? { setups: [...had, ...sets] } : {}) });
        setSaid(`${count(got.length, "chart")}${mine.length ? ` and ${count(mine.length, "zodiac")}` : ""} restored.`); return;
      }
      const aaf = /^#A93:/im.test(text), rows = aaf ? [] : readTable(text);
      // Files from this app go straight in. Any other spreadsheet is matched by hand first.
      if (!aaf && rows[0]?.map((h) => h.trim().toLowerCase()).join() !== COLUMNS.join()) { if (rows.length > 1 && rows[0].length > 1) { setTable({ name: x.name, rows }); return; } throw new Error("shape"); }
      const got = aaf ? fromAaf(text, settings) : fromCsv(text, settings), fresh = got.charts.filter((g) => !charts.some((c) => sameChart(c, g)));
      fresh.forEach(save); setSkipped(got.skipped);
      setSaid(`${count(fresh.length, "chart")} added.${got.charts.length > fresh.length ? ` ${count(got.charts.length - fresh.length, "chart")} already here.` : ""}${got.skipped.length ? ` ${count(got.skipped.length, "record")} could not be read:` : ""}`);
    } catch (e) { setSaid(e instanceof Error && e.message.startsWith("The file needs") ? `${e.message} Nothing was changed.` : "That file is not a backup from this app, a chart file or a spreadsheet, or it is damaged. Nothing was changed."); }
  };
  return <div className="page">
    <div className="head"><div><h1 className="title">Library</h1><p>{account.state === "offline" ? "You are offline. Changes are kept here and saved to your account when you reconnect." : account.state === "in" ? "Saved to your account and available wherever you sign in." : account.state === "off" ? "Saved in this browser. Accounts are not connected yet." : "Saved in this browser only. Sign in to keep your charts everywhere."}</p></div>
      <div className="tools"><button className="btn dl" onClick={() => saveAs(JSON.stringify({ format: "astrology-backup", version: 1, charts, settings }, null, 2), "application/json", "json")}>Download everything</button><button className="btn" onClick={() => file.current?.click()}>Add from a file</button>
        <button className="btn dl" disabled={!charts.length} onClick={() => saveAs(toCsv(list), "text/csv", "csv")}>Export CSV</button><button className="btn dl" disabled={!charts.length} onClick={() => saveAs(toAaf(list), "text/plain", "aaf")}>Export AAF</button>
        <input ref={file} type="file" accept=".json,.csv,.tsv,.xlsx,.aaf,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/json,text/csv,text/plain" hidden onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ""; if (x) void take(x); }} /></div></div>
    {said && <div className="notice" role="status"><span>{said}</span>{skipped.length > 0 && <ul>{skipped.slice(0, 20).map((x, i) => <li key={i}>{x}</li>)}{skipped.length > 20 && <li>and {skipped.length - 20} more</li>}</ul>}</div>}
    {table && <ImportMatch key={table.name + table.rows.length} name={table.name} table={table.rows} onDone={(s) => { setTable(undefined); if (s) { setSaid(s); setSkipped([]); } }} />}
    {due.length > 0 && <section aria-label="Follow-ups"><h2 className="heading">Follow-ups</h2><table className="table"><thead><tr><th>When</th><th>Who</th><th>What about</th><th><span className="sr">Actions</span></th></tr></thead><tbody>{due.map((c) => <tr key={c.clientId}><td>{c.followUp!.date <= now ? <b>{c.followUp!.date === now ? "Today" : `Due since ${c.followUp!.date}`}</b> : c.followUp!.date}</td><td><button className="linkbtn" onClick={() => { open(c.clientId); router.push("/"); }}>{c.name}</button></td><td className="wrap">{c.followUp!.what}</td><td className="n"><button className="btn quiet" aria-label={`Done: ${c.name}`} onClick={() => { const { followUp, ...rest } = c; save({ ...rest, updatedAt: Date.now() }); }}>Done</button></td></tr>)}</tbody></table></section>}
    <label className="field search">Search names, places, dates, tags, notes and readings<input type="search" value={find} onChange={(e) => setFind(e.target.value)} /></label>
    {tags.length > 0 && <div className="steps">{tags.map((t) => <button key={t} className="btn" aria-pressed={t === tag} onClick={() => setTag(t === tag ? undefined : t)}>{t}</button>)}</div>}
    {list.length ? <table className="table"><thead><tr><th>Name</th><th>Born</th><th>Place</th><th>Tags</th><th>Last reading</th><th><span className="sr">Actions</span></th></tr></thead><tbody>{list.map((c) => <tr key={c.clientId}><td><button className="linkbtn" onClick={() => { open(c.clientId); router.push("/"); }}><b>{c.name}</b></button></td><td>{when(c)}</td><td className="wrap">{c.place}</td><td className="wrap">{c.tags.join(", ")}</td><td>{last(c)}</td><td className="n"><button className="btn quiet" aria-label={`Delete ${c.name}`} onClick={() => remove(c.clientId)}>Delete</button></td></tr>)}</tbody></table>
      : <p className="empty">{charts.length ? "No charts match." : "No saved charts yet. Choose New chart to make the first one."}</p>}
    {deleted.length > 0 && <details className="filters"><summary>Deleted in the last 30 days: {deleted.length}</summary><table className="table"><tbody>{deleted.map((c) => <tr key={c.clientId}><td>{c.name}</td><td className="n"><button className="btn quiet" onClick={() => restore(c.clientId)}>Bring back</button></td></tr>)}</tbody></table></details>}
  </div>;
}
