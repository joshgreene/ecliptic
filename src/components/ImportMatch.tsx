"use client";
import { useEffect, useMemo, useState } from "react";
import { useLibrary } from "@/lib/library";
import type { SavedChart } from "@/lib/model";
import { FIELDS, dateOrder, guess, needsOrder, readRows, type DateOrder, type Field, type Match, type RowRead } from "@/lib/spreadsheet";
import { formatOffset } from "@/lib/time";
import { when } from "./Provenance";

const plain = (s: string) => s.toLowerCase().replace(/[,\s]+/g, " ").trim();
export const sameChart = (a: SavedChart, b: SavedChart) => plain(a.name) === plain(b.name) && a.input.date === b.input.date && (a.input.time.slice(0, 5) === b.input.time.slice(0, 5) && a.input.unknownTime === b.input.unknownTime);
const letter = (n: number): string => (n >= 26 ? letter(Math.floor(n / 26) - 1) : "") + String.fromCharCode(65 + n % 26);
/** Says which column of a spreadsheet holds what, shows how each row will be read, then adds them. */
export function ImportMatch({ name, table, onDone }: { name: string; table: string[][]; onDone: (said?: string) => void }) {
  const { charts, settings, save } = useLibrary(), wide = Math.max(...table.map((r) => r.length)), found = useMemo(() => guess(table[0] ?? []), [table]);
  const [head, setHead] = useState(Object.keys(found).length > 0 || !table[0]?.some((c) => /\d/.test(c))), [match, setMatch] = useState<Match>(found), [chosen, setOrder] = useState<DateOrder>(), [read, setRead] = useState<RowRead[]>(), [failed, setFailed] = useState(false);
  const rows = useMemo(() => head ? table.slice(1) : table, [table, head]), dates = match.date === undefined ? [] : rows.map((r) => r[match.date!] ?? ""), sure = dateOrder(dates), order = sure ?? chosen, ask = needsOrder(dates) && !sure;
  const missing = [match.name === undefined && match.last === undefined && "the name", match.date === undefined && "the birth date", match.place === undefined && (match.latitude === undefined || match.longitude === undefined) && "the place, or both the latitude and longitude", ask && !chosen && "which way round the dates are"].filter(Boolean) as string[];
  const ready = !missing.length;
  useEffect(() => { setRead(undefined); setFailed(false); if (!ready) return; let live = true; readRows(rows, match, order ?? "day", settings, head ? 2 : 1).then((r) => live && setRead(r), () => live && setFailed(true)); return () => { live = false; }; }, [rows, match, order, ready, head]);
  const seen: SavedChart[] = [...charts], state = (read ?? []).map((r) => { if (!r.chart) return { ...r, dup: false }; const dup = seen.some((c) => sameChart(c, r.chart!)); if (!dup) seen.push(r.chart); return { ...r, dup }; });
  const good = state.filter((r) => r.chart && !r.dup), dups = state.filter((r) => r.dup).length, bad = state.filter((r) => !r.chart), check = good.filter((r) => r.doubts.length), n = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`;
  const shown = [...bad, ...check, ...good.filter((r) => !r.doubts.length), ...state.filter((r) => r.dup)].slice(0, 100);
  const add = () => { good.forEach((r) => save(r.chart!)); onDone(`${n(good.length, "chart")} added.${dups ? ` ${n(dups, "chart")} already here.` : ""}${bad.length ? ` ${n(bad.length, "row")} skipped.` : ""}`); };
  return <section className="importer" aria-label="Import a spreadsheet">
    <div className="head"><div><h2 className="heading">Import {name}</h2><p>{n(rows.length, "row")}. Say which column holds what, then check the preview. Nothing is saved until you choose Add.</p></div></div>
    <div className="options">{(Object.keys(FIELDS) as Field[]).map((f) => <label key={f} className="field">{FIELDS[f]}<select value={match[f] ?? ""} onChange={(e) => { const m = { ...match }; if (e.target.value === "") delete m[f]; else m[f] = +e.target.value; setMatch(m); }}><option value="">Not in the file</option>{Array.from({ length: wide }, (_, i) => <option key={i} value={i}>{head && table[0][i]?.trim() ? table[0][i].slice(0, 40) : `Column ${letter(i)}: ${(rows[0]?.[i] ?? "").slice(0, 24)}`}</option>)}</select></label>)}
      {ask && <label className="field">Dates are written<select value={chosen ?? ""} onChange={(e) => setOrder((e.target.value || undefined) as DateOrder | undefined)}><option value="">Choose one</option><option value="day">Day first, 03/12 is 3 December</option><option value="month">Month first, 03/12 is March 12</option></select></label>}</div>
    <label className="check"><input type="checkbox" checked={head} onChange={(e) => { setHead(e.target.checked); setMatch(e.target.checked ? found : match); }} />The first row holds the column names</label>
    {missing.length > 0 ? <p className="notice">Still needed: {missing.join("; ")}.</p> : failed ? <p className="notice error" role="alert">The list of places could not load. Check your connection and try again.</p> : !read ? <p className="empty">Reading the rows.</p> : <>
      <p role="status"><b>{n(good.length, "chart")} ready</b>{check.length ? `, ${check.length} to check` : ""}.{dups ? ` ${dups} already here or repeated, left out.` : ""}{bad.length ? ` ${n(bad.length, "row")} can’t be read.` : ""}</p>
      <div className="scroll"><table className="table"><thead><tr><th className="n">Row</th><th>Name</th><th>Born</th><th>Place</th><th>UTC offset</th><th>Notes</th></tr></thead><tbody>{shown.map((r) => <tr key={r.row} className={r.dup ? "faded" : ""}><td className="n">{r.row}</td><td className="wrap">{r.name}</td>{r.chart ? <><td>{when(r.chart)}</td><td className="wrap">{r.chart.place}</td><td>{formatOffset(r.chart.input.offset)}</td><td className="wrap">{r.dup ? "Already here, or repeated" : r.doubts.join(". ")}</td></> : <td className="wrap" colSpan={4}><b>Can’t be read:</b> {r.problem}</td>}</tr>)}</tbody></table></div>
      {state.length > shown.length && <p className="caption">Showing 100 of {state.length} rows, with the ones to check first.</p>}</>}
    <div className="steps"><button className="btn primary" disabled={!ready || !read || !good.length} onClick={add}>Add {n(good.length, "chart")}</button><button className="btn quiet" onClick={() => onDone()}>Cancel</button></div>
  </section>;
}
