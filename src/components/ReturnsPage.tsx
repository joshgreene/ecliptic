"use client";
import tzlookup from "@photostructure/tz-lookup";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { crossAspects } from "@/engine/timing";
import { useJob } from "@/engine/client";
import type { BodyId } from "@/engine/types";
import { useLibrary } from "@/lib/library";
import { newId } from "@/lib/model";
import { POINT } from "@/lib/names";
import { fromIso, iso, localAt, msToJd } from "@/lib/time";
import { PlaceField } from "./PlaceField";
import { BIRTH, pointPick, type Whose } from "@/lib/picks";
import { useSelection } from "@/lib/selection";
import { Provenance, when } from "./Provenance";
import { Between, PointMark, Positions } from "./Tables";
import { Wheel } from "./Wheel";

// No date here: the date of a solar return is the birthday.
const RETURN: Whose = { ns: "return:", who: "Return " };
/** Bodies with a return in a lifetime, and roughly how many days one takes. */
const CYCLE: [BodyId, number][] = [["sun", 365], ["moon", 28], ["mercury", 366], ["venus", 400], ["mars", 700], ["jupiter", 4333], ["saturn", 10759], ["uranus", 30687], ["chiron", 18500], ["node", 6800]];
export function ReturnsPage() {
  const { ready, current: c, settings, save, open } = useLibrary(), router = useRouter(), i = c.input, segs = i.zodiac.segments;
  const [body, setBody] = useState<BodyId>("sun"), [near, setNear] = useState(0), [chosen, choose] = useState<number>(), sel = useSelection(), [view, setView] = useState<"Return" | "With birth chart">("Return");
  const [where, setWhere] = useState<{ label: string; lat: number; lon: number }>(), [text, setText] = useState("");
  useEffect(() => setNear(msToJd(Date.now())), []);
  useEffect(() => { setWhere(undefined); setText(c.place); choose(undefined); }, [c.clientId, c.place]);
  const place = where ?? { label: c.place, lat: i.lat, lon: i.lon }, zone = useMemo(() => { try { return tzlookup(place.lat, place.lon); } catch { return null; } }, [place.lat, place.lon]);
  const days = CYCLE.find(([b]) => b === body)![1], birth = useJob(ready ? { kind: "chart", input: i, aspects: settings.aspects } : null);
  const spread = days * (days < 100 ? 6 : days < 1000 ? 4 : 1.3);
  const got = useJob(ready && near ? { kind: "returns", input: i, body, from: near - spread, to: near + spread, place: { lat: place.lat, lon: place.lon } } : null);
  const list = got.data?.returns ?? [], at = list.find((r) => r.jd === chosen)?.jd ?? list.filter((r) => r.jd <= near).at(-1)?.jd ?? list[0]?.jd;
  const chart = useJob(at ? { kind: "chartAt", jd: at, input: { ...i, lat: place.lat, lon: place.lon }, aspects: settings.aspects } : null);
  // A different return, or place, has its own positions.
  useEffect(() => sel.drop("return:"), [at, place.lat, place.lon, sel.drop]);
  if (!ready || !near) return <p className="empty">Opening your charts.</p>;
  const say = (jd: number) => { const t = localAt(jd, zone), [y, m, d] = t.date.split("-").map(Number), day = new Date(Date.UTC(2000, m - 1, d)); day.setUTCFullYear(y); return `${new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(day)}, ${t.time.slice(0, 5)}`; };
  const title = body === "sun" ? "Solar return" : body === "moon" ? "Lunar return" : `${POINT[body]} return`, error = birth.error ?? got.error ?? chart.error;
  const keep = () => { const t = localAt(at!, zone), id = newId(); save({ clientId: id, name: `${c.name}, ${title.toLowerCase()} ${t.date.slice(0, 4)}`, place: place.label, zone, offsetSource: "records", input: { ...i, ...t, lat: place.lat, lon: place.lon }, tags: ["return"], notes: "", updatedAt: Date.now() }); open(id); router.push("/"); };
  return <div className="page">
    <div className="head"><div><h1 className="title">Returns for {c.name}</h1><p>Born {when(c)}, {c.place}</p></div><div className="tools noprint"><button className="btn" disabled={!at} onClick={keep}>Save as a chart</button><button className="btn dl" onClick={() => window.print()}>Print or save PDF</button></div></div>
    <div className="options noprint">
      <label className="field">Planet<select value={body} onChange={(e) => { setBody(e.target.value as BodyId); choose(undefined); }}>{CYCLE.map(([b]) => <option key={b} value={b}>{POINT[b]}</option>)}</select></label>
      <label className="field">Around<input type="date" value={iso(near)} onChange={(e) => { if (e.target.value) { setNear(fromIso(e.target.value) + 0.5); choose(undefined); } }} /></label>
      <div className="wide"><PlaceField label="Where they were at the time" value={text} onText={setText} onPick={(p) => { setText(p.label); setWhere(p); choose(undefined); }} /></div>
      {where && <button className="btn quiet" onClick={() => { setWhere(undefined); setText(c.place); }}>Use the birthplace</button>}
    </div>
    {i.unknownTime && <p className="notice">The birth time isn’t known, so each return can be half a day early or late, and there are no houses or angles.</p>}
    {error && <p className="notice error" role="alert">{error}</p>}
    <div className="split">
      <div className="wheelbox">{chart.data && birth.data ? view === "Return" ? <Wheel id="return" chart={chart.data} segments={segs} title={title} whose={RETURN} /> : <Wheel id="return" chart={birth.data} segments={segs} title={c.name} whose={BIRTH} rings={[{ name: "Return", points: chart.data.points.filter((p) => p.id !== "ds" && p.id !== "ic"), pick: (p) => pointPick(p, segs, chart.data!.cusps, RETURN) }]} /> : <p className="empty">{got.data && !list.length ? "No return falls near that date." : "Finding returns."}</p>}</div>
      <div className="side">
        {at && <><h2 className="heading">{title}, {say(at)}</h2><p className="caption">Clock time in {place.label}. The {POINT[body]} is back at its birth position in {i.zodiac.name}{i.observer === "topocentric" ? ", as seen from there" : ""}.</p></>}
        <div className="steps noprint returns" role="group" aria-label="Returns">{list.map((r) => <button key={r.jd} className="btn" aria-pressed={r.jd === at} onClick={() => choose(r.jd)}>{localAt(r.jd, zone).date}{r.retro && body !== "node" ? " ℞" : ""}</button>)}</div>
        <div className="tabs noprint" role="tablist">{(["Return", "With birth chart"] as const).map((v) => <button key={v} role="tab" aria-selected={v === view} onClick={() => setView(v)}>{v}</button>)}</div>
        {chart.data && birth.data && (view === "Return" ? <Positions chart={chart.data} segments={segs} whose={RETURN} /> : <Between list={crossAspects(chart.data.points, birth.data.points, settings.aspects)} a="Return" b="Birth" from={RETURN} to={BIRTH} />)}
      </div>
    </div>
    <Provenance chart={c} />
  </div>;
}
