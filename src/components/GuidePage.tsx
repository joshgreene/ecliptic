"use client";
import { useState } from "react";
import { useGuide, type Note } from "@/lib/assistant";
import { useLibrary } from "@/lib/library";
import { why } from "@/lib/shared";
import { Dialog } from "./Dialog";

type Part = Note["part"];
const PARTS: [Part, string, string][] = [["meanings", "Meanings", "What signs, planets, houses and aspects mean to you. Ophiuchus belongs here."], ["voice", "Voice", "How answers should sound, and words to use or avoid."], ["method", "Method", "What you look at first, and what you give most weight."], ["examples", "Examples", "Short passages you’ve written that sound right. Leave out names."]];
type Draft = { id?: Note["id"]; part: Part; about: string; text: string; clientId?: string };
export function GuidePage() {
  const guide = useGuide(), { account, charts, current } = useLibrary(), [edit, setEdit] = useState<Draft>(), [past, setPast] = useState<Note["id"]>(), [problem, setProblem] = useState<string>();
  if (!guide) return <div className="page narrow"><h1 className="title">Guidebook</h1><section><p>Sign in to open your guidebook.</p>{account.state === "out" && <button className="btn primary" onClick={account.signIn}>Sign in</button>}</section></div>;
  if (!guide.notes) return <p className="empty">Opening your guidebook.</p>;
  const act = (p: Promise<unknown>) => { setProblem(undefined); p.catch((e) => setProblem(why(e))); }, live = guide.notes.filter((n) => !n.gone), gone = guide.notes.filter((n) => n.gone), whose = (n: Note) => n.clientId && (charts.find((c) => c.clientId === n.clientId)?.name ?? "a deleted chart"), old = guide.notes.find((n) => n.id === past);
  return <div className="page narrow">
    <div><h1 className="title">Guidebook</h1><p>Your own way of reading charts. The assistant follows this before general astrology, and shows which note it used. Only you can see it. A change applies from the next chat you start.</p></div>
    {problem && <p className="notice error" role="alert">{problem}</p>}
    {PARTS.map(([part, name, hint]) => <section key={part} aria-label={name}><h2 className="heading">{name}</h2><p className="caption">{hint}</p>
      <ul className="notes">{live.filter((n) => n.part === part).map((n) => <li key={n.id}>{n.about && <b>{n.about}</b>}<p className="notetext">{n.text}</p>{n.clientId && <p className="caption">Only for {whose(n)}</p>}
        <div className="steps"><button className="btn quiet" onClick={() => setEdit({ id: n.id, part: n.part, about: n.about, text: n.text, clientId: n.clientId })}>Edit</button>{n.was.length > 0 && <button className="btn quiet" onClick={() => setPast(n.id)}>Earlier versions</button>}<button className="btn quiet" onClick={() => act(guide.setGone(n.id, true))}>Delete</button></div></li>)}</ul>
      <button className="btn" onClick={() => setEdit({ part, about: "", text: "" })}>Add to {name.toLowerCase()}</button></section>)}
    {gone.length > 0 && <section aria-label="Deleted"><h2 className="heading">Deleted</h2><ul className="notes">{gone.map((n) => <li key={n.id}>{n.about && <b>{n.about}</b>}<p className="notetext">{n.text}</p><button className="btn quiet" onClick={() => act(guide.setGone(n.id, false))}>Put back</button></li>)}</ul></section>}
    {edit && <Editor draft={edit} here={current} onSave={guide.save} onClose={() => setEdit(undefined)} />}
    {old && <Dialog title="Earlier versions" onClose={() => setPast(undefined)}><ul className="notes">{old.was.map((w, i) => <li key={i}><p className="caption">Until {new Date(old.was[i - 1]?.at ?? old.updatedAt).toLocaleDateString("en-GB", { dateStyle: "long" })}</p>{w.about && <b>{w.about}</b>}<p className="notetext">{w.text}</p><button className="btn quiet" onClick={() => { act(guide.save({ id: old.id, part: w.part, about: w.about, text: w.text, clientId: old.clientId })); setPast(undefined); }}>Use this version</button></li>)}</ul><div className="actions"><button className="btn" onClick={() => setPast(undefined)}>Close</button></div></Dialog>}
  </div>;
}
function Editor({ draft, here, onSave, onClose }: { draft: Draft; here: { clientId: string; name: string }; onSave: (d: Draft) => Promise<unknown>; onClose: () => void }) {
  const [d, set] = useState(draft), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string>(), only = draft.clientId ?? here.clientId;
  const save = async () => { setBusy(true); try { await onSave(d); onClose(); } catch (e) { setProblem(why(e)); setBusy(false); } };
  return <Dialog title={draft.id ? "Edit note" : "New note"} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); if (d.text.trim() && !busy) void save(); }}>
    <label className="field">Part<select value={d.part} onChange={(e) => set({ ...d, part: e.target.value as Part })}>{PARTS.map(([p, name]) => <option key={p} value={p}>{name}</option>)}</select></label>
    <label className="field">What it’s about, if you like<input value={d.about} maxLength={120} placeholder="Moon in Ophiuchus" onChange={(e) => set({ ...d, about: e.target.value })} /></label>
    <label className="field">Note<textarea rows={7} value={d.text} maxLength={6000} onChange={(e) => set({ ...d, text: e.target.value })} /></label>
    <label className="check"><input type="checkbox" checked={!!d.clientId} onChange={(e) => set({ ...d, clientId: e.target.checked ? only : undefined })} />Only for {only === here.clientId ? here.name : "the client it was saved for"}</label>
    {problem && <p className="formerror" role="alert">{problem}</p>}
    <div className="actions"><button className="btn primary" disabled={busy || !d.text.trim()}>Save note</button><button type="button" className="btn quiet" onClick={onClose}>Cancel</button></div></form></Dialog>;
}
