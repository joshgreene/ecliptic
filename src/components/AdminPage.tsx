"use client";
import { useState } from "react";
import { useAdmin, useAssistant, type Overview } from "@/lib/assistant";
import { why } from "@/lib/shared";

const dollars = (micros: number) => `$${(micros / 1e6).toFixed(2)}`;
export function AdminPage() {
  const a = useAssistant(), admin = useAdmin(!!a?.status?.admin), [problem, setProblem] = useState<string>();
  if (a && !a.status) return <p className="empty">Opening.</p>;
  if (!admin || !a?.status?.admin) return <div className="page narrow"><h1 className="title">Admin</h1><p>This page is for the app’s owner. Sign in with that account to open it.</p></div>;
  const o = admin.overview; if (!o) return <p className="empty">Opening.</p>;
  const act = (p: Promise<unknown>) => { setProblem(undefined); p.catch((e) => setProblem(why(e))); }, app = (x: Partial<Overview["app"]>) => act(admin.setApp({ ...o.app, ...x })), order = { asked: 0, on: 1, off: 2 };
  return <div className="page narrow">
    <div><h1 className="title">Admin</h1><p>Limits and access for the whole app. Nobody’s charts, chats or guidebooks can be seen from here.</p></div>
    {problem && <p className="notice error" role="alert">{problem}</p>}
    {!o.ready && <p className="notice">The assistant has no key for the AI service yet, so it can’t answer. The key goes in the Convex settings, never here.</p>}
    <section aria-label="Assistant"><h2 className="heading">Assistant</h2>
      <label className="check"><input type="checkbox" checked={o.app.aiOn} onChange={(e) => app({ aiOn: e.target.checked })} />Switched on for everyone with access</label>
      <p><b>{dollars(o.micros)}</b> of ${(o.app.ceiling / 100).toFixed(0)} used this month, on {o.questions} question{o.questions === 1 ? "" : "s"}.</p>
      <div className="options"><Money label="Limit for the whole app, a month" cents={o.app.ceiling} onSave={(ceiling) => app({ ceiling })} /><label className="field">Model for new chats<select value={o.app.model} onChange={(e) => app({ model: e.target.value as Overview["app"]["model"] })}><option value="claude-opus-5-6">Claude Opus 5.6</option><option value="claude-sonnet-5-6">Claude Sonnet 5.6, half the price</option></select></label></div>
      <p className="caption">These are the app’s own counts, by calendar month in UTC. The bill comes from Anthropic, where you can set a second limit.</p></section>
    <section aria-label="People"><h2 className="heading">People</h2>
      {o.people.length ? <ul className="notes">{[...o.people].sort((x, y) => order[x.status] - order[y.status]).map((p) => <li key={p.id}><b>{p.name || p.email || "Someone whose account was erased"}</b>{p.name && p.email && <span className="caption">{p.email}</span>}<p>{p.status === "asked" ? "Has asked for access." : p.status === "off" ? "Access is off." : `${dollars(p.micros)} used this month, on ${p.questions} question${p.questions === 1 ? "" : "s"}.`}</p>
        <div className="options"><Money label="Monthly limit" cents={p.cents} onSave={(cents) => act(admin.setPerson({ id: p.id, on: p.status === "on", cents }))} /><button className={p.status === "on" ? "btn" : "btn primary"} onClick={() => act(admin.setPerson({ id: p.id, on: p.status !== "on", cents: p.cents }))}>{p.status === "on" ? "Switch off" : "Give access"}</button></div></li>)}</ul> : <p className="empty">Nobody has asked for access yet.</p>}</section>
    <section aria-label="Reported zodiacs"><h2 className="heading">Reported zodiacs</h2>
      {o.zodiacs.length ? <ul className="notes">{o.zodiacs.map((z) => <li key={z.id}><b>{z.name}</b>{z.note && <p>{z.note}</p>}<p className="caption">{z.by ? `By ${z.by}. ` : ""}{z.reports} report{z.reports === 1 ? "" : "s"}. {z.hidden ? "Out of the library." : "Still in the library."}</p><div className="steps"><button className="btn" onClick={() => act(admin.settle({ id: z.id, hidden: false }))}>{z.hidden ? "Put it back" : "Keep it"}</button>{!z.hidden && <button className="btn" onClick={() => act(admin.settle({ id: z.id, hidden: true }))}>Take it out</button>}</div></li>)}</ul> : <p className="empty">No reports to look at.</p>}</section>
    {o.months.length > 1 && <section aria-label="Earlier months"><h2 className="heading">By month</h2><table className="table"><thead><tr><th>Month</th><th className="n">Questions</th><th className="n">Cost</th></tr></thead><tbody>{o.months.map((m) => <tr key={m.month}><td>{m.month}</td><td className="n">{m.questions}</td><td className="n">{dollars(m.micros)}</td></tr>)}</tbody></table></section>}
  </div>;
}
function Money({ label, cents, onSave }: { label: string; cents: number; onSave: (cents: number) => void }) {
  const [text, setText] = useState<string>(), n = Number(text), bad = text !== undefined && (!text.trim() || !(n >= 0 && n <= 1000));
  return <form className="money" onSubmit={(e) => { e.preventDefault(); if (text !== undefined && !bad) { onSave(Math.round(n * 100)); setText(undefined); } }}><label className="field">{label}, in dollars<input className="short" inputMode="decimal" aria-invalid={bad} value={text ?? String(cents / 100)} onChange={(e) => setText(e.target.value)} /></label>{text !== undefined && <button className="btn" disabled={bad}>Save</button>}</form>;
}
