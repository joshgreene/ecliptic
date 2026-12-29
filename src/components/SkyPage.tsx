"use client";
import { useEffect, useMemo, useState } from "react";
import tzlookup from "@photostructure/tz-lookup";
import { BODIES } from "@/engine/chart";
import { useJob } from "@/engine/client";
import { parans, type AngleName, type Paran } from "@/engine/space";
import { isStar } from "@/engine/stars";
import type { BodyId, PointId } from "@/engine/types";
import { place } from "@/engine/zodiac";
import { useLibrary } from "@/lib/library";
import { POINT, cap } from "@/lib/names";
import { loadSky, type SkyData } from "@/lib/skydata";
import { iso, jdToMs, localAt, offsetAt } from "@/lib/time";
import { Glyph } from "./Glyph";
import { Provenance, when } from "./Provenance";
import { Stepper } from "./Stepper";
import { BIRTH, movingPick, pointPick, type Pick, type Whose } from "@/lib/picks";
import { useSelection } from "@/lib/selection";
import { PointMark, useJoined } from "./Tables";
import { SkyView, type Layers } from "./SkyView";
import { Wheel } from "./Wheel";

const VERB: Record<AngleName, string> = { rise: "rising", culminate: "at its highest", set: "setting", anticulminate: "at its lowest" };
const compass = (az: number) => ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][Math.round(az / 22.5) % 16];
export function SkyPage() {
  const { ready, current: c, settings } = useLibrary(), i = c.input, segs = i.zodiac.segments, [data, setData] = useState<SkyData>(), [failed, setFailed] = useState(false);
  const [moment, setMoment] = useState<number>(), sel = useSelection(), [layers, setLayers] = useState<Layers>({ figures: true, borders: false, signs: true, names: true });
  const joined = useJoined();
  useEffect(() => { loadSky().then(setData, () => setFailed(true)); }, []);
  useEffect(() => { setMoment(undefined); }, [c.clientId]);
  const natal = useJob(ready ? { kind: "chart", input: i, aspects: settings.aspects } : null), at = moment ?? natal.data?.jd, extra = settings.aspects.bodies ?? [];
  const zone = useMemo(() => { try { return tzlookup(i.lat, i.lon); } catch { return null; } }, [i.lat, i.lon]);
  // The birth moment keeps the clock offset saved with the chart. Any other moment uses the place's own records.
  const local = (jd: number) => { if (at === natal.data?.jd) { const t = new Date(Math.round(jdToMs(jd) + i.offset * 1000)); return { date: t.toISOString().slice(0, 10), time: t.toISOString().slice(11, 19) }; } return localAt(jd, zone); };
  const day = at === undefined ? 0 : (() => { const off = (at === natal.data?.jd ? i.offset : zone ? offsetAt(zone, jdToMs(at)) : 0) / 86400; return Math.floor(at + off - 0.5) + 0.5 - off; })();
  const sky = useJob(at ? { kind: "sky", jd: at, input: i, bodies: [...BODIES, ...extra.filter((b) => b !== "lilith")] as BodyId[], day } : null);
  const chart = useJob(at && at !== natal.data?.jd ? { kind: "chartAt", jd: at, input: { ...i, unknownTime: undefined }, aspects: settings.aspects } : null), shown = at === natal.data?.jd ? natal.data : chart.data;
  const spots = useJob(ready ? { kind: "spots", input: i, bodies: [...BODIES, "node"] as BodyId[], stars: true } : null);
  if (!ready) return <p className="empty">Opening your charts.</p>;
  const born = at === natal.data?.jd, w: Whose = born ? BIRTH : { ns: `sky-${at ? iso(at) : ""}:`, who: "" }, pickOf = (id: PointId) => { const p = shown?.points.find((x) => x.id === id); return p && (born ? pointPick(p, segs, shown!.cusps) : { ...movingPick(p, "Transiting", at!, segs, natal.data?.cusps ?? []), twin: p.id }); }, selected = sky.data?.bodies.map((b) => b.id).findLast((id) => { const p = pickOf(id); return p && sel.has(p); });
  const now = at ? local(at) : undefined, clock = (jd?: number) => jd === undefined ? "None" : local(jd).time.slice(0, 5), error = natal.error ?? sky.error ?? chart.error, all = spots.data ? parans(spots.data.spots, i.lat, 1, isStar).filter((p) => !i.unknownTime || (p.a !== "moon" && p.b !== "moon")) : [], pairs = all.filter((p) => !isStar(p.a) && !isStar(p.b)), starry = all.filter((p) => isStar(p.a) || isStar(p.b));
  const list = (l: Paran[]) => <table className="table"><thead><tr><th>Pair</th><th className="n">Orb</th></tr></thead><tbody>{l.map((p) => { const pick: Pick = { code: `paran-${p.a}-${p.on}-${p.b}-${p.at}`, label: `${POINT[p.a]} ${VERB[p.on]}, ${POINT[p.b]} ${VERB[p.at]}`, detail: `a paran at birth, within ${Math.round(p.orb * 4)} minutes`, parts: [p.a, p.b].map((x) => isStar(x) ? `star-${x}` : x) }; return <tr key={pick.code} {...joined(pick)}><td className="wrap"><button className="rowbtn" aria-pressed={sel.has(pick)}><span className="named"><PointMark id={p.a} /><PointMark id={p.b} /><span>{POINT[p.a]} {VERB[p.on]}, {POINT[p.b]} {VERB[p.at]}</span></span></button></td><td className="n"><b>{Math.round(p.orb * 4)} min</b></td></tr>; })}</tbody></table>;
  return <div className="page">
    <div className="head"><div><h1 className="title">The sky for {c.name}</h1><p>{now ? at === natal.data?.jd ? when(c) : `${new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${now.date}T00:00Z`))}, ${now.time.slice(0, 5)}` : ""}, {c.place}</p></div></div>
    {(error || failed) && <p className="notice error" role="alert">{error ?? "The star list could not load. Check your connection and open this page again."}</p>}
    {i.unknownTime && <p className="notice">The birth time isn’t known, so the sky opens at midday. The Moon is left out of the parans below.</p>}
    <div className="options noprint"><Stepper at={at ?? 0} onDate={setMoment} home={natal.data && { name: "Birth", jd: natal.data.jd }} />
      <fieldset className="checks"><legend className="sr">Show</legend>{([["figures", "Constellation figures"], ["borders", "Official borders"], ["signs", "Signs of this zodiac"], ["names", "Names"]] as const).map(([k, n]) => <label key={k} className="check"><input type="checkbox" checked={layers[k]} onChange={() => setLayers({ ...layers, [k]: !layers[k] })} />{n}</label>)}</fieldset></div>
    {data && sky.data ? <SkyView data={data} sky={sky.data} segments={segs} layers={layers} selected={selected} onSelect={(id, more) => { const p = id && pickOf(id); if (!p) { if (!more && !sel.many) sel.clear(); } else if (more || sel.many) sel.toggle(p); else sel.only(p); }} label={`The sky over ${c.place}`} /> : !failed && !error && <p className="empty">Finding the stars.</p>}
    <p className="caption">Drag to look around. The colored belt is {i.zodiac.name}, 8° either side of the Sun’s path, so you can hold each sign against the constellation it is named for. What is below the horizon shows through the ground.</p>
    <div className="split">
      <div className="wheelbox">{shown && <Wheel id="skywheel" chart={shown} segments={segs} title={c.name} whose={w} again />}</div>
      <div className="side">
        <h2 className="heading">Where to look</h2>
        {sky.data && <div className="scroll"><table className="table looks"><thead><tr><th>Planet</th><th className="n">Height</th><th>Toward</th><th className="n">Rises</th><th className="n">Highest</th><th className="n">Sets</th></tr></thead><tbody>{sky.data.bodies.map((b) => { const pick = pickOf(b.id); return <tr key={b.id} {...(pick ? sel.row(pick) : {})}><td><button className="rowbtn" aria-pressed={!!pick && sel.has(pick)}><PointMark id={b.id} />{POINT[b.id]}</button></td><td className="n">{b.alt <= -0.5 ? "−" : ""}{Math.abs(b.alt).toFixed(0)}°</td><td>{compass(b.az)}</td><td className="n">{clock(b.times.rise)}</td><td className="n">{clock(b.times.culminate)}</td><td className="n">{clock(b.times.set)}</td></tr>; })}</tbody></table></div>}
        <p className="caption">Heights are true, before the air bends the light. Rising and setting times allow for it. They are for the calendar day shown, in clock time at {c.place}. A body can miss an event on some days or near the poles.</p>
        {selected && shown && (() => { const p = shown.points.find((x) => x.id === selected); if (!p) return null; const q = place(p.lon, segs); return <p className="named"><PointMark id={selected} />{POINT[selected]} is at {q.deg}° {String(q.min).padStart(2, "0")}′ <Glyph id={q.sign} size={18} />{cap(q.sign)}.</p>; })()}
        <h2 className="heading gap">Parans at birth</h2><p className="caption">Two bodies on an angle at the same time, seen from {c.place} on the day of the chart. Within 1° of the sky’s turning, about four minutes.</p>
        {pairs.length ? list(pairs) : <p className="empty">None between planets.</p>}
        {starry.length > 0 && <details className="filters"><summary>With fixed stars: {starry.length}</summary>{list(starry)}</details>}
      </div>
    </div>
    <Provenance chart={c} />
  </div>;
}
