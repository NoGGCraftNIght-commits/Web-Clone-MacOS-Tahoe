// Generates assets/map/land.js and assets/map/cities.js (run once, output is committed).
//   npm i world-atlas@2 topojson-client@3 topojson-simplify@3 city-timezones && node tools/build-map.mjs
// Land: Natural Earth 1:50m (public domain) via world-atlas. Cities: simplemaps basic (CC BY 4.0) via city-timezones.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { feature } from "topojson-client";
import { presimplify, simplify } from "topojson-simplify";

const require = createRequire(import.meta.url);
const out = new URL("../assets/map/", import.meta.url);

// Equirectangular, 4 px per degree, cropped to 84°N … 66°S (same constants as js/worldmap.js).
const W = 1440, LAT_MAX = 84, LAT_MIN = -66;
const H = (LAT_MAX - LAT_MIN) * 4;
const px = (lon, lat) => [((lon + 180) / 360) * W, ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * H];

// Visvalingam simplification (~22k points) and integer pixels with relative commands keep the file ~100 KB.
const land = feature(simplify(presimplify(require("world-atlas/land-50m.json")), 0.01), "land");
let d = "";
for (const poly of land.features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates))) {
  for (const ring of poly) {
    const pts = [];
    for (const [lon, lat] of ring) {
      const [x, y] = px(lon, Math.max(LAT_MIN - 2, Math.min(LAT_MAX + 2, lat))).map(Math.round);
      const last = pts[pts.length - 1];
      if (!last || last[0] !== x || last[1] !== y) pts.push([x, y]);
    }
    if (pts.length < 4) continue;
    d += "M" + pts[0].join(" ");
    for (let i = 1; i < pts.length; i++) d += "l" + (pts[i][0] - pts[i - 1][0]) + " " + (pts[i][1] - pts[i - 1][1]);
    d += "z";
  }
}
d = d.replace(/ -/g, "-");
writeFileSync(new URL("land.js", out), `// Natural Earth 1:50m land (public domain), equirectangular ${W}x${H}, 84N-66S.\nwindow.TahoeLand={w:${W},h:${H},latMax:${LAT_MAX},latMin:${LAT_MIN},d:"${d}"};\n`);

// Cities: every city >= 100k inhabitants plus the largest city of every time zone.
// Source data marks Kosovo and Somaliland with -99 instead of an ISO code.
const all = require("city-timezones/data/cityMap.json")
  .map((c) => (typeof c.iso2 === "string" ? c : { ...c, iso2: c.timezone === "Europe/Belgrade" ? "XK" : "SO" }))
  .filter((c) => c.timezone && c.iso2);
const keep = new Map();
for (const c of all) if (+c.pop >= 100000) keep.set(c.city + c.iso2, c);
const bestPerZone = {};
for (const c of all) if (!bestPerZone[c.timezone] || +c.pop > +bestPerZone[c.timezone].pop) bestPerZone[c.timezone] = c;
for (const c of Object.values(bestPerZone)) keep.set(c.city + c.iso2, c);
const rows = [...keep.values()]
  .sort((a, b) => +b.pop - +a.pop)
  .map((c) => [c.city, c.iso2, Math.round(c.lat * 100) / 100, Math.round(c.lng * 100) / 100, c.timezone]);
writeFileSync(new URL("cities.js", out), `// City list: simplemaps World Cities Basic (CC BY 4.0, https://simplemaps.com/data/world-cities) via npm city-timezones.\n// [name, iso2, lat, lon, IANA zone], sorted by population.\nwindow.TahoeCities=${JSON.stringify(rows)};\n`);
console.log("land.js", d.length, "chars;", "cities", rows.length);
