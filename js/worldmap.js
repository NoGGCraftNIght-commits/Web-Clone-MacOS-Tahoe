(function () {
  "use strict";

  // Equirectangular map: Natural Earth land (assets/map/land.js) + exact IANA zones from tz-lookup (vendor/).
  const GRID = 0.5; // degrees per highlight cell
  let grid = null; // { zones: [], idx: Uint16Array, w, h }
  const regionNames = (() => { try { return new Intl.DisplayNames(["de"], { type: "region" }); } catch { return null; } })();

  const L = () => window.TahoeLand;
  const toXY = (lat, lon) => ({ x: (lon + 180) / 360, y: (L().latMax - lat) / (L().latMax - L().latMin) });
  const toLatLon = (fx, fy) => ({ lon: fx * 360 - 180, lat: L().latMax - fy * (L().latMax - L().latMin) });

  function country(iso2) {
    try { return (regionNames && regionNames.of(iso2)) || iso2; } catch { return iso2; }
  }

  function offsetMinutes(tz, date = new Date()) {
    try {
      const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(date).find((p) => p.type === "timeZoneName").value;
      const m = part.match(/GMT([+-])(\d{2}):?(\d{2})?/);
      return m ? (m[1] === "-" ? -1 : 1) * (parseInt(m[2], 10) * 60 + parseInt(m[3] || "0", 10)) : 0;
    } catch {
      return 0;
    }
  }

  function zoneName(tz) {
    try {
      return new Intl.DateTimeFormat("de-DE", { timeZone: tz, timeZoneName: "long" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName").value;
    } catch {
      return tz;
    }
  }

  function buildGrid() {
    if (grid) return grid;
    const w = Math.round(360 / GRID), h = Math.round((L().latMax - L().latMin) / GRID);
    const zones = [], lookup = new Map(), idx = new Uint16Array(w * h);
    for (let y = 0; y < h; y++) {
      const lat = L().latMax - (y + 0.5) * GRID;
      for (let x = 0; x < w; x++) {
        const z = window.tzlookup(lat, -180 + (x + 0.5) * GRID);
        let i = lookup.get(z);
        if (i === undefined) { i = zones.length; zones.push(z); lookup.set(z, i); }
        idx[y * w + x] = i;
      }
    }
    grid = { zones, idx, w, h };
    return grid;
  }

  const dist = (a, b, c, d) => {
    const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r;
    return x * x + y * y;
  };

  // Closest city: prefer the same IANA zone as the clicked point (ocean clicks take the nearest city).
  function nearestCity(lat, lon) {
    const zone = window.tzlookup(lat, lon);
    let best = null, bestD = Infinity, bestAny = null, bestAnyD = Infinity;
    for (const c of window.TahoeCities) {
      const d = dist(lat, lon, c[2], c[3]);
      if (d < bestAnyD) { bestAnyD = d; bestAny = c; }
      if (c[4] === zone && d < bestD) { bestD = d; best = c; }
    }
    return best || bestAny;
  }

  const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  function searchCities(q, limit = 8) {
    const f = fold(q.trim());
    if (!f) return [];
    const out = [];
    for (const c of window.TahoeCities) {
      if (fold(c[0]).startsWith(f)) out.push(c);
      if (out.length >= limit) break;
    }
    return out;
  }

  const cityLabel = (c) => `${c[0]} – ${country(c[1])}`;
  const cityObj = (c) => ({ city: c[0], country: c[1], lat: c[2], lon: c[3], timezone: c[4] });

  function create(container, initial, onPick) {
    const land = L();
    container.innerHTML = `<svg viewBox="0 0 ${land.w} ${land.h}" preserveAspectRatio="none" aria-hidden="true"><path class="land" d="${land.d}"/></svg>
      <canvas></canvas>
      <svg class="tz-pin" viewBox="0 0 22 30"><path d="M11 29s9-9.6 9-17A9 9 0 0 0 2 12c0 7.4 9 17 9 17z" fill="#ff3b30" stroke="#fff" stroke-width="1.5"/><circle cx="11" cy="12" r="3.4" fill="#fff"/></svg>`;
    const canvas = container.querySelector("canvas");
    const pin = container.querySelector(".tz-pin");
    const g = buildGrid();
    canvas.width = g.w;
    canvas.height = g.h;
    const ctx = canvas.getContext("2d");
    const offsets = g.zones.map((z) => offsetMinutes(z));

    function highlight(tz) {
      const off = offsetMinutes(tz);
      const img = ctx.createImageData(g.w, g.h);
      const dark = document.documentElement.getAttribute("data-theme") === "dark";
      const [r, gg, b, a] = dark ? [0, 145, 255, 95] : [0, 136, 255, 70];
      for (let i = 0; i < g.idx.length; i++) {
        if (offsets[g.idx[i]] !== off) continue;
        const p = i * 4;
        img.data[p] = r; img.data[p + 1] = gg; img.data[p + 2] = b; img.data[p + 3] = a;
      }
      ctx.putImageData(img, 0, 0);
    }

    function select(place, notify) {
      const { x, y } = toXY(place.lat, place.lon);
      pin.style.left = x * 100 + "%";
      pin.style.top = y * 100 + "%";
      highlight(place.timezone);
      if (notify) onPick(place);
    }

    container.addEventListener("click", (e) => {
      const r = container.getBoundingClientRect();
      const { lat, lon } = toLatLon((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      const c = nearestCity(lat, lon);
      if (c) select(cityObj(c), true);
    });

    select(initial, false);
    return { select: (place) => select(place, false) };
  }

  window.TahoeWorldMap = { create, nearestCity, searchCities, cityLabel, cityObj, country, zoneName, offsetMinutes };
})();
