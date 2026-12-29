"use client";
import { useEffect, useState } from "react";
import { useJob } from "@/engine/client";
import type { PointId } from "@/engine/types";
import { DEFAULT_SETTINGS, type SavedChart } from "@/lib/model";
import { useSharedChart } from "@/lib/shared";
import { Provenance, when } from "./Provenance";
import { Sheet } from "./Sheet";
import { Aspects, Positions } from "./Tables";
import { Wheel } from "./Wheel";

const long = (d: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
/** What a client sees. The code sits after the # so it is never sent to the web server or kept in its records. */
export function SharedChartPage() {
  const [token, setToken] = useState<string>(), [selected, select] = useState<PointId>(), [view, setView] = useState<"Positions" | "Aspects">("Positions");
  useEffect(() => { const f = () => setToken(location.hash.slice(1)); f(); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  const s = useSharedChart(token), job = useJob(s ? { kind: "chart", input: s.chart.input, aspects: s.aspects ?? DEFAULT_SETTINGS.aspects } : null), data = job.data;
  if (s === undefined) return <p className="empty">Opening the chart.</p>;
  if (s === null) return <div className="page narrow"><h1 className="title">This link isn’t working</h1><p>It may have been switched off, or part of it may be missing. Ask the person who sent it for a new one.</p></div>;
  const c: SavedChart = { ...s.chart, clientId: "shared", name: s.title, tags: [], notes: "", updatedAt: s.updatedAt }, segs = c.input.zodiac.segments;
  return <div className="page chartpage sharedpage">
    <div className="head noprint"><div><h1 className="title">{s.title}</h1><p>{when(c)}, {c.place}</p></div><div className="tools"><button className="btn" onClick={() => window.print()}>Print or save PDF</button></div></div>
    {data && <div className="sheetbox"><Sheet chart={c} data={data} segments={segs} /></div>}
    {job.error && <p className="notice error" role="alert">{job.error}</p>}
    {s.words && <section className="words noprint">{s.words}</section>}
    {data && <div className="split noprint"><div className="wheelbox"><Wheel id="natal" chart={data} segments={segs} title={s.title} selected={selected} onSelect={select} /></div><div className="side"><div className="tabs" role="tablist">{(["Positions", "Aspects"] as const).map((v) => <button key={v} role="tab" aria-selected={v === view} onClick={() => setView(v)}>{v}</button>)}</div><section>{view === "Positions" ? <Positions chart={data} segments={segs} selected={selected} onSelect={select} /> : <Aspects chart={data} selected={selected} />}</section></div></div>}
    {s.readings.length > 0 && <section className="noprint"><h2 className="heading">Readings</h2>{s.readings.map((r, i) => <article key={i}><h3 className="label">{long(r.date)}{r.title && `, ${r.title}`}</h3><div className="words">{r.notes}</div></article>)}</section>}
    <div className="noprint"><Provenance chart={c} /></div>
  </div>;
}
