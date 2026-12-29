"use client";
import { useState } from "react";
import { useLibrary } from "@/lib/library";
import { useShared, why } from "@/lib/shared";
import { Dialog } from "./Dialog";
import { when } from "./Provenance";

/** 24 random bytes, which can't be guessed. */
const code = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, "-").replace(/\//g, "_");
const linkTo = (token: string) => `${location.origin}/shared#${token}`;
export function ShareLink({ onClose }: { onClose: () => void }) {
  const { current: c, account } = useLibrary(), shared = useShared(), link = shared?.links?.find((l) => l.clientId === c.clientId), saved = shared?.canShare && shared.links !== undefined;
  return <Dialog title="Client link" onClose={onClose}>{!saved ? <><p>{shared?.canShare ? "Opening your links." : "Sign in to make a private link to this chart."}</p><div className="actions">{!shared?.canShare && <button className="btn primary" onClick={() => { onClose(); account.signIn(); }}>Sign in</button>}<button className="btn quiet" onClick={onClose}>Close</button></div></> : <Form key={link?.token ?? "new"} link={link} onClose={onClose} />}</Dialog>;
}
function Form({ link, onClose }: { link?: { token: string; title: string; words: string; readings: string[]; updatedAt: number }; onClose: () => void }) {
  const { current: c } = useLibrary(), shared = useShared()!, readings = [...(c.readings ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const [title, setTitle] = useState(link?.title ?? c.name), [words, setWords] = useState(link?.words ?? ""), [picked, setPicked] = useState<string[]>(link?.readings ?? []), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string>(), [said, setSaid] = useState("");
  const act = async (f: () => Promise<unknown>, done: string) => { setBusy(true); setProblem(undefined); setSaid(""); try { await f(); setSaid(done); } catch (e) { setProblem(why(e)); } setBusy(false); };
  const send = () => act(() => shared.saveLink({ clientId: c.clientId, token: link?.token ?? code(), title, words, readings: picked.filter((id) => readings.some((r) => r.id === id)) }), "The page is up to date.");
  return <div className="shareform">
    <p>Anyone with the link can open the page without signing in. It shows the chart, the birth details ({when(c)}, {c.place}) and only what you add below. Your notes and tags stay private.</p>
    {link && <><label className="field">Link<input readOnly value={linkTo(link.token)} onFocus={(e) => e.target.select()} /></label><div className="steps"><button className="btn primary" onClick={() => void act(() => navigator.clipboard.writeText(linkTo(link.token)), "Link copied.")}>Copy link</button><a className="btn" href={linkTo(link.token)} target="_blank" rel="noreferrer">Open page</a></div></>}
    <label className="field">Name on the page<input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /></label>
    <label className="field">Message to the client<textarea rows={6} value={words} maxLength={20000} onChange={(e) => setWords(e.target.value)} /></label>
    {readings.length > 0 && <fieldset><legend className="label">Readings to include</legend>{readings.map((r) => <label key={r.id} className="check"><input type="checkbox" checked={picked.includes(r.id)} onChange={() => setPicked((l) => l.includes(r.id) ? l.filter((x) => x !== r.id) : [...l, r.id])} />{r.date}{r.title && `, ${r.title}`}</label>)}</fieldset>}
    <p className="caption">{link ? "Later changes to the chart or the readings don’t reach the client until you update the page." : "The page is a copy of the chart as it is now."}</p>
    {problem && <p className="formerror" role="alert">{problem}</p>}<p role="status">{said}</p>
    <div className="actions"><button className={link ? "btn" : "btn primary"} disabled={busy || !title.trim()} onClick={() => void send()}>{link ? "Update the page" : "Make the link"}</button>{link && <button className="btn" disabled={busy} onClick={() => void act(() => shared.stopLink(c.clientId), "")}>Switch off this link</button>}<button className="btn quiet" onClick={onClose}>Close</button></div>
  </div>;
}
