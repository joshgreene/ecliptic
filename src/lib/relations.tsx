"use client";
import { useMemo } from "react";
import { useJob } from "@/engine/client";
import { useLibrary } from "./library";
import { barPick, type Pick } from "./picks";
import { relate, timingFor } from "./relate";
import { useSelection } from "./selection";

/** How everything chosen fits together. The dates take a moment longer, since they have to be looked for. */
export function useRelations() {
  const { picks } = useSelection(), { ready, current: c, settings } = useLibrary(), natal = useJob(ready && picks.length > 1 ? { kind: "chart", input: c.input, aspects: settings.aspects } : null);
  const links = useMemo(() => relate(picks, settings.aspects), [picks, settings.aspects]), timing = useMemo(() => natal.data && !natal.busy && picks.length > 1 ? timingFor(picks, natal.data, c.input, settings.transits, settings.aspects) : undefined, [picks, natal.data, natal.busy, c.input, settings]);
  const found = useJob(timing ? { kind: "transits", query: timing.query } : null), dates: Pick[] = timing && found.data && !found.busy ? found.data.bars.filter((b) => b.leave >= timing.query.from && b.enter <= timing.query.to && !picks.some((p) => p.code === barPick(b).code)).sort((a, b) => (a.exact[0] ?? a.closest.jd) - (b.exact[0] ?? b.closest.jd)).slice(0, 12).map(barPick) : [];
  return { links, dates, about: timing?.about, busy: !!timing && found.busy };
}
/** The chosen things and their relations, as the assistant is told them. */
export const selectionFacts = (picks: Pick[], r: Omit<ReturnType<typeof useRelations>, "busy">) => [
  `The question is about ${picks.length === 1 ? "this, which they have" : "these together, which they have"} chosen on the screen:`, ...picks.map((p) => `[${p.code}] ${p.label}: ${p.detail}`),
  ...(r.links.length ? ["How they relate, as the app worked it out:", ...r.links.map((l) => `[${l.code}] ${l.label}: ${l.text}`)] : []), ...(r.dates.length ? [`${r.about}:`, ...r.dates.map((p) => `[${p.code}] ${p.label}: ${p.detail}`)] : []),
].join("\n");
