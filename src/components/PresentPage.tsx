"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NATURE, separation, ANGLE } from "@/engine/aspects";
import { BODIES, houseOf } from "@/engine/chart";
import { useJob } from "@/engine/client";
import type { AspectId, BodyId, PointId } from "@/engine/types";
import { place } from "@/engine/zodiac";
import { useLibrary } from "@/lib/library";
import { orbFor, timing } from "@/lib/model";
import { ASPECT, POINT, cap, degMin, mover } from "@/lib/names";
import { jdToMs, msToJd } from "@/lib/time";
import { Glyph } from "./Glyph";
import { when } from "./Provenance";
import { Stepper } from "./Stepper";
import { PointMark, dayRange } from "./Tables";
import { day } from "./Timeline";
import { Wheel } from "./Wheel";

const FAR = ["asc", "mc", "ds", "ic", "southnode"];
/** One chart, large, with nothing else on screen: for video calls, recordings and a shared window. */
export function PresentPage() {
  const { ready, current: c, settings } = useLibrary(), i = c.input, segs = i.zodiac.segments, t = timing(settings.transits), more = settings.aspects.bodies ?? [];
  const [scene, setScene] = useState<"Chart" | "Transits">("Chart"), [selected, select] = useState<PointId>(), [birth, setBirth] = useState(false), [at, setAt] = useState(0), [full, setFull] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { setAt(msToJd(Date.now())); if (new URLSearchParams(location.search).get("show") === "transits") setScene("Transits"); const f = () => setFull(!!document.fullscreenElement); document.addEventListener("fullscreenchange", f); return () => document.removeEventListener("fullscreenchange", f); }, []);
  const natal = useJob(ready ? { kind: "chart", input: i, aspects: settings.aspects } : null), SKY = useMemo(() => [...BODIES, "node", ...more] as BodyId[], [more.join()]);
  const sky = useJob(ready && at && scene === "Transits" ? { kind: "positions", days: [at], bodies: SKY, zodiac: i.zodiac, lat: i.lat, lon: i.lon, observer: i.observer, nodes: i.nodes } : null);
  const ids = useMemo(() => (natal.data?.points ?? []).map((p) => p.id).filter((p) => scene === "Chart" || (p !== "ds" && p !== "ic")), [natal.data, scene]);
  const step = useCallback((n: number) => select((s) => { const k = s ? ids.indexOf(s) + n : n > 0 ? 0 : ids.length - 1; return ids[k]; }), [ids]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest?.("input,select,textarea")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); step(1); } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); step(-1); } else if (e.key === "Escape") select(undefined); };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [step]);
  if (!ready || !natal.data) return <p className="empty">{natal.error ?? "Opening your chart."}</p>;
  const chart = natal.data, p = chart.points.find((x) => x.id === selected), q = p && place(p.lon, segs), blind = !!i.unknownTime;
  const met = scene === "Transits" && sky.data ? sky.data[0].flatMap((s) => chart.points.filter((n) => !["ds", "ic", "southnode"].includes(n.id) && !(blind && n.id === "moon")).flatMap((n) => (Object.keys(ANGLE) as AspectId[]).flatMap((type) => { const orb = Math.abs(separation(s.lon, n.lon) - ANGLE[type]), most = orbFor(t, "transit", s.id, type); return most !== undefined && orb <= most ? [{ s, n, type, orb }] : []; }))).filter((m) => !selected || m.n.id === selected).sort((a, b) => a.orb - b.orb) : [];
  const own = selected ? chart.aspects.filter((a) => (a.a === selected || a.b === selected) && !(FAR.includes(a.a) && FAR.includes(a.b))) : [];
  return <div className="present" ref={box}>
    <div className="presentwheel"><Wheel id="present" chart={chart} segments={segs} title={c.name} selected={selected} onSelect={select} {...(scene === "Transits" && sky.data ? { rings: [{ name: "Transiting", points: sky.data[0] }], orbOf: (id: PointId, type: AspectId) => orbFor(t, "transit", id, type) } : {})} /></div>
    <div className="presentside">
      <div><h1 className="title">{c.name}</h1>{birth && <p>{when(c)}, {c.place}</p>}{scene === "Transits" && at > 0 && <p className="big">{day(at, true)}, {new Date(jdToMs(at)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>}</div>
      {p && q ? <section aria-live="polite"><h2 className="spot"><PointMark id={p.id} />{POINT[p.id]}</h2>
          <p className="big"><b>{q.deg}°</b> {String(q.min).padStart(2, "0")}′ <Glyph id={q.sign} size={26} /> {cap(q.sign)}{chart.cusps.length > 0 && !["asc", "mc", "ds", "ic"].includes(p.id) && `, house ${houseOf(p.lon, chart.cusps)}`}{p.retro && !p.id.includes("node") && ", retrograde"}</p>{dayRange(chart, p.id, segs) && <p className="caption">{dayRange(chart, p.id, segs)}</p>}
          {scene === "Chart" && <ul className="biglist">{own.slice(0, 9).map((a) => { const o = a.a === selected ? a.b : a.a; return <li key={`${o}${a.type}`}><Glyph id={a.type} size={24} className={NATURE[a.type]} />{ASPECT[a.type]} <PointMark id={o} />{POINT[o]}<span>{degMin(a.orb)}</span></li>; })}</ul>}</section>
        : scene === "Chart" && <ul className="biglist">{chart.points.filter((x) => ["sun", "moon", "asc"].includes(x.id)).map((x) => { const k = place(x.lon, segs); return <li key={x.id}><PointMark id={x.id} />{POINT[x.id]} <Glyph id={k.sign} size={24} />{cap(k.sign)}<span>{k.deg}° {String(k.min).padStart(2, "0")}′</span></li>; })}</ul>}
      {scene === "Transits" && <ul className="biglist">{met.slice(0, 9).map((m) => <li key={`${m.s.id}${m.type}${m.n.id}`}><PointMark id={m.s.id} /><Glyph id={m.type} size={24} className={NATURE[m.type]} /><PointMark id={m.n.id} />{mover("transit", m.s.id)} {ASPECT[m.type]} {POINT[m.n.id]}<span>{degMin(m.orb)}</span></li>)}{sky.data && !met.length && <li>Nothing within orb on this date.</li>}</ul>}
      <div className="presenttools noprint">
        {scene === "Transits" && <Stepper at={at} onDate={setAt} />}
        <div className="steps"><button className="btn" aria-label="Previous point" onClick={() => step(-1)}>←</button><button className="btn" aria-label="Next point" onClick={() => step(1)}>→</button>{(["Chart", "Transits"] as const).map((s) => <button key={s} className="btn" aria-pressed={scene === s} onClick={() => setScene(s)}>{s}</button>)}</div>
        <div className="steps"><button className="btn quiet" aria-pressed={birth} onClick={() => setBirth(!birth)}>Birth details</button>{typeof document !== "undefined" && document.fullscreenEnabled && <button className="btn quiet" onClick={() => full ? void document.exitFullscreen() : void document.documentElement.requestFullscreen()}>{full ? "Leave full screen" : "Full screen"}</button>}<Link className="btn quiet" href={scene === "Transits" ? "/transits" : "/"} onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); }}>Close</Link></div>
      </div>
    </div>
  </div>;
}
