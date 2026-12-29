"use client";
import { useEffect, useState } from "react";
import { houseOf } from "@/engine/chart";
import { useJob } from "@/engine/client";
import type { Point, PointId, Segment } from "@/engine/types";
import { ZODIACS, place } from "@/engine/zodiac";
import { useLibrary } from "@/lib/library";
import { POINT, cap } from "@/lib/names";
import { Glyph } from "./Glyph";
import { Provenance, when, zeroText } from "./Provenance";
import { PointMark } from "./Tables";
import { Wheel } from "./Wheel";

/** One moment under two zodiacs. The planets do not move; only the signs around them do. */
export function ComparePage() {
  const { ready, current: c, settings } = useLibrary(), all = [c.input.zodiac, ...[...settings.zodiacs, ...ZODIACS].filter((z) => z.id !== c.input.zodiac.id)];
  const [left, setLeft] = useState<string>(), [right, setRight] = useState<string>(), [selected, select] = useState<PointId>();
  useEffect(() => { setLeft(undefined); setRight(undefined); select(undefined); }, [c.clientId]);
  const a = all.find((z) => z.id === left) ?? all[0], b = all.find((z) => z.id === right) ?? (a.id === "tropical" ? all.find((z) => z.id !== "tropical")! : all.find((z) => z.id === "tropical")!);
  const A = useJob(ready ? { kind: "chart", input: { ...c.input, zodiac: a }, aspects: settings.aspects } : null), B = useJob(ready ? { kind: "chart", input: { ...c.input, zodiac: b }, aspects: settings.aspects } : null);
  if (!ready) return <p className="empty">Opening your charts.</p>;
  const cell = (p: Point, segs: Segment[]) => { const q = place(p.lon, segs); return <><td className="n"><b>{q.deg}°</b> {String(q.min).padStart(2, "0")}′</td><td><span className="named"><Glyph id={q.sign} size={20} />{cap(q.sign)}</span></td></>; };
  const rows = A.data && B.data && !A.busy && !B.busy ? A.data.points.map((p, k) => { const q = B.data!.points[k]; return { p, q, moved: place(p.lon, a.segments).sign !== place(q.lon, b.segments).sign, ha: houseOf(p.lon, A.data!.cusps), hb: houseOf(q.lon, B.data!.cusps) }; }) : [], changed = rows.filter((r) => r.moved).length;
  return <div className="page">
    <div className="head"><div><h1 className="title">{c.name} in two zodiacs</h1><p>{when(c)}, {c.place}</p></div><div className="tools noprint"><button className="btn dl" onClick={() => window.print()}>Print or save PDF</button></div></div>
    {(A.error ?? B.error) && <p className="notice error" role="alert">{A.error ?? B.error}</p>}
    <div className="pairs">{([[a, A.data, setLeft, "Left zodiac", "left"], [b, B.data, setRight, "Right zodiac", "right"]] as const).map(([z, chart, set, label, id]) => <section key={id}>
      <label className="field">{label}<select value={z.id} onChange={(e) => set(e.target.value)}>{all.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      {chart ? <Wheel id={id} chart={chart} segments={z.segments} title={z.name} selected={selected} onSelect={select} /> : <p className="empty">Working out the chart.</p>}<p className="caption">{z.name}, version {z.version}{zeroText(z) && ` (${zeroText(z)})`}</p></section>)}</div>
    {rows.length > 0 && <><h2 className="heading">{changed} of {rows.length} points change sign</h2><div className="scroll"><table className="table compare"><thead><tr><th>Point</th><th className="n">{a.name}</th><th>Sign</th>{!c.input.unknownTime && <th className="n">House</th>}<th className="n">{b.name}</th><th>Sign</th>{!c.input.unknownTime && <th className="n">House</th>}<th>Difference</th></tr></thead><tbody>
      {rows.map(({ p, q, moved, ha, hb }) => <tr key={p.id} className={p.id === selected ? "on" : moved ? "moved" : ""}><td><button className="rowbtn" aria-pressed={p.id === selected} onClick={() => select(p.id === selected ? undefined : p.id)}><span className="named"><PointMark id={p.id} />{POINT[p.id]}</span></button></td>{cell(p, a.segments)}{ha && <td className="n">{ha}</td>}{cell(q, b.segments)}{hb && <td className="n">{hb}</td>}<td>{[moved && "New sign", ha !== hb && "New house"].filter(Boolean).join(", ") || "Same"}</td></tr>)}</tbody></table></div></>}
    <Provenance chart={c} />
  </div>;
}
