"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useJob } from "@/engine/client";
import type { ChartInput, PointId } from "@/engine/types";
import { ZODIACS } from "@/engine/zodiac";
import { savePng } from "@/lib/export";
import { useLibrary } from "@/lib/library";
import { EXTRA } from "@/engine/chart";
import { HOUSES, POINT } from "@/lib/names";
import { useShared } from "@/lib/shared";
import { useAsk, useScreen } from "@/lib/ask";
import { ChartForm } from "./ChartForm";
import { ClientFile } from "./ClientFile";
import { Lots } from "./Lots";
import { ShareLink } from "./ShareLink";
import { Provenance, when } from "./Provenance";
import { AspectGrid, Aspects, Declination, PointMark, Positions, Stars } from "./Tables";
import { Sheet } from "./Sheet";
import { Wheel } from "./Wheel";

const VIEWS = ["Positions", "Aspects", "Grid", "Declination", "Stars", "Lots", "Notes", "Readings"] as const;
export function ChartPage() {
  const { ready, current: c, settings, save, saveSettings } = useLibrary(), extra = settings.aspects.bodies ?? [], shared = useShared(), router = useRouter();
  const [view, setView] = useState<(typeof VIEWS)[number]>("Positions"), [selected, select] = useState<PointId>(), [editing, setEditing] = useState(false), [sharing, setSharing] = useState(false), [problem, setProblem] = useState<string>();
  const { data, error } = useJob(ready ? { kind: "chart", input: c.input, aspects: settings.aspects } : null);
  const ask = useAsk(), [asked, setAsked] = useState<string>(), choose = (p?: PointId) => { select(p); setAsked(undefined); }, onAsk = ask.open ? (code: string) => { select(undefined); setAsked(code); } : undefined;
  useEffect(() => { select(undefined); setAsked(undefined); }, [c.clientId]);
  useScreen(data ? { text: () => `The chart page, with the ${view} list open.`, selected: asked ?? selected, pick: (code) => { const p = code.split("-").find((x) => data.points.some((q) => q.id === x)); if (!/[:@]/.test(code) && p) choose(p as PointId); } } : null);
  const segs = c.input.zodiac.segments, all = [...ZODIACS, ...settings.zodiacs], newest = all.find((z) => z.id === c.input.zodiac.id);
  const set = (input: Partial<ChartInput>) => save({ ...c, input: { ...c.input, ...input }, updatedAt: Date.now() });
  if (!ready) return <p className="empty">Opening your charts.</p>;
  const image = (id: string, name: string, size: number, margin: number) => { const svg = document.querySelector<SVGSVGElement>(id); if (svg) savePng(svg, name, size, margin).catch(() => setProblem("The image could not be saved. Try Print or save PDF.")); };
  return <div className="page chartpage">
    <div className="head noprint"><div><h1 className="title">{c.name}</h1><p>{when(c)}, {c.place}</p></div>
      <div className="tools noprint"><button className="btn" onClick={() => setEditing(true)}>Edit</button><Link className="btn" href="/present">Present</Link><Link className="btn" href="/adjust">Adjust time</Link><Link className="btn" href="/compare">Compare zodiacs</Link><button className="btn dl" onClick={() => window.print()}>Print or save PDF</button>
        <button className="btn dl" disabled={!data} onClick={() => image("#sheet", c.name, 2480, 0.035)}>Save page as image</button><button className="btn dl" disabled={!data} onClick={() => image("#natal", `${c.name}, wheel`, 2000, 0)}>Save wheel only</button>{shared && <button className="btn" onClick={() => setSharing(true)}>Client link</button>}</div></div>
    {data && <div className="sheetbox"><Sheet chart={c} data={data} segments={segs} /></div>}
    <div className="options noprint">
      <label className="field">Zodiac<select value={c.input.zodiac.id} onChange={(e) => e.target.value === "more" ? router.push("/zodiacs") : set({ zodiac: all.find((z) => z.id === e.target.value)! })}>
        {!newest && <option value={c.input.zodiac.id}>{c.input.zodiac.name}</option>}{settings.zodiacs.length > 0 && <optgroup label="Yours">{settings.zodiacs.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</optgroup>}<optgroup label="Built in">{ZODIACS.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</optgroup>{shared && <option value="more">Find more in the library</option>}</select></label>
      <label className="field">Houses<select disabled={c.input.unknownTime} value={c.input.houses} onChange={(e) => set({ houses: e.target.value as ChartInput["houses"] })}>{Object.entries(HOUSES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="field">Seen from<select value={c.input.observer} onChange={(e) => set({ observer: e.target.value as ChartInput["observer"] })}><option value="topocentric">The birthplace</option><option value="geocentric">The Earth’s center</option></select></label>
      <label className="field">Nodes<select value={c.input.nodes} onChange={(e) => set({ nodes: e.target.value as ChartInput["nodes"] })}><option value="true">True</option><option value="mean">Mean</option></select></label>
    </div>
    <details className="filters noprint"><summary>Asteroids and fixed stars</summary><fieldset><legend className="sr">Extra points</legend>{EXTRA.map((b) => <label key={b} className="check"><input type="checkbox" checked={extra.includes(b)} onChange={() => saveSettings({ ...settings, aspects: { ...settings.aspects, bodies: EXTRA.filter((x) => x === b ? !extra.includes(b) : extra.includes(x)) } })} /><PointMark id={b} />{POINT[b]}</label>)}
      <label className="check"><input type="checkbox" checked={!!settings.aspects.stars} onChange={() => saveSettings({ ...settings, aspects: { ...settings.aspects, stars: !settings.aspects.stars } })} /><PointMark id="regulus" />Fixed stars</label></fieldset><p className="caption">These apply to every chart, and to the timeline too.</p></details>
    {newest && newest.version > c.input.zodiac.version && <div className="notice noprint"><span>This chart uses version {c.input.zodiac.version} of its zodiac. Version {newest.version} is available.</span><button className="btn" onClick={() => set({ zodiac: newest })}>Use version {newest.version}</button></div>}
    {(error || problem) && <p className="notice error" role="alert">{error ?? problem}</p>}
    {c.input.unknownTime && <p className="notice noprint">The birth time isn’t known. Positions are for midday, houses and angles are left out, and only aspects that hold all day are shown.</p>}
    {data?.housesFellBack && <p className="notice noprint">{HOUSES[c.input.houses]} houses can’t be drawn this close to the pole, so Porphyry houses are shown.</p>}
    {data ? <div className="split noprint">
      <div className="wheelbox"><Wheel id="natal" chart={data} segments={segs} title={c.name} selected={selected} onSelect={choose} onAsk={onAsk} asked={asked} /></div>
      <div className="side">
        <div className="tabs noprint" role="tablist">{VIEWS.filter((v) => v !== "Stars" || data.stars).map((v) => <button key={v} role="tab" aria-selected={v === view} onClick={() => setView(v)}>{v === "Lots" ? "Lots and dignities" : v}</button>)}</div>
        {view === "Positions" && <section><Positions chart={data} segments={segs} selected={selected} onSelect={choose} /></section>}
        {view === "Aspects" && <section><Aspects chart={data} selected={selected} onAsk={onAsk} asked={asked} /></section>}
        {view === "Declination" && <section><Declination chart={data} selected={selected} /></section>}
        {view === "Stars" && data.stars && <section><Stars chart={data} segments={segs} /></section>}
        {view === "Lots" && <Lots chart={data} segments={segs} />}
        {view === "Readings" && <ClientFile key={c.clientId} />}
        {view === "Notes" && <Notes key={c.clientId} />}
        {view === "Grid" && <section className="gridbox"><AspectGrid chart={data} /></section>}
      </div></div> : !error && <p className="empty">Working out the chart.</p>}
    <div className="noprint"><Provenance chart={c} /></div>
    {sharing && <ShareLink onClose={() => setSharing(false)} />}
    {editing && <ChartForm chart={c} onClose={() => setEditing(false)} />}
  </div>;
}
/** Saves by itself a moment after typing stops, and on leaving. */
function Notes() {
  const { current: c, save } = useLibrary(), [notes, setNotes] = useState(c.notes), [tags, setTags] = useState(c.tags.join(", "));
  const latest = useRef({ c, notes, tags, save }); latest.current = { c, notes, tags, save };
  const flush = () => { const { c, notes, tags, save } = latest.current, list = [...new Set(tags.split(",").map((t) => t.trim()).filter(Boolean))]; if (notes !== c.notes || list.join() !== c.tags.join()) save({ ...c, notes, tags: list, updatedAt: Date.now() }); };
  useEffect(() => { const t = setTimeout(flush, 700); return () => clearTimeout(t); }, [notes, tags]);
  useEffect(() => () => flush(), []);
  return <section className="noprint"><label className="field">Tags, separated by commas<input value={tags} onChange={(e) => setTags(e.target.value)} /></label><label className="field">Notes<textarea rows={14} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={100000} /></label><p className="caption">Saved as you type.</p></section>;
}
