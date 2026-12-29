// Builds the place search file from GeoNames data (CC BY), largest places first.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const all = createRequire(import.meta.url)("all-the-cities");
const rows = all.filter((c) => c.population >= 1000).sort((a, b) => b.population - a.population)
  .map((c) => [c.name, /^[A-Z]{2,3}$/.test(c.adminCode) ? c.adminCode : "", c.country, +c.loc.coordinates[1].toFixed(4), +c.loc.coordinates[0].toFixed(4)]);
writeFileSync("public/places.json", JSON.stringify(rows));
