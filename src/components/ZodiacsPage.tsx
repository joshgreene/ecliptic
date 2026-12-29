"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Zodiac } from "@/engine/types";
import { widthOf } from "@/engine/zodiac";
import { useLibrary } from "@/lib/library";
import { ELEMENT, cap } from "@/lib/names";
import { adopt, useShared, why, type SharedZodiac } from "@/lib/shared";
import { zeroText } from "./Provenance";
import { GlyphAt } from "./Glyph";

/** The whole circle laid flat, so two zodiacs can be compared at a glance. */
function Strip({ zodiac }: { zodiac: Zodiac }) {
  return <svg className="strip" viewBox="0 0 720 40" role="img" aria-label={zodiac.segments.map((s, i) => `${cap(s.sign)} ${widthOf(zodiac.segments, i).toFixed(1)}°`).join(", ")}>
    {zodiac.segments.map((s, i) => { const w = widthOf(zodiac.segments, i) * 2, x = (s.start - zodiac.segments[0].start + 360) % 360 * 2; return <g key={i}><rect className={`seg ${ELEMENT[s.sign]}`} x={x} y="1" width={w} height="38" />{w >= 12 && <GlyphAt id={s.sign} x={x + w / 2} y={20} size={Math.min(20, w - 2)} halo={false} />}</g>; })}
  </svg>;
}
export function ZodiacsPage() {
  const { ready, settings, saveSettings, current, save } = useLibrary(), shared = useShared(), router = useRouter();
  const [find, setFind] = useState(""), [said, setSaid] = useState<{ text: string; use?: Zodiac; bad?: boolean }>(), [reported, setReported] = useState<string[]>([]);
  if (!shared) return <div className="page"><h1 className="title">Zodiac library</h1><p className="empty">The library needs a server, and this copy of the app runs without one.</p></div>;
  const f = find.trim().toLowerCase(), list = (shared.entries ?? []).filter((e) => !f || [e.zodiac.name, e.zodiac.note ?? "", e.by].some((s) => s.toLowerCase().includes(f)));
  const have = (e: SharedZodiac) => settings.zodiacs.find((z) => z.id === (e.mine ? e.zodiac.id : adopt(e).id));
  const add = (e: SharedZodiac) => {
    const z = adopt(e), old = have(e);
    saveSettings({ ...settings, zodiacs: old ? settings.zodiacs.map((x) => x.id === z.id ? z : x) : [...settings.zodiacs, z] });
    setSaid({ text: `${z.name} is now in the Zodiac list on your charts.`, use: z });
  };
  const act = (p: Promise<unknown>, text: string) => p.then(() => setSaid({ text }), (e) => setSaid({ text: `That didn’t work. ${why(e)}`, bad: true }));
  return <div className="page">
    <div className="head"><div><h1 className="title">Zodiac library</h1><p>Zodiacs that other people have shared. Add one and it joins the Zodiac list on your charts.</p></div><div className="tools"><Link className="btn" href="/settings">Make your own</Link></div></div>
    {said && <div className={said.bad ? "notice error" : "notice"} role="status"><span>{said.text}</span>{said.use && <button className="btn" onClick={() => { save({ ...current, input: { ...current.input, zodiac: said.use! }, updatedAt: Date.now() }); router.push("/"); }}>Use it on {current.name}</button>}</div>}
    <label className="field search">Search names and descriptions<input type="search" value={find} onChange={(e) => setFind(e.target.value)} /></label>
    {!shared.entries || !ready ? <p className="empty">Opening the library.</p> : !list.length ? <p className="empty">{f ? "Nothing matches that search." : "Nothing has been shared yet."}</p> :
      <ul className="zlist">{list.map((e) => { const mine = have(e), zero = zeroText(e.zodiac); return <li key={e.key}>
        <div className="zhead"><h2 className="heading">{e.zodiac.name}</h2><div className="tools">
          {e.mine ? <><span className="caption">{e.hidden ? "Hidden after reports" : "Shared by you"}</span><button className="btn quiet" onClick={() => act(shared.unpublish(e.zodiac.id), `${e.zodiac.name} is private again. People who already added it keep their copy.`)}>Make private</button></>
            : !mine ? <button className="btn primary" onClick={() => add(e)}>Add</button>
            : mine.version < e.zodiac.version ? <button className="btn" onClick={() => add(e)}>Update to version {e.zodiac.version}</button> : <span className="caption">Added</span>}
          {!e.mine && shared.canShare && (reported.includes(e.key) ? <span className="caption">Reported</span> : <button className="btn quiet" onClick={() => { setReported([...reported, e.key]); act(shared.report(e.key), "Thank you. We’ve noted your report."); }}>Report</button>)}
        </div></div>
        <p className="caption">{[e.by && `By ${e.by}`, `${e.zodiac.segments.length} signs`, zero, `version ${e.zodiac.version}`].filter(Boolean).join(", ")}</p>
        {e.zodiac.note && <p>{e.zodiac.note}</p>}
        <Strip zodiac={e.zodiac} /></li>; })}</ul>}
  </div>;
}
