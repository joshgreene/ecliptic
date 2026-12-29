// Finds where the J2000 ecliptic crosses the official constellation borders,
// using the boundary table in Astronomy Engine (MIT). Prints src/engine/iau.json.
import * as A from "astronomy-engine";
const eps = 23.4392911 * Math.PI / 180;
const at = (lon) => {
  const l = lon * Math.PI / 180, x = Math.cos(l), y = Math.sin(l) * Math.cos(eps), z = Math.sin(l) * Math.sin(eps);
  return A.Constellation(((Math.atan2(y, x) * 12 / Math.PI) + 24) % 24, Math.asin(z) * 180 / Math.PI).name;
};
const NAME = { Capricornus: "capricorn", Scorpius: "scorpio" };
const out = [];
for (let d = 0; d < 360; d += 0.25) {
  if (at(d) === at(d + 0.25)) continue;
  let a = d, b = d + 0.25; const from = at(a);
  while (b - a > 1e-7) { const m = (a + b) / 2; if (at(m) === from) a = m; else b = m; }
  const n = at(b); out.push({ sign: NAME[n] ?? n.toLowerCase(), start: +b.toFixed(4) });
}
const i = out.findIndex((s) => s.sign === "aries");
console.log(JSON.stringify([...out.slice(i), ...out.slice(0, i)]));
