(function () {
  "use strict";

  // Apple's original artwork, served (and cached) by server.py from Apple's App Store CDN.
  const REAL = new Set(["safari", "mail", "maps", "photos", "messages", "facetime", "phone", "contacts", "reminders", "notes",
    "freeform", "tv", "music", "podcasts", "books", "calculator", "weather", "clock", "preview", "passwords", "stocks", "home",
    "findmy", "voicememos", "translate", "shortcuts", "journal", "files", "xcode", "imovie", "garageband"]);
  const PRESHAPED = new Set(["xcode", "imovie", "garageband"]); // Mac artwork already contains the icon shape
  const online = location.protocol.startsWith("http");
  let seq = 0;

  function gear(cx, cy, rOut, rIn, teeth) {
    let d = "";
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a = i * step;
      [[rIn, -0.5], [rIn, -0.27], [rOut, -0.16], [rOut, 0.16], [rIn, 0.27]].forEach(([r, f], j) => {
        const x = cx + r * Math.cos(a + f * step), y = cy + r * Math.sin(a + f * step);
        d += (i === 0 && j === 0 ? "M" : "L") + x.toFixed(2) + " " + y.toFixed(2);
      });
    }
    return d + "Z";
  }

  const lg = (id, a, b, x2 = 0, y2 = 1) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

  // Full-bleed 100×100 artwork; the squircle mask in CSS gives the macOS shape.
  const ART = {
    finder: (u) => `<defs>${lg(u + "a", "#2fa8ff", "#0c63e6")}${lg(u + "b", "#fbfdff", "#d3e7fd")}</defs>
      <rect width="100" height="100" fill="url(#${u}b)"/>
      <path d="M0 0H58C56 15 52.5 29 48 41 46 47 43.5 51.5 41 55.5L51.5 57.5C50 70 51 85 54.5 100H0Z" fill="url(#${u}a)"/>
      <path d="M30.5 29v12M72 29v12" stroke="#0d2342" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M21 66.5C37 80.5 63 80.5 80 66.5" stroke="#0d2342" stroke-width="4.4" fill="none" stroke-linecap="round"/>`,
    settings: (u) => `<defs>${lg(u + "a", "#f4f4f7", "#c4c4ca")}${lg(u + "b", "#9a9aa0", "#56565b")}${lg(u + "c", "#7d7d83", "#4a4a4f")}</defs>
      <rect width="100" height="100" fill="url(#${u}a)"/>
      <path d="${gear(50, 50, 41, 34.5, 18)}" fill="url(#${u}b)"/>
      <circle cx="50" cy="50" r="27" fill="#dcdce1"/><circle cx="50" cy="50" r="24" fill="#c7c7cc"/>
      <path d="${gear(50, 50, 19, 15, 10)}" fill="url(#${u}c)"/><circle cx="50" cy="50" r="6" fill="#d8d8dd"/>`,
    appstore: (u) => `<defs>${lg(u + "a", "#1ccaff", "#1170f6")}</defs><rect width="100" height="100" fill="url(#${u}a)"/>
      <path d="M31 72 52 35.5M48 35.5 69 72M25.5 61.5h49" stroke="#fff" stroke-width="7.2" stroke-linecap="round"/>`,
    terminal: (u) => `<defs>${lg(u + "a", "#3a3a3d", "#161618")}</defs><rect width="100" height="100" fill="url(#${u}a)"/>
      <rect x="6" y="6" width="88" height="88" rx="17" fill="none" stroke="#ffffff" stroke-opacity=".08" stroke-width="2"/>
      <path d="M22 28 34 37.5 22 47M39 48h16" stroke="#f2f2f7" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    activity: (u) => `<defs>${lg(u + "a", "#2c2c2e", "#0b0b0c")}</defs><rect width="100" height="100" fill="url(#${u}a)"/>
      <path d="M14 30h72M14 50h72M14 70h72" stroke="#30d158" stroke-opacity=".18" stroke-width="1.5"/>
      <path d="M12 60h18l7-22 9 40 9-48 8 34 5-10h20" stroke="#30d158" stroke-width="5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`,
    textedit: (u) => `<defs>${lg(u + "a", "#f2f2f5", "#d1d1d6")}</defs><rect width="100" height="100" fill="url(#${u}a)"/>
      <rect x="22" y="12" width="56" height="76" rx="5" fill="#fff" stroke="#d6d6db"/>
      <path d="M31 30h38M31 40h38M31 50h38M31 60h24" stroke="#a1a1a6" stroke-width="3" stroke-linecap="round"/>
      <path d="M57 74 80 38l6 4-23 36-8 3z" fill="#3a3a3c"/><path d="M57 74l-2 7 6-3z" fill="#d4a62a"/>`,
    apps: (u) => {
      const c = ["#ff453a", "#ff9f0a", "#ffd60a", "#30d158", "#64d2ff", "#0a84ff", "#5e5ce6", "#bf5af2", "#ff375f"];
      return `<defs>${lg(u + "a", "#fbfbfd", "#dcdce2")}</defs><rect width="100" height="100" fill="url(#${u}a)"/>` +
        c.map((col, i) => `<rect x="${18 + (i % 3) * 23}" y="${18 + Math.floor(i / 3) * 23}" width="18" height="18" rx="5.5" fill="${col}"/>`).join("");
    },
    calendar: () => {
      const d = new Date();
      const tz = window.TahoeState ? window.TahoeState.get().region.timezone : undefined;
      const fmt = (o) => { try { return new Intl.DateTimeFormat("de-DE", { ...o, timeZone: tz }).format(d); } catch { return new Intl.DateTimeFormat("de-DE", o).format(d); } };
      return `<rect width="100" height="100" fill="#fff"/>
      <text x="50" y="30" text-anchor="middle" font-family="-apple-system,'Inter Tahoe',sans-serif" font-size="17" font-weight="600" fill="#ff3b30">${fmt({ weekday: "short" }).replace(".", "").toUpperCase()}</text>
      <text x="50" y="80" text-anchor="middle" font-family="-apple-system,'Inter Tahoe',sans-serif" font-size="52" font-weight="400" fill="#1c1c1e" letter-spacing="-2">${fmt({ day: "numeric" })}</text>`;
    },
    generic: (u) => `<defs>${lg(u + "a", "#9ea4ae", "#5d636d")}</defs><rect width="100" height="100" fill="url(#${u}a)"/>
      <path d="M31 72 52 35.5M48 35.5 69 72M25.5 61.5h49" stroke="#fff" stroke-opacity=".9" stroke-width="5" stroke-linecap="round"/>`,
    // Offline fallbacks for the real artwork
    safari: (u) => `<defs>${lg(u + "a", "#26b1ff", "#0d5fe0")}</defs><rect width="100" height="100" fill="#f7f7f9"/>
      <circle cx="50" cy="50" r="40" fill="url(#${u}a)"/>
      <g stroke="#fff" stroke-opacity=".7" stroke-width="1.4">${Array.from({ length: 36 }, (_, i) => { const a = (i * Math.PI) / 18; return `<path d="M${(50 + 35 * Math.cos(a)).toFixed(1)} ${(50 + 35 * Math.sin(a)).toFixed(1)}L${(50 + 38 * Math.cos(a)).toFixed(1)} ${(50 + 38 * Math.sin(a)).toFixed(1)}"/>`; }).join("")}</g>
      <path d="M68 28 54 54 46 46z" fill="#ff3b30"/><path d="M32 72 46 46 54 54z" fill="#fff"/>`,
    mail: (u) => `<defs>${lg(u + "a", "#2da5ff", "#0a5ae8")}</defs><rect width="100" height="100" fill="url(#${u}a)"/>
      <rect x="17" y="28" width="66" height="45" rx="7" fill="#fff"/><path d="M19 31 50 54 81 31" stroke="#b9d6f7" stroke-width="3.5" fill="none" stroke-linejoin="round"/>`,
    maps: () => `<rect width="100" height="100" fill="#e9f2df"/><path d="M0 70 100 30V48L0 88z" fill="#ffd25e"/>
      <path d="M58 0h18L42 100H24z" fill="#fff"/><path d="M0 0h40L0 36z" fill="#9fd98a"/>
      <circle cx="50" cy="56" r="17" fill="#fff"/><circle cx="50" cy="56" r="14" fill="#0a84ff"/><path d="M50 46 58 64 50 60 42 64z" fill="#fff"/>`,
    photos: () => {
      const c = ["#ffcc00", "#ff9500", "#ff3b30", "#ff2d92", "#af52de", "#5856d6", "#007aff", "#34c759"];
      return `<rect width="100" height="100" fill="#fff"/>` + c.map((col, i) => `<ellipse cx="50" cy="31" rx="11" ry="19" fill="${col}" fill-opacity=".85" transform="rotate(${i * 45} 50 50)" style="mix-blend-mode:multiply"/>`).join("");
    },
    contacts: (u) => `<defs>${lg(u + "a", "#e9e9ee", "#c8c8ce")}</defs><rect width="100" height="100" fill="url(#${u}a)"/>
      <circle cx="50" cy="50" r="30" fill="#fff" fill-opacity=".7"/><circle cx="50" cy="42" r="11" fill="#8e8e93"/><path d="M29 70c3-11 12-15 21-15s18 4 21 15" fill="#8e8e93"/>`,
    reminders: () => `<rect width="100" height="100" fill="#fff"/>` +
      [["#0a84ff", 28], ["#ff3b30", 50], ["#ff9f0a", 72]].map(([c, y]) => `<circle cx="25" cy="${y}" r="7" fill="none" stroke="${c}" stroke-width="4"/><path d="M40 ${y}h42" stroke="#d1d1d6" stroke-width="2.5"/>`).join(""),
    notes: (u) => `<defs>${lg(u + "a", "#ffe066", "#ffc400")}</defs><rect width="100" height="100" fill="#fff"/><rect width="100" height="24" fill="url(#${u}a)"/>
      <path d="M12 44h76M12 60h76M12 76h76" stroke="#c7c7cc" stroke-width="2" stroke-dasharray="2 3"/>`,
    music: () => `<rect width="100" height="100" fill="#fff"/><path d="M40 70V30l32-7v38" stroke="#111" stroke-width="5.5" fill="none" stroke-linejoin="round"/>
      <ellipse cx="33" cy="71" rx="9" ry="7.5" fill="#111"/><ellipse cx="65" cy="62" rx="9" ry="7.5" fill="#111"/>`,
    calculator: (u) => `<defs>${lg(u + "a", "#3f3f42", "#1c1c1e")}</defs><rect width="100" height="100" fill="url(#${u}a)"/>` +
      Array.from({ length: 12 }, (_, i) => `<circle cx="${25 + (i % 4) * 17}" cy="${33 + Math.floor(i / 4) * 17}" r="6.5" fill="${i % 4 === 3 ? "#ff9f0a" : "#a5a5aa"}"/>`).join(""),
    preview: (u) => `<defs>${lg(u + "a", "#7fd3ff", "#2a8cf3")}</defs><rect width="100" height="100" fill="#eef1f5"/>
      <rect x="16" y="20" width="56" height="44" rx="5" fill="url(#${u}a)"/><path d="M16 56 34 40l13 12 9-8 16 14v1a5 5 0 0 1-5 5H21a5 5 0 0 1-5-5z" fill="#3fb35a"/>
      <circle cx="64" cy="63" r="15" fill="#fff" fill-opacity=".55" stroke="#3a3a3c" stroke-width="4.5"/><path d="M75 74l11 11" stroke="#3a3a3c" stroke-width="7" stroke-linecap="round"/>`,
    weather: (u) => `<defs>${lg(u + "a", "#2c86ff", "#7cc7ff")}</defs><rect width="100" height="100" fill="url(#${u}a)"/>
      <circle cx="62" cy="38" r="15" fill="#ffd60a"/><path d="M28 72h40a12 12 0 0 0 0-24 16 16 0 0 0-30-3 13 13 0 0 0-10 27z" fill="#fff"/>`,
    clock: () => `<rect width="100" height="100" fill="#fff"/>` +
      Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return `<circle cx="${(50 + 38 * Math.sin(a)).toFixed(1)}" cy="${(50 - 38 * Math.cos(a)).toFixed(1)}" r="2.2" fill="#1c1c1e"/>`; }).join("") +
      `<path d="M50 50 35 39M50 50 66 32" stroke="#1c1c1e" stroke-width="5" stroke-linecap="round"/><path d="M50 62V26" stroke="#ff9500" stroke-width="2"/><circle cx="50" cy="50" r="3.5" fill="#ff9500"/>`,
  };
  ["messages", "facetime", "phone"].forEach((k) => {
    ART[k] = (u) => `<defs>${lg(u + "a", "#5df27a", "#22c143")}</defs><rect width="100" height="100" fill="url(#${u}a)"/>`;
  });

  function art(key, size) {
    const u = "ti" + ++seq;
    const draw = ART[key] || ART.generic;
    return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${draw(u)}</svg>`;
  }

  /**
   * App icon in the macOS icon grid (shape = 80.5 % of the tile, soft shadow, glass rim).
   * opts.src: external artwork URL (App Store), opts.shaped: artwork already rounded (Mac apps).
   */
  function app(key, size = 64, opts = {}) {
    const src = opts.src || (online && REAL.has(key) ? `/api/icon/${key}.png` : "");
    const shaped = opts.shaped ?? PRESHAPED.has(key);
    if (src && shaped) {
      return `<span class="appicon preshaped" style="--s:${size}px"><img src="${src}" alt="" draggable="false" data-key="${key}" onerror="TahoeIcons.fail(this)"></span>`;
    }
    const inner = src
      ? `<img src="${src}" alt="" draggable="false" data-key="${key}" onerror="TahoeIcons.fail(this)">`
      : art(key, size);
    return `<span class="appicon" style="--s:${size}px"><span class="shape">${inner}</span></span>`;
  }

  function fail(img) {
    const key = img.getAttribute("data-key") || "generic";
    const box = img.closest(".appicon");
    if (!box) return;
    const size = parseFloat(box.style.getPropertyValue("--s")) || 64;
    box.classList.remove("preshaped");
    box.innerHTML = `<span class="shape">${art(key, size)}</span>`;
  }

  // Free-form icons (folders, documents, trash) — not squircles.
  function file(kind, size = 64) {
    const u = "tf" + ++seq;
    const s = `width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true" class="fileicon"`;
    if (kind.startsWith("folder")) {
      const glyphs = {
        "folder-downloads": '<path d="M50 50v18M41 60l9 9 9-9" stroke-width="4.5"/>',
        "folder-documents": '<path d="M42 50h11l7 7v13H42z" stroke-width="3.5"/>',
        "folder-desktop": '<rect x="37" y="50" width="26" height="17" rx="2.5" stroke-width="3.5"/><path d="M45 72h10" stroke-width="3.5"/>',
        "folder-apps": '<path d="M42 70 50 50l8 20M44.5 64h11" stroke-width="3.5"/>',
        "folder-pictures": '<rect x="37" y="50" width="26" height="20" rx="3" stroke-width="3.5"/><path d="M38 67l8-7 6 5 4-3 7 6" stroke-width="3"/>',
        "folder-music": '<path d="M46 70V52l14-3v17" stroke-width="3.5"/><circle cx="43" cy="70" r="3.5" fill="#1f6fc8"/><circle cx="57" cy="66" r="3.5" fill="#1f6fc8"/>',
        "folder-home": '<path d="M38 60 50 50l12 10M41 58v12h18V58" stroke-width="3.5"/>',
      };
      return `<svg ${s}><defs>${lg(u + "a", "#7cc4fb", "#3d97ec")}${lg(u + "b", "#a6d8ff", "#5fb1f7")}</defs>
        <path d="M10 26c0-4 3-7 7-7h20c2.4 0 4 .9 5.5 2.6L47 26h36c4 0 7 3 7 7v44c0 4-3 7-7 7H17c-4 0-7-3-7-7z" fill="url(#${u}a)"/>
        <path d="M8 38c0-4 3-7 7-7h70c4 0 7 3 7 7v41c0 4-3 7-7 7H15c-4 0-7-3-7-7z" fill="url(#${u}b)"/>
        <path d="M8.5 38c0-3.7 3-6.5 6.5-6.5h70c3.6 0 6.5 2.8 6.5 6.5" stroke="#fff" stroke-opacity=".55" stroke-width="1.2" fill="none"/>
        <g fill="none" stroke="#1f6fc8" stroke-opacity=".75" stroke-linecap="round" stroke-linejoin="round">${glyphs[kind] || ""}</g></svg>`;
    }
    if (kind === "trash" || kind === "trash-full") {
      const paper = kind === "trash-full"
        ? `<path d="M30 30c4-9 13-13 22-10 7-6 18-3 20 6l-4 6H32z" fill="#f2f2f7" stroke="#c7c7cc"/><path d="M38 28c6-4 14-3 18 1" stroke="#c7c7cc" fill="none"/>`
        : "";
      return `<svg ${s}><defs>${lg(u + "a", "#f9f9fb", "#c9cbd1")}${lg(u + "b", "#ffffff", "#e3e4e8")}</defs>${paper}
        <path d="M22 30h56l-5.5 56c-.4 3.6-3.3 6-6.9 6H34.4c-3.6 0-6.5-2.4-6.9-6z" fill="url(#${u}a)" fill-opacity=".92" stroke="#a9acb4" stroke-width="1.2"/>
        <g stroke="#9a9ea8" stroke-width="2.2" stroke-linecap="round" opacity=".75"><path d="M36 40l2 44M50 40v44M64 40l-2 44"/></g>
        <ellipse cx="50" cy="30" rx="29" ry="5.5" fill="url(#${u}b)" stroke="#a9acb4" stroke-width="1.2"/></svg>`;
    }
    const ext = { "doc-html": "HTML", "doc-image": "", "doc-md": "MD", "doc-text": "TXT", "doc-pdf": "PDF", "doc-zip": "ZIP" }[kind];
    const body = kind === "doc-image"
      ? `<rect x="28" y="36" width="44" height="34" rx="3" fill="#7cc7ff"/><path d="M28 64l12-12 9 8 7-6 16 14v2H28z" fill="#3fb35a"/><circle cx="62" cy="45" r="4" fill="#ffd60a"/>`
      : `<path d="M30 40h40M30 48h40M30 56h40M30 64h26" stroke="#c7c7cc" stroke-width="2.5" stroke-linecap="round"/>`;
    return `<svg ${s}><path d="M20 8h42l20 20v60a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4z" fill="#fff" stroke="#c9c9ce" stroke-width="1.5"/>
      <path d="M62 8v16a4 4 0 0 0 4 4h16" fill="#eceef2" stroke="#c9c9ce" stroke-width="1.5"/>${body}
      ${ext ? `<text x="49" y="84" text-anchor="middle" font-family="-apple-system,'Inter Tahoe',sans-serif" font-size="11" font-weight="700" fill="#8e8e93">${ext}</text>` : ""}</svg>`;
  }

  // SF-Symbols-like glyphs, 24×24, drawn with currentColor. "f:" = filled.
  const G = {
    wifi: '<path d="M3.2 9.3a12.4 12.4 0 0 1 17.6 0M6.4 12.6a7.8 7.8 0 0 1 11.2 0M9.6 15.8a3.3 3.3 0 0 1 4.8 0"/><circle cx="12" cy="19" r="1.5" fill="currentColor" stroke="none"/>',
    controlcenter: '<rect x="3" y="4.5" width="18" height="6" rx="3"/><circle cx="16.4" cy="7.5" r="1.7" fill="currentColor"/><rect x="3" y="13.5" width="18" height="6" rx="3"/><circle cx="7.6" cy="16.5" r="1.7" fill="currentColor"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    "chevron-left": '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    "chevron-right": '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
    "chevron-down": '<path d="m6 9.5 6 6 6-6"/>',
    "chevron-up": '<path d="m6 14.5 6-6 6 6"/>',
    "chevron-updown": '<path d="m8 9.5 4-4 4 4M8 14.5l4 4 4-4"/>',
    sidebar: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M9.5 5v14M5.5 8.5h1.5M5.5 11h1.5"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r=".9" fill="currentColor"/><circle cx="4.8" cy="12" r=".9" fill="currentColor"/><circle cx="4.8" cy="17.5" r=".9" fill="currentColor"/>',
    columns: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M9 5v14M15 5v14"/>',
    share: '<path d="M12 3.5v11M8.3 7.2 12 3.5l3.7 3.7M8.5 10H7a1.8 1.8 0 0 0-1.8 1.8v6.9c0 1 .8 1.8 1.8 1.8h10c1 0 1.8-.8 1.8-1.8v-6.9c0-1-.8-1.8-1.8-1.8h-1.5"/>',
    tag: '<path d="M3.5 12.4V5.3c0-1 .8-1.8 1.8-1.8h7.1l8.2 8.2c.7.7.7 1.8 0 2.5l-6.4 6.4c-.7.7-1.8.7-2.5 0z"/><circle cx="8" cy="8" r="1.2" fill="currentColor"/>',
    ellipsis: '<circle cx="6" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="18" cy="12" r="1.4" fill="currentColor"/>',
    "ellipsis-circle": '<circle cx="12" cy="12" r="8.8"/><circle cx="8" cy="12" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/><circle cx="16" cy="12" r="1.1" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    xmark: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    reload: '<path d="M19 12a7 7 0 1 1-2.1-5M19 4.5v4h-4"/>',
    lock: '<rect x="5.5" y="10.5" width="13" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    house: '<path d="M4 11.5 12 4.5l8 7M6.5 9.5v10h11v-10M10 19.5v-5h4v5"/>',
    clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.5V12l3 2"/>',
    doc: '<path d="M7 3.5h6.5L18 8v11.5c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1v-15c0-.6.4-1 1-1z"/><path d="M13.5 3.5V8H18"/>',
    display: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20.5h6M12 16.5v4"/>',
    download: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.5v8M8.5 12.5 12 16l3.5-3.5"/>',
    apps: '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M8.6 16.5 12 7.5l3.4 9M9.8 13.5h4.4"/>',
    icloud: '<path d="M7.2 18.5h10.3a4 4 0 0 0 .5-8 5.6 5.6 0 0 0-10.7-1.2 4.7 4.7 0 0 0-.1 9.2z"/>',
    airdrop: '<path d="M7.5 16.5a6.4 6.4 0 1 1 9 0M4.8 19.2a10.2 10.2 0 1 1 14.4 0M10 13.9a2.8 2.8 0 1 1 4 0"/><circle cx="12" cy="12" r=".9" fill="currentColor"/>',
    globe: '<circle cx="12" cy="12" r="8.6"/><ellipse cx="12" cy="12" rx="3.8" ry="8.6"/><path d="M3.6 12h16.8M5 7.5h14M5 16.5h14"/>',
    trash: '<path d="M4.5 7h15M9.5 7V5.2c0-.6.4-1 1-1h3c.6 0 1 .4 1 1V7M6.8 7l.9 12.2c.1.8.7 1.3 1.5 1.3h5.6c.8 0 1.4-.5 1.5-1.3L17.2 7"/>',
    disk: '<rect x="3" y="8" width="18" height="8.5" rx="2.5"/><circle cx="17.2" cy="12.25" r=".9" fill="currentColor"/>',
    folder: '<path d="M3.5 7.5c0-1.1.9-2 2-2h4l2 2h7c1.1 0 2 .9 2 2v8c0 1.1-.9 2-2 2h-13c-1.1 0-2-.9-2-2z"/>',
    bluetooth: '<path d="m7 8 10 8-5 4.5v-17L17 8 7 16"/>',
    moon: '<path d="M20 14.6A8.4 8.4 0 0 1 9.4 4a8.4 8.4 0 1 0 10.6 10.6z" fill="currentColor" stroke="none"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.3M12 18.9v2.3M2.8 12h2.3M18.9 12h2.3M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M5.5 18.5l1.6-1.6M16.9 7.1l1.6-1.6"/>',
    speaker: '<path d="M4 9.4h3.2L12 5.5v13l-4.8-3.9H4z" fill="currentColor" stroke="none"/><path d="M15.2 9.2a4 4 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8"/>',
    play: '<path d="M8 5.2v13.6L18.8 12z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
    forward: '<path d="M3.5 6.5v11l8-5.5zM12 6.5v11l8-5.5z" fill="currentColor" stroke="none"/>',
    backward: '<path d="M20.5 6.5v11l-8-5.5zM12 6.5v11L4 12z" fill="currentColor" stroke="none"/>',
    mirroring: '<rect x="3" y="4.5" width="13" height="9.5" rx="2"/><rect x="8" y="10" width="13" height="9.5" rx="2" fill="currentColor" fill-opacity=".25"/>',
    stage: '<rect x="8.5" y="5" width="12.5" height="14" rx="2"/><path d="M3.5 7v3M3.5 12.5v3"/>',
    person: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c0-3.9 3.1-6.5 7-6.5s7 2.6 7 6.5"/>',
    people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c0-3.4 2.7-5.6 6-5.6s6 2.2 6 5.6"/><circle cx="16.5" cy="9" r="2.6"/><path d="M16.8 13.9c2.5.2 4.2 2.2 4.2 5"/>',
    gear: `<path d="${gear(12, 12, 9, 7.2, 10)}"/><circle cx="12" cy="12" r="3"/>`,
    bell: '<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
    shield: '<path d="M12 3.5l7 2.7v5.5c0 4.4-3 7.6-7 8.8-4-1.2-7-4.4-7-8.8V6.2z"/>',
    hand: '<path d="M8 12V6.2a1.4 1.4 0 0 1 2.8 0V11M10.8 10.5V4.8a1.4 1.4 0 0 1 2.8 0v5.7M13.6 10.5V6a1.4 1.4 0 0 1 2.8 0v6.5M16.4 11a1.4 1.4 0 0 1 2.8 0v3.5a6.3 6.3 0 0 1-6.3 6.3h-.6a6 6 0 0 1-4.9-2.6L4.6 14a1.5 1.5 0 0 1 2.4-1.7L8 13.6"/>',
    key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h8.5M17 12v3M19.8 12v2.2"/>',
    at: '<circle cx="12" cy="12" r="3.8"/><path d="M15.8 9v4.3a2.6 2.6 0 0 0 5.2 0V12a9 9 0 1 0-3.6 7.2"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 9.5h.01M9.3 9.5h.01M12.6 9.5h.01M15.9 9.5h.01M18 9.5h.01M6.5 12.5h.01M9.8 12.5h.01M13.1 12.5h.01M16.4 12.5h.01M8 15h8"/>',
    mouse: '<rect x="7" y="3.5" width="10" height="17" rx="5"/><path d="M12 3.5v5"/>',
    trackpad: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 15.5h18M12 15.5V19"/>',
    info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v6"/><circle cx="12" cy="7.8" r=".9" fill="currentColor"/>',
    hourglass: '<path d="M7 3.8h10M7 20.2h10M8 3.8c0 4.2 8 4 8 8.2s-8 4-8 8.2M16 3.8c0 4.2-8 4-8 8.2s8 4 8 8.2"/>',
    appearance: '<circle cx="12" cy="12" r="8.6"/><path d="M12 3.4a8.6 8.6 0 0 1 0 17.2z" fill="currentColor"/>',
    dock: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><rect x="6.5" y="15" width="11" height="2.2" rx="1.1" fill="currentColor"/>',
    photo: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 17l5-5 4 4 2.5-2.5 5.5 5.5"/><circle cx="16" cy="9.3" r="1.6"/>',
    accessibility: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="7.6" r="1.2" fill="currentColor"/><path d="m7.5 10.2 4.5 1 4.5-1M12 11.2v3.3l-2.3 4M12 14.5l2.3 4"/>',
    location: '<path d="M19.5 4.5 4.5 11l6.8 1.7 1.7 6.8z" fill="currentColor" stroke-linejoin="round"/>',
    pin: '<path d="M12 21s6.5-6.1 6.5-11a6.5 6.5 0 1 0-13 0c0 4.9 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    star: '<path d="m12 3.8 2.5 5.3 5.8.7-4.3 4 1.1 5.8L12 16.8l-5.1 2.8L8 13.8l-4.3-4 5.8-.7z" fill="currentColor" stroke-linejoin="round"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M8 3v3.5M16 3v3.5"/>',
    note: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.8" cy="17.6" r="2.3"/><circle cx="16.8" cy="15.6" r="2.3"/>',
    envelope: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m3.8 7 8.2 6 8.2-6"/>',
    power: '<path d="M12 3.5v8M7 6.4a7.5 7.5 0 1 0 10 0"/>',
    sliders: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>',
    sparkles: '<path d="M10 3.5c.6 3.8 2.2 5.4 6 6-3.8.6-5.4 2.2-6 6-.6-3.8-2.2-5.4-6-6 3.8-.6 5.4-2.2 6-6zM18 14c.3 2 1.1 2.8 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.2 2.7-1 3-3z" fill="currentColor" stroke="none"/>',
    update: '<path d="M19 12a7 7 0 0 1-12.4 4.4M5 12a7 7 0 0 1 12.4-4.4M17.6 3.8v3.9h-3.9M6.4 20.2v-3.9h3.9"/>',
    square: '<rect x="4" y="4" width="16" height="16" rx="3.5"/>',
    "square-on-square": '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5C16 5.1 14.9 4 13.5 4h-7C5.1 4 4 5.1 4 6.5v7C4 14.9 5.1 16 6.5 16H8"/>',
    pencil: '<path d="m4.5 19.5 1-4.2L15.8 5a1.8 1.8 0 0 1 2.6 0l.6.6a1.8 1.8 0 0 1 0 2.6L8.7 18.5z"/>',
    compose: '<path d="M11.5 4.5H7A2.5 2.5 0 0 0 4.5 7v10A2.5 2.5 0 0 0 7 19.5h10a2.5 2.5 0 0 0 2.5-2.5v-4.5"/><path d="m10 14 .6-2.8 7.7-7.7a1.5 1.5 0 0 1 2.2 2.2l-7.7 7.7z"/>',
    checklist: '<path d="m4 7 1.6 1.6L8.5 5.6M4 15l1.6 1.6 2.9-3M11 7.2h9M11 15.2h9"/>',
    table: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M3.5 14.5h17M9.5 10v9"/>',
    textformat: '<path d="M4 18 8.2 7l4.3 11M5.6 14.2h5.2M14 18l3-7.5 3 7.5M14.9 16h4.2"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 17l5-5 4 4 2.5-2.5 5.5 5.5"/><circle cx="16" cy="9.3" r="1.6"/>',
    battery: '<rect x="2.5" y="7" width="17.5" height="10" rx="3"/><rect x="4.3" y="8.8" width="12.2" height="6.4" rx="1.6" fill="currentColor" stroke="none"/><path d="M22 10.3v3.4" stroke-width="1.8"/>',
    "arrow-up": '<path d="M12 19V5M6.5 10.5 12 5l5.5 5.5"/>',
    "arrow-right-circle": '<circle cx="12" cy="12" r="8.6"/><path d="M8 12h8M12.8 8.5 16.3 12l-3.5 3.5"/>',
    sidebarright: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M14.5 5v14"/>',
    heart: '<path d="M12 19.5s-7.5-4.4-7.5-10a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 5.6-7.5 10-7.5 10z"/>',
    shuffle: '<path d="M3.5 7h3.3c2 0 3.2 1 4.2 2.6l2 3.3c1 1.6 2.2 2.6 4.2 2.6h3.3M3.5 15.5h3.3c1.3 0 2.2-.4 3-1.2M13.4 8.2c.8-.8 1.7-1.2 3-1.2h3.6M18 5l2 2-2 2M18 13.5l2 2-2 2"/>',
    repeat: '<path d="M4 11V9.5A2.5 2.5 0 0 1 6.5 7H19l-2.5-2.5M20 13v1.5a2.5 2.5 0 0 1-2.5 2.5H5l2.5 2.5"/>',
    map: '<path d="M3.5 6.5 9 4.5l6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
    cloud: '<path d="M7.2 18.5h10.3a4 4 0 0 0 .5-8 5.6 5.6 0 0 0-10.7-1.2 4.7 4.7 0 0 0-.1 9.2z"/>',
    terminal: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="m7 9.5 3 2.5-3 2.5M12.5 15h4"/>',
    cpu: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3"/>',
    bolt: '<path d="M13 3 5.5 13.5H12L11 21l7.5-10.5H12z" fill="currentColor" stroke-linejoin="round"/>',
  };

  function glyph(name, size = 16, extraClass = "") {
    return `<svg class="glyph ${extraClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${G[name] || G.square}</svg>`;
  }

  // Colored rounded-square badges (System Settings sidebar style).
  function badge(name, color, size = 20) {
    return `<span class="badge-icon" style="--bg:${color};width:${size}px;height:${size}px">${glyph(name, Math.round(size * 0.72))}</span>`;
  }

  window.TahoeIcons = { app, art, file, glyph, badge, fail, REAL };
})();
