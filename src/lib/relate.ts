// How the things someone has picked relate to each other. It is all arithmetic, so it costs nothing and is always the same.
import { MAJOR, separation } from "@/engine/aspects";
import { MODERN, RULER } from "@/engine/lots";
import type { AspectId, AspectSet, BodyId, Chart, ChartInput, SignId, TargetId, TransitQuery } from "@/engine/types";
import { transitQuery } from "./facts";
import type { TransitSettings } from "./model";
import { ASPECT, POINT, cap, degMin } from "./names";
import type { Pick, Pos } from "./picks";
import { day } from "./time";

export type Link = { code: string; label: string; text: string; /** Nothing much joins them. */ weak?: boolean };
/** The closest aspect between two positions, within the person's own orbs. Between two different moments or charts the orb is 3° at most. */
export function aspectOf(a: Pos, b: Pos, set: AspectSet) {
  const d = separation(a.lon, b.lon), same = a.set === b.set, nodes = [a.id, b.id].some((x) => x === "node" || x === "southnode");
  const found = set.rules.filter((r) => r.on && (same || MAJOR.includes(r.id))).map((r) => ({ type: r.id, orb: Math.abs(d - r.angle), limit: Math.min(r.orb, nodes ? set.nodeOrb : 99, same ? 99 : 3) })).filter((x) => x.orb <= x.limit).sort((x, y) => x.orb - y.orb)[0];
  return { apart: d, type: found?.type as AspectId | undefined, orb: found?.orb ?? 0 };
}
const rules = (id: string, sign: SignId) => RULER[sign] === id ? "rules" : MODERN[sign] === id ? "rules, in modern use," : undefined;
const name = (p: Pick) => p.label.split(", ")[0];
const shortDate = (jd: number) => day(jd);

function between(p: Pick, q: Pick, set: AspectSet): string[] {
  const out: string[] = [], a = p.pos, b = q.pos, P = name(p), Q = name(q);
  if (a && b) {
    const x = aspectOf(a, b, set); out.push(x.type ? `${P} is ${ASPECT[x.type]} ${Q}, ${degMin(x.orb)} from exact` : `${degMin(x.apart)} apart, with no aspect within the orbs`);
    if (a.set === b.set && a.decl !== undefined && b.decl !== undefined && Number.isFinite(a.decl) && Number.isFinite(b.decl)) { if (Math.abs(a.decl - b.decl) <= set.declinationOrb) out.push(`parallel in declination, ${degMin(a.decl - b.decl)} from exact`); else if (Math.abs(a.decl + b.decl) <= set.declinationOrb) out.push(`contraparallel in declination, ${degMin(a.decl + b.decl)} from exact`); }
    if (a.sign === b.sign) out.push(`both in ${cap(a.sign)}`); if (a.house && a.house === b.house) out.push(`both in house ${a.house}`);
    if (a.set === b.set && a.id !== b.id) { const ab = rules(a.id, b.sign), ba = rules(b.id, a.sign); if (ab) out.push(`${P} ${ab} the sign ${Q} is in`); if (ba) out.push(`${Q} ${ba} the sign ${P} is in`); }
  }
  for (const [x, y] of [[p, q], [q, p]]) {
    const X = name(x), Y = name(y);
    if (x.pos && y.sign) { out.push(x.pos.sign === y.sign ? `${X} is in ${Y}` : `${X} is in ${cap(x.pos.sign)}, not ${Y}`); const r = rules(x.pos.id, y.sign); if (r) out.push(`${X} ${r} ${Y}`); }
    if (x.pos?.house && y.house) { out.push(x.pos.house === y.house.n ? `${X} is in ${Y.toLowerCase()}` : `${X} is in house ${x.pos.house}, not ${y.house.n}`); const r = x.pos.set === y.house.set && rules(x.pos.id, y.house.sign); if (r) out.push(`${X} ${r} ${cap(y.house.sign)}, where house ${y.house.n} starts`); }
    if (x.sign && y.house) out.push(y.house.sign === x.sign ? `house ${y.house.n} starts in ${X}` : `house ${y.house.n} starts in ${cap(y.house.sign)}, not ${X}`);
    // A transit's moving planet is written "transit:saturn", which a planet picked in the sky also stands for.
    if (x.parts?.some((c) => c === y.code || c === y.twin || y.pos && c === `${y.pos.set.split("@")[0].replace("sky", "transit")}:${y.pos.id}`)) out.push(`${Y} is part of ${X}`);
  }
  if (p.sign && q.sign) { const r = RULER[p.sign], s = RULER[q.sign]; out.push(r && r === s ? `both ruled by ${POINT[r]}` : `${P} is ruled by ${r ? POINT[r] : "no planet"}, ${Q} by ${s ? POINT[s] : "no planet"}`); }
  if (p.house && q.house) out.push((Math.abs(p.house.n - q.house.n) === 6 ? "opposite houses. " : "") + `They start in ${cap(p.house.sign)} and ${cap(q.house.sign)}`);
  const shared = (p.parts ?? []).filter((c) => q.parts?.includes(c)); if (shared.length) out.push(`both involve ${shared.map((c) => POINT[c.replace(/^(transit|progressed|arc|star)[:-]/, "") as TargetId] ?? c).join(" and ")}`);
  if (p.span && q.span && !(a && b && a.set === b.set)) {
    const from = Math.max(p.span.from, q.span.from), to = Math.min(p.span.to, q.span.to), hits = (x: Pick, y: Pick) => (x.exact ?? []).filter((e) => e >= y.span!.from && e <= y.span!.to), h = [...hits(p, q), ...hits(q, p)];
    if (from > to) out.push(from - to < 1 ? "less than a day between them" : `${Math.round(from - to)} day${Math.round(from - to) > 1 ? "s" : ""} between them`); else if (to - from > 1) out.push(`both in play from ${shortDate(from)} to ${shortDate(to - 0.01)}`); else out.push(`they meet on ${shortDate(from)}`);
    if (h.length && to - from > 1) out.push(`exact in that time on ${[...new Set(h.map(shortDate))].join(", ")}`);
  }
  return out;
}
const SHAPES: [string, AspectId[]][] = [["a grand trine", ["trine", "trine", "trine"]], ["a T-square", ["opposition", "square", "square"]], ["a yod", ["quincunx", "quincunx", "sextile"]], ["a small triangle of support", ["sextile", "sextile", "trine"]]];
export function relate(picks: Pick[], set: AspectSet): Link[] {
  const out: Link[] = [];
  picks.forEach((p, i) => picks.slice(i + 1).forEach((q) => { const t = [...new Set(between(p, q, set))]; out.push({ code: `link:${p.code}:${q.code}`, label: `${name(p)} and ${name(q)}`, text: t.length ? `${cap(t.join(". "))}.`.replace(/\. ([a-z])/g, (_, c) => `. ${c.toUpperCase()}`) : "No direct link.", ...(t.every((x) => /with no aspect|, not |between them$|^.* is ruled by .*, .* by /.test(x)) ? { weak: true } : {}) }); }));
  // What joins them reads first.
  out.sort((a, b) => +!!a.weak - +!!b.weak);
  const at = picks.filter((p) => p.pos);
  at.forEach((p, i) => at.slice(i + 1).forEach((q, j) => at.slice(i + j + 2).forEach((r) => {
    const t = [aspectOf(p.pos!, q.pos!, set).type, aspectOf(q.pos!, r.pos!, set).type, aspectOf(p.pos!, r.pos!, set).type].sort().join(), hit = SHAPES.find(([, x]) => [...x].sort().join() === t), say = [p, q, r].map(name);
    const all = `${say[0]}, ${say[1]} and ${say[2]}`; if (hit) out.unshift({ code: `shape:${p.code}:${q.code}:${r.code}`, label: all, text: `Together they form ${hit[0]}.` });
  })));
  return out;
}

/** What to look up when the picks join a time with something in the chart, or a moving planet with a birth position. */
export function timingFor(picks: Pick[], chart: Chart, input: ChartInput, transits: TransitSettings, aspects: AspectSet): { query: TransitQuery; about: string } | undefined {
  const points = picks.filter((p) => p.pos?.set === "" && p.pos.id in POINT).map((p) => p.pos!), moving = picks.filter((p) => p.pos?.set.startsWith("sky@")).map((p) => p.pos!.id as BodyId), stretch = picks.find((p) => /^(day|dates)@/.test(p.code))?.span;
  if (!points.length && !(moving.length && stretch) || !stretch && !moving.length) return undefined;
  const now = picks.find((p) => p.pos?.set.startsWith("sky@"))?.span?.from ?? 0, quick = moving.includes("moon"), range = stretch ? { from: stretch.from, to: Math.min(stretch.to, stretch.from + 733) } : { from: now - (quick ? 3 : 60), to: now + (quick ? 57 : 670) };
  const base = transitQuery(chart, input, transits, aspects, range), targets = points.length ? points.map((p) => ({ id: p.id as TargetId, lon: p.lon })) : base.targets;
  return { query: { ...base, targets, progressed: moving.length ? [] : base.progressed, arc: moving.length ? [] : base.arc, own: base.own?.filter((o) => !moving.length || o.layer === "transit"), ...(moving.length ? { bodies: [...new Set(moving)], types: base.types.length ? base.types : MAJOR } : {}), cusps: [] }, about: stretch ? "In that time" : "When they meet" };
}
