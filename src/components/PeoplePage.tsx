"use client";
import { useEffect, useState } from "react";
import { useJob } from "@/engine/client";
import type { Chart } from "@/engine/types";
import { useLibrary } from "@/lib/library";
import type { Pair } from "@/engine/timing";
import { SAMPLE } from "@/lib/model";
import { BIRTH, pointPick, type Whose } from "@/lib/picks";
import { useSelection } from "@/lib/selection";
import { Provenance, when } from "./Provenance";
import { Between, Positions } from "./Tables";
import { moment } from "./Timeline";
import { Wheel } from "./Wheel";

// The other person is never named here, because what is picked can be sent to the assistant.
const OTHER: Whose = { ns: "other:", who: "Second person’s " }, COMPOSITE: Whose = { ns: "composite:", who: "Composite " }, DAVISON: Whose = { ns: "davison:", who: "Davison " };
const VIEWS = ["Together", "Side by side", "Composite", "Davison"] as const;
export function PeoplePage() {
  const { ready, charts, current: c, settings, open } = useLibrary(), [other, setOther] = useState<string>(), [view, setView] = useState<(typeof VIEWS)[number]>("Together"), sel = useSelection();
  // Another second person makes a new set of points, so the old ones go.
  useEffect(() => { for (const x of ["other:", "composite:", "davison:"]) sel.drop(x); }, [other, sel.drop]);
  const all = charts.length ? charts : [SAMPLE], d = all.find((x) => x.clientId === other && x.clientId !== c.clientId) ?? all.find((x) => x.clientId !== c.clientId);
  const { data, error } = useJob(ready && d ? { kind: "pair", one: c.input, two: d.input, aspects: settings.aspects } : null);
  if (!ready) return <p className="empty">Opening your charts.</p>;
  if (!d) return <div className="page"><h1 className="title">Two people</h1><p className="empty">Save charts for two people, then compare them here. Choose New chart to add one.</p></div>;
  const untimed = c.input.unknownTime || d.input.unknownTime, joint = (r: Pair) => r.davison ?? r.composite;
  const segs = c.input.zodiac.segments, one = (chart: Chart, title: string, id: string, w: Whose) => <Wheel id={id} chart={chart} segments={segs} title={title} whose={w} />;
  const table = (chart: Chart, w: Whose) => <Positions chart={chart} segments={segs} whose={w} />;
  return <div className="page">
    <div className="head"><div><h1 className="title">{c.name} and {d.name}</h1><p>{when(c)}, {c.place}. {when(d)}, {d.place}.</p></div><div className="tools noprint"><button className="btn dl" onClick={() => window.print()}>Print or save PDF</button></div></div>
    <div className="options noprint">
      <label className="field">First person<select value={c.clientId} onChange={(e) => { if (e.target.value === d.clientId) setOther(c.clientId); open(e.target.value); }}>{all.map((x) => <option key={x.clientId} value={x.clientId}>{x.name}</option>)}</select></label>
      <label className="field">Second person<select value={d.clientId} onChange={(e) => setOther(e.target.value)}>{all.filter((x) => x.clientId !== c.clientId).map((x) => <option key={x.clientId} value={x.clientId}>{x.name}</option>)}</select></label>
      <button className="btn" onClick={() => { setOther(c.clientId); open(d.clientId); }}>Swap</button>
    </div>
    <div className="tabs noprint" role="tablist">{VIEWS.filter((v) => v !== "Davison" || !untimed).map((v) => <button key={v} role="tab" aria-selected={v === view} onClick={() => setView(v)}>{v}</button>)}</div>
    {untimed && <p className="notice">{[c, d].filter((x) => x.input.unknownTime).map((x) => x.name).join(" and ")} {c.input.unknownTime && d.input.unknownTime ? "have" : "has"} no birth time. Their Moon is left out of the aspects, and a Davison chart can’t be made.</p>}
    {error && <p className="notice error" role="alert">{error}</p>}
    {!data ? !error && <p className="empty">Working out both charts.</p>
      : view === "Together" ? <div className="split"><div className="wheelbox"><Wheel id="pair" chart={data.a} segments={segs} title={`${c.name} and ${d.name}`} rings={[{ name: `${d.name}’s`, points: data.b.points.filter((p) => p.id !== "ds" && p.id !== "ic"), pick: (p) => pointPick(p, segs, data.b.cusps, OTHER) }]} skyOrb={3} whose={BIRTH} /></div>
        <div className="side"><p className="caption">{c.name} is inside, with their houses. {d.name} is in the outer ring.</p><Between list={data.between} a={c.name} b={d.name} from={BIRTH} to={OTHER} /></div></div>
      : view === "Side by side" ? <div className="pairs">{([[data.a, c.name, "one", BIRTH], [data.b, d.name, "two", OTHER]] as const).map(([chart, name, id, w]) => <section key={id}><h2 className="heading">{name}</h2>{one(chart, name, id, w)}{table(chart, w)}</section>)}</div>
      : <div className="split"><div className="wheelbox">{view === "Composite" || !data.davison ? one(data.composite, "Composite", "pair", COMPOSITE) : one(joint(data), "Davison", "pair", DAVISON)}</div><div className="side">
        <p className="caption">{view === "Composite" || !data.davison ? "Each point is halfway between the two people’s points. It is a chart of the relationship, not of a real moment." : `The real sky at the moment halfway between the two births, ${moment(joint(data).jd)} your time, seen from halfway between the two places (${data.davisonPlace.lat.toFixed(2)}°, ${data.davisonPlace.lon.toFixed(2)}°).`}</p>
        {view === "Composite" ? table(data.composite, COMPOSITE) : table(joint(data), data.davison ? DAVISON : COMPOSITE)}</div></div>}
    <p className="caption">Both charts use {c.name}’s settings, so they can be compared.</p><Provenance chart={c} />
  </div>;
}
