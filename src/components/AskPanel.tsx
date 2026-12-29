"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useJob } from "@/engine/client";
import { useAsk } from "@/lib/ask";
import { useAssistant, useChat, useChats, useGuide, type Assistant, type ChatId } from "@/lib/assistant";
import { blocks, factsIn, type Facts } from "@/lib/citations";
import { chartFacts } from "@/lib/facts";
import { useLibrary } from "@/lib/library";
import { AUTOMATIC, field, lookUp, otherChart, type Answer, type Call } from "@/lib/lookups";
import type { SavedChart } from "@/lib/model";
import { natalPick } from "@/lib/picks";
import { selectionFacts, useRelations } from "@/lib/relations";
import { useSelection } from "@/lib/selection";
import { why } from "@/lib/shared";
import { Picked, useCanAsk } from "./Picked";

type Part = { type: string; text?: string; id?: string; name?: string; input?: unknown; tool_use_id?: string; content?: string };
const PARTS = { meanings: "Meanings", voice: "Voice", method: "Method", examples: "Examples" } as const;
const dollars = (micros: number) => `$${(Math.max(0, micros) / 1e6).toFixed(2)}`;
/** The words before the colon in a fact, such as "Saturn square Moon". */
const label = (fact?: string) => fact?.split(": ")[0];

export function AskPanel() {
  const ask = useAsk(), assistant = useAssistant(), canAsk = useCanAsk(), path = usePathname(), box = useRef<HTMLElement>(null);
  useEffect(() => { document.documentElement.classList.toggle("asking", ask.open); return () => document.documentElement.classList.remove("asking"); }, [ask.open]);
  useEffect(() => { if (ask.open && !matchMedia("(pointer:coarse)").matches) box.current?.querySelector<HTMLElement>("textarea")?.focus(); }, [ask.open]);
  if (!ask.open || path === "/present" || path === "/shared") return null;
  return <aside ref={box} className="ask noprint" aria-label={canAsk ? "Ask" : "Selected"} onKeyDown={(e) => { if (e.key === "Escape") ask.setOpen(false); }}>
    <div className="askhead"><h2 className="heading">{canAsk ? "Ask" : "Selected"}</h2><button className="btn quiet" onClick={() => ask.setOpen(false)}>Close</button></div>
    {assistant && canAsk && assistant.status?.status === "on" ? <Room a={assistant} /> : <Alone>{assistant && canAsk && <Access a={assistant} />}</Alone>}
  </aside>;
}
/** What is chosen and how it fits together, for someone without the chat. */
function Alone({ children }: { children?: ReactNode }) {
  const r = useRelations(), { picks } = useSelection();
  return <><div className="askalone">{picks.length ? <Picked r={r} wide /> : <p className="picks">Nothing is selected. Choose anything on the screen. Hold Shift to choose several, or press and hold on a touch screen.</p>}</div>{children}</>;
}
function Access({ a }: { a: Assistant }) {
  const [problem, setProblem] = useState<string>(), s = a.status!.status;
  return <div className="askbody"><p>Ask about anything on the screen, and get an answer linked to the chart. Answers are written by AI (Claude, made by Anthropic).</p>
    {s === "none" ? <><p>It’s open to a few people for now. Asking for access shows the app’s owner your name and email address.</p><button className="btn primary" onClick={() => a.requestAccess().catch((e) => setProblem(why(e)))}>Ask for access</button></> : <p role="status">{s === "asked" ? "You’ve asked for access. You can start here once it’s switched on." : "The assistant is switched off for your account."}</p>}
    {problem && <p className="formerror" role="alert">{problem}</p>}</div>;
}
function Room({ a }: { a: Assistant }) {
  const { ready, current: c, settings } = useLibrary(), chats = useChats(c.clientId), [picked, setPicked] = useState<{ chart: string; id?: ChatId }>(), [listing, setListing] = useState(false);
  // Each chart opens on its latest chat, unless another one, or a new one, has been chosen.
  const id = picked?.chart === c.clientId ? picked.id : chats?.[0]?.id, { chat, turns, draft } = useChat(id);
  const go = (x?: ChatId) => { setPicked({ chart: c.clientId, id: x }); setListing(false); };
  useEffect(() => setListing(false), [c.clientId]);
  if (!ready || chats === undefined || id && (chat === undefined || turns === undefined)) return <p className="empty">Opening your chats.</p>;
  const s = a.status!, left = s.cents * 10_000 - s.spent;
  return <>
    <div className="asktools"><button className="btn" disabled={!id} onClick={() => go()}>New chat</button>{chats.length > 0 && <button className="btn" aria-expanded={listing} onClick={() => setListing(!listing)}>Earlier chats</button>}<Link className="btn quiet" href="/guide">Guidebook</Link></div>
    {listing ? <ul className="askbody chatlist">{chats.map((x) => <li key={x.id}><button className="linkbtn" onClick={() => go(x.id)}>{x.title}</button><span className="caption">{new Date(x.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}</span><button className="btn quiet" aria-label={`Delete ${x.title}`} onClick={() => { if (x.id === id) setPicked({ chart: c.clientId }); void a.remove(x.id); }}>Delete</button></li>)}</ul>
      : <Chat key={`${c.clientId}${id ?? "new"}`} a={a} chart={c} settings={settings} id={chat ? id : undefined} chat={chat ?? undefined} turns={chat ? turns ?? [] : []} draft={draft} onStart={go} onNew={() => go()} />}
    <p className="caption askfoot">{dollars(left)} of ${(s.cents / 100).toFixed(0)} left this month. Answers are written by AI and can be wrong.</p>
  </>;
}
type RoomProps = { a: Assistant; chart: SavedChart; settings: ReturnType<typeof useLibrary>["settings"]; id?: ChatId; chat?: { state: string; problem?: string; guide: string }; turns: { n: number; role: string; content: string }[]; draft: string; onStart: (id: ChatId) => void; onNew: () => void };
function Chat({ a, chart: c, settings, id, chat, turns, draft, onStart, onNew }: RoomProps) {
  const ask = useAsk(), sel = useSelection(), relations = useRelations(), picks = sel.picks, many = picks.length > 1, path = usePathname(), [text, setText] = useState(""), [notes, setNotes] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string>(), end = useRef<HTMLDivElement>(null);
  const natal = useJob({ kind: "chart", input: c.input, aspects: settings.aspects }), facts = useMemo(() => natal.data && !natal.busy ? chartFacts(natal.data, c.input) : undefined, [natal.data, natal.busy, c.input]);
  const said = useMemo(() => turns.map((t) => ({ ...t, parts: JSON.parse(t.content) as Part[] })), [turns]);
  const known: Facts = useMemo(() => factsIn([chat?.guide ?? "", ...said.filter((t) => t.role === "user").flatMap((t) => t.parts.map((p) => p.text ?? p.content ?? ""))]), [said, chat?.guide]);
  const state = chat?.state ?? "idle", waiting = state === "working" || state === "tools", full = state === "closed", last = said.at(-1);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [turns.length, draft, state]);
  const send = async () => {
    const q = text.trim(); if (!q || !facts || waiting || busy || relations.busy) return; setBusy(true); setProblem(undefined);
    // What they chose and their notes come first, so a long page is what gets cut if there is too much to send.
    const first = [picks.length ? selectionFacts(picks, relations) : "Nothing is chosen on the screen.", ...(notes && c.notes.trim() ? [`[my-notes] The astrologer’s own notes: ${c.notes.replace(/\s+/g, " ").slice(0, 8000)}`] : [])].map((x) => x.length > 11_000 ? x.slice(0, x.lastIndexOf("\n", 11_000)) : x).join("\n");
    const rest = ask.screen.current?.text() ?? `The ${path.slice(1) || "chart"} page. What else it shows isn’t included.`, room = 19_900 - first.length, screen = `${first}\n${rest.length > room ? rest.slice(0, Math.max(0, rest.lastIndexOf("\n", room))) : rest}`;
    try { const to = await a.send({ ...(id ? { chat: id } : {}), clientId: c.clientId, facts, screen, question: q }); setText(""); if (!id) onStart(to); } catch (e) { setProblem(why(e)); }
    setBusy(false);
  };
  /** Shows what an answer points to: on the chart where it’s part of it, or by moving the page to its date. */
  const cite = (code: string) => { const p = natal.data && natalPick(code, natal.data, c.input.zodiac.segments); if (p) sel.only(p); else ask.screen.current?.go?.(code); };
  const act = (p: Promise<unknown>) => { setProblem(undefined); p.catch((e) => setProblem(why(e))); };
  return <>
    <div className="askbody" aria-live="polite" aria-busy={waiting}>
      {!said.length && <div className="askstart"><p>Ask about this chart. Choose anything on the screen first and the question will be about that. Hold Shift to choose several, or press and hold on a touch screen.</p>{(many ? ["How do these work together?", "Where do these pull against each other?", "How would I explain this to a client?"] : picks.length ? ["What does this mean in this chart?", "What else in the chart touches this?"] : ["What stands out most in this chart?", "What matters most in the next three months?"]).map((q) => <button key={q} className="btn" onClick={() => setText(q)}>{q}</button>)}</div>}
      {said.map((t) => t.role === "user" ? t.parts.at(-1)?.type === "text" && <p key={t.n} className="asked"><span className="sr">You asked: </span>{t.parts.at(-1)!.text}</p>
        : <div key={t.n} className="answer">{t.parts.map((p, i) => p.type === "text" ? <Words key={i} text={p.text!} facts={known} onCite={cite} /> : <Looked key={i} call={p as Call} />)}</div>)}
      {state === "working" && (draft ? <div className="answer"><Words text={draft} facts={known} onCite={cite} writing /></div> : <p className="caption">Thinking.</p>)}
      {state === "tools" && last && <Lookups key={last.n} a={a} id={id!} chart={c} settings={settings} calls={last.parts.filter((p) => p.type === "tool_use") as Call[]} facts={known} others={said.flatMap((t) => t.parts).filter((p) => p.type === "tool_result" && /^The person allowed this chart/.test(p.content ?? "")).length} />}
      {chat?.problem && !waiting && <p className="notice"><span>{chat.problem}</span>{state === "failed" && <button className="btn" onClick={() => act(a.retry(id!))}>Try again</button>}{full && <button className="btn" onClick={onNew}>New chat</button>}</p>}
      <div ref={end} />
    </div>
    <Picked r={relations} />
    {!full && <form className="askform" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <label className="field"><span className="sr">Your question</span><textarea rows={3} value={text} maxLength={4000} placeholder="Ask a question" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} /></label>
      {c.notes.trim() && <label className="check"><input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} />Include my notes on this chart</label>}
      {(problem || natal.error) && <p className="formerror" role="alert">{problem ?? natal.error}</p>}
      <div className="actions">{waiting ? <button type="button" className="btn" onClick={() => act(a.stop(id!))}>Stop</button> : <button className="btn primary" disabled={!text.trim() || !facts || busy || relations.busy}>Ask</button>}</div>
      {!said.length && <p className="caption">The chart’s positions are sent to Anthropic, which makes Claude. The name, birth date, time and place are not, so leave them out of your question too.</p>}
    </form>}
  </>;
}
/** An answer, with a button for each fact it rests on. */
function Words({ text, facts, writing, onCite }: { text: string; facts: Facts; writing?: boolean; onCite: (code: string) => void }) {
  const list = blocks(text, facts), [shown, show] = useState<{ at: number; code: string }>();
  return <>{list.map((b, i) => { const body = b.pieces.map((p, k) => "text" in p ? <Bold key={k} text={p.text} /> : p.fact && <button key={k} className="cite" aria-expanded={shown?.at === i && shown.code === p.code} title={p.fact} onClick={() => { show(shown?.at === i && shown.code === p.code ? undefined : { at: i, code: p.code }); onCite(p.code); }}>{label(p.fact)}</button>);
    return <div key={i} className={b.kind === "li" ? "point" : undefined}>{b.kind === "h" ? <h3 className="label">{body}</h3> : <p>{body}{b.bare && !(writing && i === list.length - 1) && <span className="bare" title="This part doesn’t point to anything in the chart or the guidebook">General</span>}</p>}{shown?.at === i && <p className="factline">{facts.get(shown.code)}</p>}</div>; })}</>;
}
const Bold = ({ text }: { text: string }) => <>{text.split(/\*\*(.+?)\*\*/g).map((s, i) => i % 2 ? <b key={i}>{s}</b> : s)}</>;
function Looked({ call }: { call: Call }) {
  const f = (k: string) => field(call, k, 80);
  return <p className="caption">{call.name === "transits" ? `Looked up transits from ${f("from")} to ${f("to")}.` : call.name === "sky_on" ? `Looked up the sky on ${f("date")}.` : call.name === "progressed_on" ? `Looked up progressions for ${f("date")}.` : call.name === "open_chart" ? `Asked to see the chart for ${f("who")}.` : "Suggested a rule for the guidebook."}</p>;
}
/** Which charts have been allowed for a whole chat. It is forgotten when the page is closed. */
const allowed = new Map<string, Map<string, string>>();
const key = (s: string) => s.toLowerCase().trim();
/** Works out what was asked for, and waits for the person where it needs them. Everything goes back together. */
function Lookups({ a, id, chart, settings, calls, others, facts }: { a: Assistant; id: ChatId; chart: SavedChart; settings: RoomProps["settings"]; calls: Call[]; others: number; facts: Facts }) {
  const { charts } = useLibrary(), [done, setDone] = useState<Answer[]>([]), [problem, setProblem] = useState<string>(), started = useRef(false), sent = useRef(false), order = calls.filter((x) => x.name === "open_chart").map((x) => x.id);
  const put = (r: Answer) => setDone((d) => [...d.filter((x) => x.id !== r.id), r]), open = (call: Call, other: SavedChart) => otherChart(call, chart, other, settings, others + 1 + order.indexOf(call.id)).then(put);
  useEffect(() => {
    if (started.current) return; started.current = true;
    for (const call of calls) {
      const other = call.name === "open_chart" ? charts.find((c) => c.clientId === allowed.get(id)?.get(key(field(call, "who", 100)))) : undefined;
      if (other) void open(call, other); else if (call.name === "suggest_rule" ? !field(call, "rule", 6000) || !(field(call, "part", 20) in PARTS) : call.name !== "open_chart") void lookUp(call, chart, settings).then(put);
    }
  });
  const deliver = () => { setProblem(undefined); a.results({ id, results: done }).catch((e) => { setProblem(why(e)); sent.current = false; }); };
  useEffect(() => { if (done.length === calls.length && !sent.current) { sent.current = true; deliver(); } });
  const left = calls.filter((x) => !done.some((d) => d.id === x.id)), cards = left.filter((x) => !AUTOMATIC.includes(x.name));
  return <>{cards.map((x) => x.name === "open_chart" ? <OpenCard key={x.id} call={x} chart={chart} onNo={() => put({ id: x.id, text: "The person chose not to open that chart. Answer without it.", failed: true })} onYes={(o, always) => { if (always) allowed.set(id, (allowed.get(id) ?? new Map()).set(key(field(x, "who", 100)), o.clientId)); void open(x, o); }} /> : x.name === "suggest_rule" ? <RuleCard key={x.id} call={x} chart={chart} facts={facts} onDone={(text) => put({ id: x.id, text })} /> : null)}
    {!cards.length && !problem && <p className="caption">Looking that up.</p>}{problem && <p className="notice error"><span>{problem}</span><button className="btn" onClick={deliver}>Try again</button></p>}</>;
}
function OpenCard({ call, chart, onYes, onNo }: { call: Call; chart: SavedChart; onYes: (c: SavedChart, always: boolean) => void; onNo: () => void }) {
  const { charts } = useLibrary(), others = charts.filter((c) => c.clientId !== chart.clientId), who = field(call, "who", 100), near = others.find((c) => key(c.name) === key(who)) ?? others.find((c) => who && key(c.name).includes(key(who))) ?? others.find((c) => key(who).split(/\s+/).some((w) => w.length > 2 && key(c.name).split(/\s+/).includes(w)));
  const [pick, setPick] = useState(near?.clientId ?? ""), chosen = others.find((c) => c.clientId === pick);
  return <section className="card" aria-label="Open another chart"><h3 className="label">May I see another chart?</h3><p>{field(call, "why", 300)}</p>
    {others.length ? <><label className="field">Chart{!near && who && `, for “${who}”`}<select value={pick} onChange={(e) => setPick(e.target.value)}><option value="" disabled>Choose a chart</option>{others.map((c) => <option key={c.clientId} value={c.clientId}>{c.name}</option>)}</select></label><p className="caption">Its positions are sent, not its name, birth details or notes.</p></> : <p>There are no other charts in your library.</p>}
    <div className="steps">{others.length > 0 && <><button className="btn primary" disabled={!chosen} onClick={() => onYes(chosen!, false)}>Allow once</button><button className="btn" disabled={!chosen} onClick={() => onYes(chosen!, true)}>Allow for this chat</button></>}<button className="btn quiet" onClick={onNo}>Don’t allow</button></div></section>;
}
function RuleCard({ call, chart, facts, onDone }: { call: Call; chart: SavedChart; facts: Facts; onDone: (text: string) => void }) {
  const guide = useGuide(), part = field(call, "part", 20) as keyof typeof PARTS, about = field(call, "about", 120), [rule, setRule] = useState(field(call, "rule", 6000)), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string>();
  const n = /^\[*note-(\d+)\]*$/.exec(field(call, "replaces", 20))?.[1], old = facts.has(`note-${n}`) ? guide?.notes?.find((x) => String(x.number) === n && !x.gone) : undefined;
  const save = async (only: boolean, replace: boolean) => {
    setBusy(true); setProblem(undefined);
    // A rule for one client never takes the place of one that applies to everybody.
    try { const got = await guide!.save({ ...(replace && old ? { id: old.id } : {}), part, about, text: rule, ...(only || replace && old?.clientId ? { clientId: chart.clientId } : {}) }); onDone(`Saved${only ? " for this client only" : ""}${replace ? ", in place of the earlier note" : ""}.\n[note-${got}] ${about ? `${about}: ` : ""}${rule.trim().replace(/\s+/g, " ")}`); } catch (e) { setProblem(why(e)); setBusy(false); }
  };
  return <section className="card" aria-label="Save a rule"><h3 className="label">Save this to your guidebook?</h3><p className="caption">{PARTS[part]}{about && `, ${about}`}</p>
    <label className="field"><span className="sr">Rule</span><textarea rows={4} maxLength={6000} value={rule} onChange={(e) => setRule(e.target.value)} /></label>
    {old && <p className="factline">This disagrees with a note you already have: “{old.text}”</p>}{problem && <p className="formerror" role="alert">{problem}</p>}
    <div className="steps">{old ? <button className="btn primary" disabled={busy || !rule.trim()} onClick={() => void save(false, true)}>Use the new one</button> : <button className="btn primary" disabled={busy || !rule.trim()} onClick={() => void save(false, false)}>Save for every chart</button>}<button className="btn" disabled={busy || !rule.trim()} onClick={() => void save(true, false)}>Only this client</button><button className="btn quiet" disabled={busy} onClick={() => onDone(old ? "Not saved. The person kept the earlier note." : "Not saved. The person chose not to keep this as a rule.")}>{old ? "Keep the old one" : "Don’t save"}</button></div></section>;
}
