"use client";
import Link from "next/link";
import { useState } from "react";
import type { Zodiac } from "@/engine/types";
import { DEFAULT_ASPECTS } from "@/engine/aspects";
import { ZODIACS, checkSegments, widthOf } from "@/engine/zodiac";
import { useLibrary } from "@/lib/library";
import { useAssistant } from "@/lib/assistant";
import { adopted, useShared, why } from "@/lib/shared";
import { firstZodiac, newId } from "@/lib/model";
import { cap } from "@/lib/names";
import { Dialog } from "./Dialog";
import { Glyph } from "./Glyph";

const same = (a: Zodiac, b: Zodiac) => JSON.stringify([a.segments, a.fiducial]) === JSON.stringify([b.segments, b.fiducial]);
function ZodiacEditor({ zodiac, onClose }: { zodiac: Zodiac; onClose: () => void }) {
  const { settings, saveSettings } = useLibrary(), shared = useShared(), entry = shared?.entries?.find((e) => e.mine && e.zodiac.id === zodiac.id), old = settings.zodiacs.find((z) => z.id === zodiac.id);
  const [name, setName] = useState(zodiac.name), [starts, setStarts] = useState(zodiac.segments.map((s) => String(s.start))), [at, setAt] = useState(zodiac.fiducial.kind === "star" ? String(zodiac.fiducial.at) : "");
  // New zodiacs are shared unless you say otherwise. One made earlier stays as it is.
  const canShare = !!shared?.entries && shared.canShare, [open, setOpen] = useState(old ? !!entry : true), [note, setNote] = useState(zodiac.note ?? ""), [by, setBy] = useState(entry?.by ?? ""), [busy, setBusy] = useState(false), [failed, setFailed] = useState<string>();
  const segments = zodiac.segments.map((s, i) => ({ ...s, start: starts[i].trim() === "" ? NaN : Number(starts[i]) }));
  const star = zodiac.fiducial.kind === "star", wrong = !name.trim() ? "Give the zodiac a name." : star && (at.trim() === "" || !Number.isFinite(+at)) ? "Enter the star’s position in degrees." : checkSegments(segments);
  const save = async () => {
    const next: Zodiac = { ...(note.trim() ? { note: note.trim() } : {}), id: zodiac.id, name: name.trim(), version: zodiac.version, segments, fiducial: zodiac.fiducial.kind === "star" ? { ...zodiac.fiducial, at: +at } : zodiac.fiducial };
    if (old && !same(old, next)) next.version = old.version + 1;
    if (canShare && (open || entry)) {
      setBusy(true); setFailed(undefined);
      try { await (open ? shared!.publish(next, by) : shared!.unpublish(next.id)); } catch (e) { setBusy(false); return setFailed(`Nothing was saved. ${why(e)}`); }
    }
    saveSettings({ ...settings, zodiacs: old ? settings.zodiacs.map((z) => z.id === next.id ? next : z) : [...settings.zodiacs, next] }); onClose();
  };
  return <Dialog title={old ? "Edit zodiac" : "New zodiac"} onClose={onClose}><form noValidate onSubmit={(e) => { e.preventDefault(); if (!wrong && !busy) void save(); }}>
    <label className="field">Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></label>
    {star && <label className="field">Beta Arietis sits at this many degrees of Aries<input inputMode="decimal" value={at} onChange={(e) => setAt(e.target.value)} /></label>}
    <table className="table"><thead><tr><th>Sign</th><th>Starts at, in degrees</th><th className="n">Width</th></tr></thead><tbody>{segments.map((s, i) => <tr key={s.sign}><td><span className="named"><Glyph id={s.sign} />{cap(s.sign)}</span></td><td><input className="short" inputMode="decimal" aria-label={`${cap(s.sign)} starts at`} value={starts[i]} onChange={(e) => setStarts(starts.map((x, k) => k === i ? e.target.value : x))} /></td><td className="n">{wrong ? "" : `${widthOf(segments, i).toFixed(2)}°`}</td></tr>)}</tbody></table>
    <label className="field">Description, if you like<textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></label>
    {canShare ? <><label className="check"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />Share in the public library</label>
      <p className="caption">{open ? "Anyone can see and use this zodiac, including people who aren’t signed in. Your charts stay private." : "Only you can see this zodiac."}</p>
      {open && <label className="field">Your name in the library, if you like<input value={by} onChange={(e) => setBy(e.target.value)} maxLength={60} autoComplete="off" /></label>}</>
      : shared && !shared.canShare && <p className="caption">This zodiac stays in this browser. Sign in first if you want to share it in the public library.</p>}
    {(wrong || failed) && <p className="formerror" role="alert">{wrong ?? failed}</p>}
    <div className="actions"><button className="btn primary" disabled={!!wrong || busy}>{busy ? "Saving" : "Save zodiac"}</button><button type="button" className="btn quiet" onClick={onClose}>Cancel</button></div>
    <p className="caption">Charts you have already saved keep the version they were made with. Each one will offer the new version when you open it.</p>
  </form></Dialog>;
}
export function SettingsPage() {
  const { ready, settings, saveSettings, account, erase } = useLibrary(), shared = useShared(), assistant = useAssistant(), start = firstZodiac(settings).id, [edit, setEdit] = useState<Zodiac>(), [sure, setSure] = useState(false), [said, setSaid] = useState<string>();
  if (!ready) return <p className="empty">Opening your settings.</p>;
  const a = settings.aspects, copy = (z: Zodiac): Zodiac => ({ ...structuredClone(z), id: newId(), name: `${z.name}, my version`, version: 1, note: undefined });
  return <div className="page narrow">
    <h1 className="title">Settings</h1>
    <section><h2 className="heading">Zodiacs</h2><p>A zodiac is a starting point and a list of where each sign begins. Copy one to change it.</p>
      {shared && <p><Link className="btn" href="/zodiacs">Browse the zodiac library</Link></p>}
      <table className="table ztable"><tbody>{[...ZODIACS, ...settings.zodiacs].map((z) => { const own = settings.zodiacs.includes(z); return <tr key={z.id}><td className="wrap"><b>{z.name}</b>{own && `, version ${z.version}`}{shared?.entries?.some((e) => e.mine && e.zodiac.id === z.id) && ", shared"}{adopted(z) && ", from the library"}{z.note && <span className="near">{z.note}</span>}</td><td className="n">{z.id === start ? <span className="caption">New charts use this</span> : <button className="btn quiet" onClick={() => saveSettings({ ...settings, newCharts: z.id })}>Use for new charts</button>}{own && !adopted(z) && <button className="btn quiet" onClick={() => setEdit(z)}>Edit</button>}<button className="btn quiet" onClick={() => setEdit(copy(z))}>Copy</button>{own && <button className="btn quiet" onClick={() => { if (shared?.entries?.some((e) => e.mine && e.zodiac.id === z.id)) shared.unpublish(z.id).catch((e) => setSaid(`${z.name} is still in the public library. ${why(e)}`)); saveSettings({ ...settings, zodiacs: settings.zodiacs.filter((x) => x.id !== z.id) }); }}>Remove</button>}</td></tr>; })}</tbody></table></section>
    <section><h2 className="heading">Aspects</h2>
      <table className="table"><thead><tr><th>Aspect</th><th className="n">Angle</th><th>Orb, in degrees</th></tr></thead><tbody>{a.rules.map((r, i) => <tr key={r.id}><td><label className="check"><input type="checkbox" checked={r.on} onChange={(e) => saveSettings({ ...settings, aspects: { ...a, rules: a.rules.map((x, k) => k === i ? { ...x, on: e.target.checked } : x) } })} /><Glyph id={r.id} size={20} />{cap(r.id)}</label></td><td className="n">{r.angle}°</td><td><Orb label={`${cap(r.id)} orb`} value={r.orb} onChange={(orb) => saveSettings({ ...settings, aspects: { ...a, rules: a.rules.map((x, k) => k === i ? { ...x, orb } : x) } })} /></td></tr>)}
        <tr><td>Widest orb for the nodes</td><td /><td><Orb label="Widest orb for the nodes" value={a.nodeOrb} onChange={(nodeOrb) => saveSettings({ ...settings, aspects: { ...a, nodeOrb } })} /></td></tr>
        <tr><td>Parallels in declination</td><td /><td><Orb label="Orb for parallels" value={a.declinationOrb} onChange={(declinationOrb) => saveSettings({ ...settings, aspects: { ...a, declinationOrb } })} /></td></tr></tbody></table>
      <button className="btn" onClick={() => saveSettings({ ...settings, aspects: DEFAULT_ASPECTS })}>Use the original orbs</button></section>
    {assistant?.status && (assistant.status.admin || assistant.status.status === "on") && <section><h2 className="heading">Assistant</h2><p>Your guidebook holds your own meanings, voice and method for the assistant to follow.</p><div className="steps"><Link className="btn" href="/guide">Open the guidebook</Link>{assistant.status.admin && <Link className="btn" href="/admin">Admin</Link>}</div></section>}
    <section><h2 className="heading">Your data</h2><p>{account.state === "in" ? `Signed in as ${account.label}. ` : ""}You can download everything from the Library.</p>
      {account.state === "in" && <button className="btn" onClick={account.signOut}>Sign out</button>}
      {!sure ? <button className="btn" onClick={() => setSure(true)}>Delete all my data</button> : <div className="notice error"><span>This deletes every chart, note, setting and shared zodiac now. It can’t be undone.{account.state === "in" && " To close the account as well, use Account afterwards."}</span><button className="btn" disabled={account.state === "offline"} onClick={() => erase().then(() => { setSure(false); setSaid("Everything has been deleted."); }, () => setSaid("Your data could not be deleted. Try again."))}>Delete everything</button><button className="btn quiet" onClick={() => setSure(false)}>Keep it</button></div>}
      {said && <p role="status">{said}</p>}</section>
    <section><h2 className="heading">About</h2><p className="caption">Calculations by the Swiss Ephemeris, copyright Astrodienst AG. Places from <a href="https://www.geonames.org">GeoNames</a>, used under a Creative Commons Attribution license. Stars and constellation figures from <a href="https://github.com/ofrohn/d3-celestial">d3-celestial</a>, copyright Olaf Frohn, and the map from <a href="https://www.naturalearthdata.com">Natural Earth</a>. This program is free software under the GNU Affero General Public License, version 3 or later.{process.env.NEXT_PUBLIC_SOURCE_URL && <> <a href={process.env.NEXT_PUBLIC_SOURCE_URL}>Get the source code</a>.</>}</p></section>
    {edit && <ZodiacEditor zodiac={edit} onClose={() => setEdit(undefined)} />}
  </div>;
}
function Orb({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const [text, setText] = useState<string>(), n = Number(text), bad = text !== undefined && (text.trim() === "" || !(n >= 0 && n <= 15));
  return <input className="short" inputMode="decimal" aria-label={label} aria-invalid={bad} title={bad ? "Enter 0 to 15" : undefined} value={text ?? String(value)} onChange={(e) => setText(e.target.value)} onBlur={() => { if (text !== undefined && !bad && n !== value) onChange(n); setText(undefined); }} />;
}
