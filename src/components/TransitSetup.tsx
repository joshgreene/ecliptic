"use client";
import { useState } from "react";
import { ANGLE } from "@/engine/aspects";
import type { AspectId, Layer, OwnOrbs, PointId } from "@/engine/types";
import { sameTransits, type Setup, type TransitSettings } from "@/lib/model";
import { ASPECT, POINT, cap, mover } from "@/lib/names";
import { newId } from "@/lib/model";
import { Glyph } from "./Glyph";
import { PointMark } from "./Tables";

export const ALL_ASPECTS = Object.keys(ANGLE) as AspectId[];
const ORBS = [0.25, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10];
const keyOf = (o: { layer: Layer; body?: PointId }) => `${o.layer} ${o.body ?? ""}`;
/** Orbs and aspects of its own for one moving planet, or for everything progressed or moved by solar arc. */
export function OwnOrbsTable({ t, onChange }: { t: TransitSettings & { own: OwnOrbs[]; progressed: PointId[]; arc: PointId[] }; onChange: (own: OwnOrbs[]) => void }) {
  const name = (o: { layer: Layer; body?: PointId }) => o.body ? mover(o.layer, o.body) : o.layer === "arc" ? "All solar arc" : "All progressed";
  const free = ([...t.bodies.map((body) => ({ layer: "transit", body })), ...(t.progressed.length ? [{ layer: "progressed" }, ...t.progressed.map((body) => ({ layer: "progressed", body }))] : []), ...(t.arc.length ? [{ layer: "arc" }, ...t.arc.map((body) => ({ layer: "arc", body }))] : [])] as { layer: Layer; body?: PointId }[]).filter((x) => !t.own.some((o) => keyOf(o) === keyOf(x)));
  const put = (o: OwnOrbs, id: AspectId, orb: number) => onChange(t.own.map((x) => x === o ? { ...o, orbs: ALL_ASPECTS.flatMap((a) => { const now = a === id ? orb : o.orbs.find((q) => q.id === a)?.orb ?? 0; return now ? [{ id: a, orb: now }] : []; }) } : x));
  return <fieldset className="own"><legend>Different orbs for one planet</legend>
    {t.own.length > 0 && <div className="scroll"><table className="table owntable"><thead><tr><th>Moving planet</th>{ALL_ASPECTS.map((a) => <th key={a} title={`${cap(a)}, ${ANGLE[a]}°`}><Glyph id={a} size={18} label={cap(a)} /></th>)}<th /></tr></thead><tbody>
      {t.own.map((o) => <tr key={keyOf(o)}><td><span className="named">{o.body && <PointMark id={o.body} />}{name(o)}</span></td>{ALL_ASPECTS.map((a) => { const v = o.orbs.find((q) => q.id === a)?.orb ?? 0; return <td key={a}><select aria-label={`${name(o)} ${ASPECT[a]}, orb`} value={v} onChange={(e) => put(o, a, +e.target.value)}><option value={0}>Off</option>{[...new Set([...ORBS, ...(v ? [v] : [])])].sort((x, y) => x - y).map((x) => <option key={x} value={x}>{x}°</option>)}</select></td>; })}
        <td><button className="btn quiet" aria-label={`Remove ${name(o)}`} onClick={() => onChange(t.own.filter((x) => x !== o))}>Remove</button></td></tr>)}</tbody></table></div>}
    {free.length > 0 && <label className="field">Add a planet<select value="" onChange={(e) => { const f = free.find((x) => keyOf(x) === e.target.value); if (f) onChange([...t.own, { ...f, orbs: t.types.map((id) => ({ id, orb: t.orb })) }]); }}><option value="">Choose one</option>{free.map((x) => <option key={keyOf(x)} value={keyOf(x)}>{name(x)}</option>)}</select></label>}
    <p className="caption">Every other planet uses the aspects ticked above and the orb beside the dates.</p></fieldset>;
}
/** Named sets of planets, aspects and orbs, to switch between. */
export function Setups({ t, setups, onChange }: { t: TransitSettings; setups: Setup[]; onChange: (t: TransitSettings, setups: Setup[]) => void }) {
  const [naming, setNaming] = useState<string>(), current = setups.find((s) => s.id === t.setup), changed = !!current && !sameTransits(current.transits, t);
  const { setup: _, ...plain } = t, taken = setups.some((s) => s.name.toLowerCase() === naming?.trim().toLowerCase());
  const add = () => { const name = naming?.trim(); if (!name || taken) return; const id = newId(); onChange({ ...t, setup: id }, [...setups, { id, name, transits: plain }]); setNaming(undefined); };
  if (naming !== undefined) return <form className="steps setupform" onSubmit={(e) => { e.preventDefault(); add(); }}><label className="field">Name for this setup<input autoFocus value={naming} maxLength={80} onChange={(e) => setNaming(e.target.value)} /></label><button className="btn" disabled={!naming.trim() || taken}>Save</button><button type="button" className="btn quiet" onClick={() => setNaming(undefined)}>Cancel</button>{taken && <p className="caption">You already have a setup with that name.</p>}</form>;
  return <div className="steps setupform">
    {setups.length > 0 && <label className="field">Setup<select value={current?.id ?? ""} onChange={(e) => { const s = setups.find((x) => x.id === e.target.value); if (s) onChange({ ...s.transits, setup: s.id }, setups); }}>{!current && <option value="">Not saved</option>}{setups.map((s) => <option key={s.id} value={s.id}>{s.name}{s === current && changed ? " (changed)" : ""}</option>)}</select></label>}
    {changed && <><button className="btn" onClick={() => onChange(t, setups.map((s) => s === current ? { ...s, transits: plain } : s))}>Save changes</button><button className="btn quiet" onClick={() => onChange({ ...current.transits, setup: current.id }, setups)}>Undo changes</button></>}
    {setups.length < 100 && <button className="btn" onClick={() => setNaming("")}>Save as a new setup</button>}
    {current && !changed && <button className="btn quiet" onClick={() => onChange(plain, setups.filter((s) => s !== current))}>Delete setup</button>}
  </div>;
}
