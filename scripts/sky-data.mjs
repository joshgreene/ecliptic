// Rebuilds public/sky.json and public/world.json. Only needed to change what they hold: the results are kept in the repository.
//   npm pack d3-celestial@0.7.35 world-atlas@2.0.2 topojson-client@3.1.0, unpack each, then:
//   node scripts/sky-data.mjs <d3-celestial folder> <world-atlas folder> <topojson-client folder>
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const [sky, world, topo] = process.argv.slice(2).map((p) => resolve(p)), get = (n) => JSON.parse(readFileSync(`${sky}/data/${n}.json`, "utf8")).features, r = (x, n = 2) => +(+x).toFixed(n), ra = (x) => r((+x + 360) % 360);
const names = JSON.parse(readFileSync(`${sky}/data/starnames.json`, "utf8"));
// Right ascension and declination for J2000 in degrees, brightness, then a name when the star has a common one.
const stars = get("stars.6").sort((a, b) => a.properties.mag - b.properties.mag).map((f) => { const n = names[f.id]?.name; return [ra(f.geometry.coordinates[0]), r(f.geometry.coordinates[1]), r(f.properties.mag, 1), ...(n && f.properties.mag < 4 ? [n] : [])]; });
const flat = (lines) => lines.map((l) => l.flatMap(([a, d]) => [ra(a), r(d)]));
const figures = Object.fromEntries(get("constellations.lines").map((f) => [f.id, flat(f.geometry.coordinates)]));
const borders = get("constellations.borders").flatMap((f) => flat(f.geometry.coordinates));
const constellations = get("constellations").map((f) => [f.properties.name, ra(f.geometry.coordinates[0]), r(f.geometry.coordinates[1]), +f.properties.rank]);
writeFileSync("public/sky.json", JSON.stringify({ stars, figures, borders, constellations }));

const { mesh, feature } = createRequire(`${topo}/`)(`${topo}/dist/topojson-client.js`), w = JSON.parse(readFileSync(`${world}/countries-50m.json`, "utf8")), c = w.objects.countries;
/** Longitude and latitude as an SVG path with north up, to a tenth of a degree. A shape across the date line is drawn whole on both sides, and the map's edge cuts it. */
const path = (lines, close) => lines.map((l) => {
  let turn = 0; const u = l.map(([x, y], i) => { if (i) { const d = x - l[i - 1][0]; if (d > 180) turn -= 360; if (d < -180) turn += 360; } return [x + turn, y]; });
  if (close && turn) u.push([u.at(-1)[0], -90], [u[0][0], -90]); // Antarctica goes right round, so it is closed along the bottom.
  const xs = u.map((p) => p[0]), one = (by) => { let last = ""; const pts = u.map(([x, y]) => `${r(x + by, 1)} ${r(-y, 1)}`).filter((p) => p !== last && ((last = p), true)); return pts.length > (close ? 3 : 1) ? `M${pts.join("L")}${close ? "z" : ""}` : ""; };
  return one(0) + (Math.min(...xs) < -180 ? one(360) : "") + (Math.max(...xs) > 180 ? one(-360) : "");
}).join("");
const land = feature(w, w.objects.land), shapes = (land.features ?? [land]).flatMap((f) => f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat();
writeFileSync("public/world.json", JSON.stringify({ land: path(shapes, true), borders: path(mesh(w, c, (a, b) => a !== b).coordinates) }));
