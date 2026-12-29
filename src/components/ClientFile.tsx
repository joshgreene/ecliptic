"use client";
import { useEffect, useRef, useState } from "react";
import { useLibrary } from "@/lib/library";
import { newId, today, type Reading } from "@/lib/model";

const tidy = (l: Reading[]) => l.filter((r) => r.title.trim() || r.notes.trim());
/** Past readings and the next follow-up. Saves by itself, like the notes. */
export function ClientFile() {
  const { current: c, save } = useLibrary(), [list, setList] = useState<Reading[]>(c.readings ?? []), [date, setDate] = useState(c.followUp?.date ?? ""), [what, setWhat] = useState(c.followUp?.what ?? ""), [gone, setGone] = useState<Reading>();
  const latest = useRef({ c, list, date, what, save }); latest.current = { c, list, date, what, save };
  const flush = () => { const { c, list, date, what, save } = latest.current, readings = tidy(list), followUp = date ? { date, what: what.trim() } : undefined;
    if (JSON.stringify([readings, followUp ?? null]) !== JSON.stringify([c.readings ?? [], c.followUp ?? null])) { const { readings: _, followUp: __, ...rest } = c; save({ ...rest, ...(readings.length ? { readings } : {}), ...(followUp ? { followUp } : {}), updatedAt: Date.now() }); } };
  useEffect(() => { const t = setTimeout(flush, 700); return () => clearTimeout(t); }, [list, date, what]);
  useEffect(() => () => flush(), []);
  const set = (id: string, x: Partial<Reading>) => setList((l) => l.map((r) => r.id === id ? { ...r, ...x } : r)), shown = [...list].sort((a, b) => b.date.localeCompare(a.date));
  return <section className="clientfile">
    <fieldset><legend className="label">Next follow-up</legend><div className="two"><label className="field">Follow up on<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label><label className="field">What about<input value={what} maxLength={300} onChange={(e) => setWhat(e.target.value)} /></label></div>{date && <button className="btn quiet" onClick={() => { setDate(""); setWhat(""); }}>Clear follow-up</button>}</fieldset>
    <div className="head"><h3 className="label">Readings</h3><button className="btn" onClick={() => setList((l) => [{ id: newId(), date: today(), title: "", notes: "" }, ...l])}>Add a reading</button></div>
    {gone && <div className="notice" role="status"><span>Reading deleted.</span><button className="btn quiet" onClick={() => { setList((l) => [...l, gone]); setGone(undefined); }}>Bring it back</button></div>}
    {!list.length && <p className="empty">No readings yet.</p>}
    {shown.map((r) => <article key={r.id} aria-label={`Reading, ${r.date}`}><div className="two"><label className="field">Date<input type="date" value={r.date} onChange={(e) => e.target.value && set(r.id, { date: e.target.value })} /></label><label className="field">Topic<input value={r.title} maxLength={200} onChange={(e) => set(r.id, { title: e.target.value })} /></label></div><label className="field">What was said<textarea rows={6} value={r.notes} maxLength={50000} onChange={(e) => set(r.id, { notes: e.target.value })} /></label><button className="btn quiet" onClick={() => { setGone(r); setList((l) => l.filter((x) => x.id !== r.id)); }}>Delete this reading</button></article>)}
    <p className="caption">Saved as you type. Private to you, unless you add a reading to a client link.</p>
  </section>;
}
