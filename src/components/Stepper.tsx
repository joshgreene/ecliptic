"use client";
import { addMonths, msToJd } from "@/lib/time";
/** Moves a date by a year, month, day or hour. `home` is an extra button, such as the birth moment. */
export function Stepper({ at, onDate, home }: { at: number; onDate: (jd: number) => void; home?: { name: string; jd: number } }) {
  return <div className={home ? "stepper noprint two-home" : "stepper noprint"}>
    {([["−", "Back", -1], ["+", "Forward", 1]] as const).map(([sign, word, n]) => ([["Year", "a year", () => addMonths(at, 12 * n)], ["Month", "a month", () => addMonths(at, n)], ["Day", "a day", () => at + n], ["Hour", "an hour", () => at + n / 24]] as const).map(([unit, text, to]) => <button key={sign + unit} className="btn" aria-label={`${word} ${text}`} onClick={() => onDate(to())}>{sign} {unit}</button>))}
    {home && <button className="btn home" onClick={() => onDate(home.jd)}>{home.name}</button>}<button className="btn now" onClick={() => onDate(msToJd(Date.now()))}>Now</button></div>;
}
