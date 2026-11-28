(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const S = () => window.TahoeState;
  const I = () => window.TahoeIcons;
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  let initialized = false, openMenuBtn = null, clockTimer = null, battery = null;

  // ---------------------------------------------------------------- menus
  function closeMenus() {
    $("menu-layer").innerHTML = "";
    document.querySelectorAll(".mb-item.open").forEach((b) => b.classList.remove("open"));
    openMenuBtn = null;
  }

  function showMenu(items, x, y, opts = {}) {
    closeMenus();
    const m = document.createElement("div");
    m.className = "menu glass";
    m.setAttribute("role", "menu");
    m.innerHTML = items.map((it, i) => {
      if (it.sep) return `<div class="menu-sep"></div>`;
      if (it.header) return `<div class="menu-header">${esc(it.header)}</div>`;
      return `<div class="menu-item ${it.disabled ? "disabled" : ""}" data-i="${i}" role="menuitem">
        <span class="mi-check">${it.checked ? "✓" : ""}</span>${it.icon ? `<span class="mi-icon">${it.icon}</span>` : ""}
        <span class="mi-label">${esc(it.label)}</span>${it.shortcut ? `<span class="mi-short">${it.shortcut}</span>` : ""}</div>`;
    }).join("");
    $("menu-layer").appendChild(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(4, Math.min(x, window.innerWidth - r.width - 6)) + "px";
    m.style.top = Math.max(28, Math.min(y, window.innerHeight - r.height - 6)) + "px";
    m.addEventListener("mousedown", (e) => e.stopPropagation());
    m.querySelectorAll(".menu-item:not(.disabled)").forEach((el) => el.addEventListener("click", () => {
      const it = items[+el.dataset.i];
      closeMenus();
      try { it.action && it.action(); } catch (err) { console.error(err); }
    }));
    if (opts.button) { opts.button.classList.add("open"); openMenuBtn = opts.button; }
    return m;
  }

  // ---------------------------------------------------------------- dialogs
  function dialog({ title, message = "", icon, buttons, input }) {
    return new Promise((resolve) => {
      const back = document.createElement("div");
      back.className = "alert-backdrop";
      const iconHtml = icon === undefined ? window.TahoeApps.icon(window.TahoeApps.activeAppId(), 64) : icon;
      back.innerHTML = `<div class="alert glass" role="alertdialog">
        <div class="alert-icon">${iconHtml}</div><h3>${esc(title)}</h3>${message ? `<p>${esc(message)}</p>` : ""}
        ${input ? `<input class="input alert-input" value="${esc(input.value || "")}" placeholder="${esc(input.placeholder || "")}" ${input.password ? 'type="password"' : ""}/>` : ""}
        <div class="alert-buttons ${buttons.length === 2 ? "row2" : ""}">${buttons.map((b, i) => `<button type="button" class="btn ${b.primary ? "primary" : ""} ${b.danger ? "danger" : ""}" data-i="${i}">${esc(b.label)}</button>`).join("")}</div></div>`;
      $("desktop-screen").appendChild(back);
      const inp = back.querySelector("input");
      const done = (i) => { back.remove(); document.removeEventListener("keydown", key, true); resolve({ index: i, value: inp ? inp.value : null }); };
      const key = (e) => {
        if (e.key === "Escape") { e.stopPropagation(); done(buttons.findIndex((b) => b.cancel)); }
        if (e.key === "Enter") { e.stopPropagation(); done(Math.max(0, buttons.findIndex((b) => b.primary))); }
      };
      document.addEventListener("keydown", key, true);
      back.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => done(+b.dataset.i)));
      setTimeout(() => (inp || back.querySelector(".btn.primary") || back.querySelector("button")).focus(), 30);
    });
  }

  const confirmDialog = async (title, message, ok = "OK", danger = false) =>
    (await dialog({ title, message, buttons: [{ label: "Abbrechen", cancel: true }, { label: ok, primary: !danger, danger }] })).index === 1;
  async function prompt(title, message, value = "", ok = "OK") {
    const r = await dialog({ title, message, input: { value }, buttons: [{ label: "Abbrechen", cancel: true }, { label: ok, primary: true }] });
    return r.index === 1 ? r.value : null;
  }

  // ---------------------------------------------------------------- notifications
  function banner(n) {
    if (S().get().system.focus) return;
    const el = document.createElement("div");
    el.className = "banner glass";
    el.innerHTML = `${I().app(n.appIcon || "settings", 38)}<div style="min-width:0;flex:1"><div style="display:flex"><span class="b-title">${esc(n.title)}</span><span class="b-time">jetzt</span></div><div class="b-body">${esc(n.body)}</div></div>`;
    $("banner-stack").prepend(el);
    const remove = () => { el.classList.add("out"); setTimeout(() => el.remove(), 300); };
    el.addEventListener("click", remove);
    setTimeout(remove, 5200);
    if (!$("notification-center").classList.contains("hidden")) renderNotificationCenter();
  }

  // ---------------------------------------------------------------- menu bar
  function appMenus(win) {
    const appId = win ? win.appId : "finder";
    const name = win ? win.appName : "Finder";
    const A = window.TahoeApps;
    const custom = A.menus(appId, win) || [];
    const winItems = [
      { label: "Im Dock ablegen", shortcut: "⌘M", disabled: !win, action: () => window.TahoeWM.minimizeWindow(win.id) },
      { label: "Zoomen", disabled: !win, action: () => window.TahoeWM.toggleMaximizeWindow(win.id) },
      { sep: true },
      ...window.TahoeWM.getWindows().map((w) => ({ label: w.title || w.appName, checked: win && w.id === win.id, action: () => window.TahoeWM.focusWindow(w.id) })),
    ];
    const base = [
      { title: name, bold: true, items: [
        { label: `Über ${name}`, action: () => A.about(appId) },
        { sep: true },
        { label: "Einstellungen …", shortcut: "⌘,", action: () => A.launch("settings") },
        { sep: true },
        { label: `${name} ausblenden`, shortcut: "⌘H", disabled: !win, action: () => window.TahoeWM.appWindows(appId).forEach((w) => window.TahoeWM.minimizeWindow(w.id)) },
        { label: "Andere ausblenden", shortcut: "⌥⌘H", action: () => window.TahoeWM.getWindows().filter((w) => w.appId !== appId).forEach((w) => window.TahoeWM.minimizeWindow(w.id)) },
        { sep: true },
        { label: `${name} beenden`, shortcut: "⌘Q", disabled: appId === "finder", action: () => window.TahoeWM.closeByApp(appId) },
      ] },
      { title: "Ablage", items: [
        { label: "Neues Fenster", shortcut: "⌘N", action: () => A.launch(appId, { forceNew: true }) },
        { label: "Öffnen …", shortcut: "⌘O", action: () => A.launch("finder", { forceNew: true }) },
        { sep: true },
        { label: "Fenster schließen", shortcut: "⌘W", disabled: !win, action: () => window.TahoeWM.closeWindow(win.id) },
      ] },
      { title: "Bearbeiten", items: [
        { label: "Widerrufen", shortcut: "⌘Z", action: () => document.execCommand("undo") },
        { label: "Wiederholen", shortcut: "⇧⌘Z", action: () => document.execCommand("redo") },
        { sep: true },
        { label: "Ausschneiden", shortcut: "⌘X", action: () => document.execCommand("cut") },
        { label: "Kopieren", shortcut: "⌘C", action: () => document.execCommand("copy") },
        { label: "Einsetzen", shortcut: "⌘V", action: () => navigator.clipboard && navigator.clipboard.readText().then((t) => document.execCommand("insertText", false, t)).catch(() => {}) },
        { label: "Alles auswählen", shortcut: "⌘A", action: () => document.execCommand("selectAll") },
      ] },
      { title: "Darstellung", items: [
        { label: "Vollbildmodus", shortcut: "⌃⌘F", action: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}) },
      ] },
      { title: "Fenster", items: winItems },
      { title: "Hilfe", items: [
        { label: "macOS-Hilfe", action: () => A.launch("safari", { url: "https://support.apple.com/de-de/guide/mac-help/welcome/mac" }) },
        { label: "Tastaturkurzbefehle", action: () => dialog({ title: "Tastaturkurzbefehle", message: "Spotlight: Alt + Leertaste oder Strg + Leertaste\nApps: F4\nFenster schließen: Alt + W\nBildschirm sperren: Strg + Alt + Q", buttons: [{ label: "OK", primary: true }] }) },
      ] },
    ];
    // App specific menus replace/insert before "Fenster"
    custom.forEach((m) => {
      const i = base.findIndex((b) => b.title === m.title);
      if (i >= 0) base[i] = m;
      else base.splice(base.length - 2, 0, m);
    });
    return base;
  }

  function appleMenu() {
    const st = S().get();
    return [
      { label: "Über diesen Mac", action: openAbout },
      { sep: true },
      { label: "Systemeinstellungen …", action: () => window.TahoeApps.launch("settings") },
      { label: "App Store …", action: () => window.TahoeApps.launch("appstore") },
      { sep: true },
      { label: "Sofort beenden …", shortcut: "⌥⌘⎋", action: forceQuit },
      { sep: true },
      { label: "Ruhezustand", action: () => window.TahoeSession.sleep() },
      { label: "Neustart …", action: async () => (await confirmDialog("Möchtest du deinen Computer jetzt neu starten?", "Alle Fenster werden geschlossen.", "Neustart")) && window.TahoeSession.restart() },
      { label: "Ausschalten …", action: async () => (await confirmDialog("Möchtest du deinen Computer jetzt ausschalten?", "", "Ausschalten")) && window.TahoeSession.shutdown() },
      { sep: true },
      { label: "Bildschirm sperren", shortcut: "⌃⌘Q", action: () => window.TahoeSession.lock() },
      { label: `„${st.user.fullName}“ abmelden …`, shortcut: "⇧⌘Q", action: async () => (await confirmDialog("Möchtest du wirklich alle Programme beenden und dich abmelden?", "", "Abmelden")) && window.TahoeSession.logout() },
    ];
  }

  function renderMenubar() {
    const win = window.TahoeWM.getActiveWindow();
    const menus = appMenus(win);
    const nameBtn = $("active-app-menu-btn");
    nameBtn.textContent = menus[0].title;
    nameBtn.onclick = (e) => toggleTopMenu(nameBtn, menus[0].items);
    nameBtn.onmouseenter = () => openMenuBtn && openMenuBtn !== nameBtn && toggleTopMenu(nameBtn, menus[0].items);
    const box = $("menubar-app-menus");
    box.innerHTML = menus.slice(1).map((m, i) => `<button class="mb-item" type="button" data-i="${i + 1}">${esc(m.title)}</button>`).join("");
    box.querySelectorAll(".mb-item").forEach((b) => {
      const items = menus[+b.dataset.i].items;
      b.onclick = () => toggleTopMenu(b, items);
      b.onmouseenter = () => openMenuBtn && openMenuBtn !== b && toggleTopMenu(b, items);
    });
  }

  function toggleTopMenu(btn, items) {
    if (openMenuBtn === btn) return closeMenus();
    const r = btn.getBoundingClientRect();
    showMenu(typeof items === "function" ? items() : items, r.left, r.bottom + 4, { button: btn });
  }

  function renderStatusItems() {
    const st = S().get(), g = I().glyph;
    const wifiOn = st.system.wifi && navigator.onLine;
    const bat = battery ? `<button class="mb-item mb-icon mb-battery" type="button" id="mb-battery" title="Batterie">${Math.round(battery.level * 100)} %${g("battery", 24)}</button>` : "";
    $("menubar-right").innerHTML = `${bat}
      <button class="mb-item mb-icon" type="button" id="mb-wifi" title="WLAN" style="opacity:${wifiOn ? 1 : 0.45}">${g("wifi", 17)}</button>
      <button class="mb-item mb-icon" type="button" id="mb-spotlight" title="Spotlight">${g("search", 15)}</button>
      <button class="mb-item mb-icon" type="button" id="mb-cc" title="Kontrollzentrum">${g("controlcenter", 17)}</button>
      <button class="mb-item mb-clock" type="button" id="mb-clock">${esc(S().getMenuBarClockText())}</button>`;
    $("mb-spotlight").onclick = () => toggleSpotlight();
    $("mb-cc").onclick = (e) => { e.stopPropagation(); toggleControlCenter(); };
    $("mb-clock").onclick = (e) => { e.stopPropagation(); toggleNotificationCenter(); };
    $("mb-wifi").onclick = () => {
      const b = $("mb-wifi"), r = b.getBoundingClientRect();
      showMenu([
        { header: "WLAN" },
        { label: st.system.wifi ? "WLAN deaktivieren" : "WLAN aktivieren", action: () => { st.system.wifi = !st.system.wifi; S().save(); renderStatusItems(); } },
        { sep: true },
        { label: navigator.onLine && st.system.wifi ? "Verbunden" : "Nicht verbunden", disabled: true, checked: navigator.onLine && st.system.wifi },
        { sep: true },
        { label: "WLAN-Einstellungen …", action: () => window.TahoeApps.launch("settings", { pane: "wifi" }) },
      ], r.left - 120, r.bottom + 4, { button: b });
    };
    if ($("mb-battery")) $("mb-battery").onclick = () => {
      const b = $("mb-battery"), r = b.getBoundingClientRect();
      showMenu([{ header: "Batterie" }, { label: `${Math.round(battery.level * 100)} % · ${battery.charging ? "Wird geladen" : "Batteriebetrieb"}`, disabled: true }, { sep: true }, { label: "Batterie-Einstellungen …", action: () => window.TahoeApps.launch("settings", { pane: "battery" }) }], r.left - 120, r.bottom + 4, { button: b });
    };
  }

  // ---------------------------------------------------------------- dock
  function renderDock() {
    const st = S().get(), A = window.TahoeApps;
    const ids = st.dockApps.filter((id) => A.meta(id));
    const running = [...new Set(window.TahoeWM.getWindows().map((w) => w.appId))].filter((id) => !ids.includes(id) && A.meta(id));
    const trashFull = (window.TahoeVFS.listDir(window.TahoeVFS.homeDir() + "/.Trash") || []).length > 0;
    const item = (id) => {
      const m = A.meta(id);
      return `<button class="dock-item" type="button" data-app="${esc(id)}">${A.icon(id, st.appearance.dockSize || 54)}
        <span class="dock-tip glass">${esc(m.name)}</span>${window.TahoeWM.isAppRunning(id) ? '<span class="dock-dot"></span>' : ""}</button>`;
    };
    const size = st.appearance.dockSize || 54;
    $("dock").innerHTML = ids.map(item).join("") + running.map(item).join("") +
      `<div class="dock-sep"></div>
       <button class="dock-item" type="button" data-folder="Downloads">${I().file("folder-downloads", size * 0.92)}<span class="dock-tip glass">Downloads</span></button>
       <button class="dock-item" type="button" data-trash="1">${I().file(trashFull ? "trash-full" : "trash", size * 0.95)}<span class="dock-tip glass">Papierkorb</span></button>`;
    $("dock").querySelectorAll("[data-app]").forEach((b) => {
      const id = b.dataset.app;
      b.onclick = () => {
        const wins = window.TahoeWM.appWindows(id);
        if (!wins.length) {
          b.classList.add("bounce");
          setTimeout(() => b.classList.remove("bounce"), 1500);
          return A.launch(id);
        }
        const visible = wins.filter((w) => !w.minimized);
        if (!visible.length) return wins.forEach((w) => window.TahoeWM.focusWindow(w.id));
        const top = visible.sort((a, c) => +c.el.style.zIndex - +a.el.style.zIndex)[0];
        window.TahoeWM.focusWindow(top.id);
      };
      b.oncontextmenu = (e) => {
        e.preventDefault();
        const inDock = st.dockApps.includes(id), isRunning = window.TahoeWM.isAppRunning(id);
        const r = b.getBoundingClientRect();
        const items = [
          ...window.TahoeWM.appWindows(id).map((w) => ({ label: w.title || w.appName, action: () => window.TahoeWM.focusWindow(w.id) })),
          ...(isRunning ? [{ sep: true }] : []),
          { label: "Neues Fenster", action: () => A.launch(id, { forceNew: true }) },
          { label: inDock ? "Aus dem Dock entfernen" : "Im Dock behalten", disabled: id === "finder", action: () => {
            st.dockApps = inDock ? st.dockApps.filter((x) => x !== id) : [...st.dockApps, id];
            S().save();
            renderDock();
          } },
          ...(isRunning && id !== "finder" ? [{ sep: true }, { label: "Beenden", action: () => window.TahoeWM.closeByApp(id) }] : []),
        ];
        const m = showMenu(items, r.left, r.top - 10);
        m.style.top = Math.max(30, r.top - m.offsetHeight - 10) + "px";
      };
    });
    $("dock").querySelector("[data-folder]").onclick = () => A.launch("finder", { path: window.TahoeVFS.homeDir() + "/Downloads", forceNew: true });
    const trash = $("dock").querySelector("[data-trash]");
    trash.onclick = () => A.launch("finder", { path: window.TahoeVFS.homeDir() + "/.Trash", forceNew: true });
    trash.oncontextmenu = (e) => {
      e.preventDefault();
      const r = trash.getBoundingClientRect();
      const m = showMenu([{ label: "Öffnen", action: () => trash.onclick() }, { label: "Papierkorb entleeren", disabled: !trashFull, action: emptyTrash }], r.left, r.top);
      m.style.top = Math.max(30, r.top - m.offsetHeight - 10) + "px";
    };
  }

  async function emptyTrash() {
    if (await confirmDialog("Möchtest du die Objekte im Papierkorb wirklich endgültig löschen?", "Du kannst diesen Vorgang nicht widerrufen.", "Papierkorb entleeren", true)) window.TahoeVFS.emptyTrash();
  }

  // ---------------------------------------------------------------- desktop icons
  function desktopIcon(entry) {
    const n = entry.node, A = window.TahoeApps;
    if (n.isAppBundle && n.appMeta) return I().app(n.appMeta.icon, 58, n.appMeta.iconUrl ? { src: n.appMeta.iconUrl, shaped: n.appMeta.shaped } : {});
    return A.fileIcon(entry, 60);
  }

  function renderDesktopIcons() {
    const dir = window.TahoeVFS.homeDir() + "/Desktop";
    const entries = window.TahoeVFS.listDir(dir) || [];
    const box = $("desktop-icons");
    box.innerHTML = entries.map((e) => `<button class="desk-icon" type="button" data-path="${esc(e.path)}"><span class="di-img">${desktopIcon(e)}</span><span class="di-label">${esc(e.name.replace(/\.app$/, ""))}</span></button>`).join("");
    box.querySelectorAll(".desk-icon").forEach((b) => {
      const path = b.dataset.path;
      b.onclick = (e) => { e.stopPropagation(); box.querySelectorAll(".selected").forEach((x) => x.classList.remove("selected")); b.classList.add("selected"); };
      b.ondblclick = () => window.TahoeApps.openPath(path);
      b.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        b.onclick(e);
        showMenu(window.TahoeApps.fileMenu(path), e.clientX, e.clientY);
      };
      b.draggable = true;
      b.ondragstart = (e) => e.dataTransfer.setData("text/tahoe-path", path);
    });
  }

  // ---------------------------------------------------------------- control center
  function toggleControlCenter(force) {
    const cc = $("control-center");
    const show = force ?? cc.classList.contains("hidden");
    $("notification-center").classList.add("hidden");
    cc.classList.toggle("hidden", !show);
    if (show) renderControlCenter();
  }

  function renderControlCenter() {
    const st = S().get(), g = I().glyph, sys = st.system;
    const dark = S().resolveEffectiveTheme() === "dark";
    const np = window.TahoeApps.nowPlaying ? window.TahoeApps.nowPlaying() : null;
    const cc = $("control-center");
    cc.className = "control-center glass";
    cc.innerHTML = `
      <div class="cc-tile col" style="gap:10px">
        <button class="cc-row" data-t="wifi"><span class="cc-circle ${sys.wifi ? "on" : ""}">${g("wifi", 16)}</span><span class="cc-label">WLAN<small>${sys.wifi ? (navigator.onLine ? "Verbunden" : "Kein Netz") : "Aus"}</small></span></button>
        <button class="cc-row" data-t="bluetooth"><span class="cc-circle ${sys.bluetooth ? "on" : ""}">${g("bluetooth", 16)}</span><span class="cc-label">Bluetooth<small>${sys.bluetooth ? "Ein" : "Aus"}</small></span></button>
        <button class="cc-row" data-t="airdrop"><span class="cc-circle ${sys.airdrop ? "on" : ""}">${g("airdrop", 16)}</span><span class="cc-label">AirDrop<small>${sys.airdrop ? "Nur Kontakte" : "Aus"}</small></span></button>
      </div>
      <div style="display:grid;gap:10px">
        <button class="cc-tile" data-t="focus"><span class="cc-circle ${sys.focus ? "on" : ""}" style="${sys.focus ? "background:#5e5ce6" : ""}">${g("moon", 16)}</span><span class="cc-label">Fokus<small>${sys.focus ? "Nicht stören" : "Aus"}</small></span></button>
        <button class="cc-tile" data-t="dark"><span class="cc-circle ${dark ? "on" : ""}">${g("appearance", 16)}</span><span class="cc-label">Dunkelmodus<small>${dark ? "Ein" : "Aus"}</small></span></button>
      </div>
      <div class="cc-tile col span2"><div class="cc-slider-title">Display</div><div class="cc-slider"><div class="fill" style="width:${sys.brightness}%"></div>${g("sun", 16)}<input type="range" min="30" max="100" value="${sys.brightness}" data-s="brightness"/></div></div>
      <div class="cc-tile col span2"><div class="cc-slider-title">Ton</div><div class="cc-slider"><div class="fill" style="width:${sys.volume}%"></div>${g("speaker", 16)}<input type="range" min="0" max="100" value="${sys.volume}" data-s="volume"/></div></div>
      <div class="cc-tile span2 cc-np"><div class="np-art">${g("note", 20)}</div><div class="np-meta"><b>${esc(np ? np.title : "Nicht abgespielt")}</b><span>${esc(np ? np.artist : "Musik")}</span></div>
        <button data-np="prev">${g("backward", 18)}</button><button data-np="toggle">${g(np && np.playing ? "pause" : "play", 18)}</button><button data-np="next">${g("forward", 18)}</button></div>`;
    cc.onmousedown = (e) => e.stopPropagation();
    cc.querySelectorAll("[data-t]").forEach((b) => b.onclick = () => {
      const t = b.dataset.t;
      if (t === "dark") st.appearance.theme = dark ? "light" : "dark";
      else sys[t] = !sys[t];
      S().save();
      S().applyAppearance();
      renderControlCenter();
      renderStatusItems();
    });
    cc.querySelectorAll("[data-s]").forEach((inp) => inp.oninput = () => {
      sys[inp.dataset.s] = +inp.value;
      inp.parentElement.querySelector(".fill").style.width = ((+inp.value - +inp.min) / (+inp.max - +inp.min)) * 100 + "%";
      S().applyAppearance();
      window.dispatchEvent(new CustomEvent("tahoe:volume"));
      S().save();
    });
    cc.querySelectorAll("[data-np]").forEach((b) => b.onclick = () => {
      if (!np) return window.TahoeApps.launch("music");
      window.TahoeApps.musicControl(b.dataset.np);
      setTimeout(renderControlCenter, 100);
    });
  }

  // ---------------------------------------------------------------- notification center + widgets
  function toggleNotificationCenter(force) {
    const nc = $("notification-center");
    const show = force ?? nc.classList.contains("hidden");
    $("control-center").classList.add("hidden");
    nc.classList.toggle("hidden", !show);
    if (show) renderNotificationCenter();
  }

  const WMO = { 0: ["Klar", "sun"], 1: ["Überwiegend klar", "sun"], 2: ["Teilweise bewölkt", "cloud"], 3: ["Bewölkt", "cloud"], 45: ["Nebel", "cloud"], 48: ["Nebel", "cloud"],
    51: ["Nieselregen", "cloud"], 53: ["Nieselregen", "cloud"], 55: ["Nieselregen", "cloud"], 61: ["Regen", "cloud"], 63: ["Regen", "cloud"], 65: ["Starker Regen", "cloud"],
    71: ["Schnee", "cloud"], 73: ["Schnee", "cloud"], 75: ["Starker Schnee", "cloud"], 80: ["Regenschauer", "cloud"], 81: ["Regenschauer", "cloud"], 82: ["Heftige Schauer", "cloud"],
    95: ["Gewitter", "bolt"], 96: ["Gewitter", "bolt"], 99: ["Gewitter", "bolt"] };
  let weatherCache = null;
  async function weather() {
    const r = S().get().region;
    if (weatherCache && weatherCache.key === r.city && Date.now() - weatherCache.at < 15 * 60000) return weatherCache.data;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${r.lat}&longitude=${r.lon}&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7`;
    const data = await (await fetch(url)).json();
    weatherCache = { key: r.city, at: Date.now(), data };
    return data;
  }

  function miniCalendar() {
    const now = new Date();
    const y = +S().formatInTimezone(now, { year: "numeric" }), m = +S().formatInTimezone(now, { month: "numeric" }) - 1, d = +S().formatInTimezone(now, { day: "numeric" });
    const first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
    const cells = ["M", "D", "M", "D", "F", "S", "S"].map((x) => `<span class="wd">${x}</span>`).concat(Array(first).fill("<span></span>"));
    for (let i = 1; i <= days; i++) cells.push(`<span class="${i === d ? "today" : ""}">${i}</span>`);
    return `<h4 style="color:var(--red)">${new Intl.DateTimeFormat("de-DE", { month: "long" }).format(new Date(y, m, 1))}</h4><div class="w-cal">${cells.join("")}</div>`;
  }

  function renderNotificationCenter() {
    const st = S().get(), nc = $("notification-center");
    nc.onmousedown = (e) => e.stopPropagation();
    const notes = st.notifications.map((n) => `<div class="nc-note glass">${I().app(n.appIcon || "settings", 34)}<div style="min-width:0"><div class="b-title">${esc(n.title)}</div><div style="font-size:12.5px">${esc(n.body)}</div></div></div>`).join("");
    nc.innerHTML = `${notes ? `<div style="display:flex;justify-content:flex-end"><button class="btn small" id="nc-clear" style="--fill:rgba(255,255,255,.4)">Alle löschen</button></div>${notes}` : ""}
      <div class="widget w-weather" id="nc-weather"><div class="ww-city">${esc(st.region.city)}</div><div class="ww-temp">–</div><div class="ww-desc">Wetter wird geladen …</div></div>
      <div class="widget glass">${miniCalendar()}</div>`;
    if ($("nc-clear")) $("nc-clear").onclick = () => { st.notifications = []; S().save(); renderNotificationCenter(); };
    $("nc-weather").onclick = () => { toggleNotificationCenter(false); window.TahoeApps.launch("weather"); };
    weather().then((d) => {
      const el = $("nc-weather");
      if (!el || !d.current) return;
      const [desc] = WMO[d.current.weather_code] || ["", ""];
      el.classList.toggle("night", !d.current.is_day);
      el.querySelector(".ww-temp").textContent = Math.round(d.current.temperature_2m) + "°";
      el.querySelector(".ww-desc").textContent = `${desc} · H: ${Math.round(d.daily.temperature_2m_max[0])}° T: ${Math.round(d.daily.temperature_2m_min[0])}°`;
    }).catch(() => { const el = $("nc-weather"); if (el) el.querySelector(".ww-desc").textContent = "Keine Wetterdaten (offline)"; });
  }

  // ---------------------------------------------------------------- spotlight
  let spItems = [], spActive = 0;
  function toggleSpotlight(force) {
    const ov = $("spotlight-overlay");
    const show = force ?? ov.classList.contains("hidden");
    ov.classList.toggle("hidden", !show);
    if (show) {
      const inp = $("spotlight-input");
      inp.value = "";
      $("spotlight-results").innerHTML = "";
      setTimeout(() => inp.focus(), 20);
    }
  }

  function calc(q) {
    if (!/^[\d\s+\-*/().,%^]+$/.test(q) || !/\d/.test(q) || !/[+\-*/%^]/.test(q)) return null;
    try {
      const v = Function(`"use strict";return (${q.replace(/,/g, ".").replace(/\^/g, "**")})`)();
      return Number.isFinite(v) ? +v.toPrecision(12) : null;
    } catch { return null; }
  }

  function renderSpotlight(q) {
    const A = window.TahoeApps, res = $("spotlight-results");
    q = q.trim();
    spItems = [];
    if (!q) { res.innerHTML = ""; return; }
    const lq = q.toLowerCase();
    const sections = [];
    const c = calc(q);
    if (c !== null) sections.push(["Rechner", [{ icon: A.icon("calculator", 28), label: `= ${c.toLocaleString("de-DE", { maximumFractionDigits: 10 })}`, sub: "Rechner", run: () => navigator.clipboard && navigator.clipboard.writeText(String(c)) }]]);
    const apps = A.allApps().filter((a) => a.name.toLowerCase().includes(lq)).sort((a, b) => a.name.toLowerCase().indexOf(lq) - b.name.toLowerCase().indexOf(lq)).slice(0, 6);
    if (apps.length) sections.push(["Programme", apps.map((a) => ({ icon: A.icon(a.id, 28), label: a.name, sub: "Programm", run: () => A.launch(a.id) }))]);
    const panes = A.settingsPanes ? A.settingsPanes().filter((p) => p.name.toLowerCase().includes(lq)).slice(0, 3) : [];
    if (panes.length) sections.push(["Systemeinstellungen", panes.map((p) => ({ icon: I().badge(p.icon, p.color, 24), label: p.name, sub: "Systemeinstellungen", run: () => A.launch("settings", { pane: p.id }) }))]);
    const files = window.TahoeVFS.search(q).filter((f) => !f.node.isAppBundle && !f.path.includes("/.Trash")).slice(0, 8);
    if (files.length) sections.push(["Dokumente", files.map((f) => ({ icon: A.fileIcon(f, 28), label: f.name, sub: f.path.split("/").slice(-2, -1)[0], run: () => A.openPath(f.path) }))]);
    sections.push(["Web", [{ icon: A.icon("safari", 28), label: `„${q}“ im Web suchen`, sub: "Safari", run: () => A.launch("safari", { url: "https://duckduckgo.com/?q=" + encodeURIComponent(q), forceNew: true }) }]]);
    let i = 0;
    res.innerHTML = sections.map(([title, items]) => `<div class="sp-section">${title}</div>` + items.map((it) => {
      spItems.push(it);
      return `<button class="sp-item ${i === 0 ? "active" : ""}" data-i="${i++}">${it.icon}<span>${esc(it.label)}</span><span class="sp-sub">${esc(it.sub)}</span></button>`;
    }).join("")).join("");
    spActive = 0;
    res.querySelectorAll(".sp-item").forEach((b) => {
      b.onclick = () => { toggleSpotlight(false); spItems[+b.dataset.i].run(); };
      b.onmousemove = () => setSpActive(+b.dataset.i);
    });
  }

  function setSpActive(i) {
    spActive = i;
    $("spotlight-results").querySelectorAll(".sp-item").forEach((b) => b.classList.toggle("active", +b.dataset.i === i));
    const el = $("spotlight-results").querySelector(".sp-item.active");
    el && el.scrollIntoView({ block: "nearest" });
  }

  // ---------------------------------------------------------------- Apps (Launchpad)
  function toggleLaunchpad(force) {
    const ov = $("launchpad-overlay");
    const show = force ?? ov.classList.contains("hidden");
    ov.classList.toggle("hidden", !show);
    if (show) {
      $("launchpad-search").value = "";
      renderLaunchpad("");
      setTimeout(() => $("launchpad-search").focus(), 30);
    }
  }

  function renderLaunchpad(q) {
    const A = window.TahoeApps;
    const apps = A.allApps().filter((a) => a.id !== "launchpad" && a.name.toLowerCase().includes(q.toLowerCase()));
    $("launchpad-grid").innerHTML = apps.map((a) => `<button class="lp-app" type="button" data-app="${esc(a.id)}">${A.icon(a.id, 96)}<span>${esc(a.name)}</span></button>`).join("");
    $("launchpad-grid").querySelectorAll("[data-app]").forEach((b) => b.onclick = (e) => { e.stopPropagation(); toggleLaunchpad(false); A.launch(b.dataset.app); });
  }

  // ---------------------------------------------------------------- About / Force Quit
  function macPicture() {
    return `<svg class="mac-pic" viewBox="0 0 150 100"><defs><linearGradient id="lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3a3e"/><stop offset="1" stop-color="#1c1c1e"/></linearGradient></defs>
      <rect x="22" y="6" width="106" height="72" rx="6" fill="url(#lid)"/><rect x="26" y="10" width="98" height="64" rx="2" fill="url(#scr)"/>
      <linearGradient id="scr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc9ff"/><stop offset=".6" stop-color="#3f86f0"/><stop offset="1" stop-color="#173f9c"/></linearGradient>
      <path d="M8 80h134l-4 7c-1 2-3 3-6 3H18c-3 0-5-1-6-3z" fill="#c9cacf"/><path d="M8 80h134v2H8z" fill="#e6e7ea"/><rect x="64" y="80" width="22" height="2.5" rx="1.2" fill="#a2a4aa"/></svg>`;
  }

  function serial() {
    let h = 2166136261;
    for (const ch of S().get().user.username + "tahoe") h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
    let s = "";
    for (let i = 0; i < 10; i++) { s += chars[(h >>> 0) % chars.length]; h = Math.imul(h ^ i, 16777619); }
    return s;
  }

  function openAbout() {
    const existing = window.TahoeWM.appWindows("about")[0];
    if (existing) return window.TahoeWM.focusWindow(existing.id);
    const win = window.TahoeWM.createWindow({ appId: "about", appName: "Systeminformationen", title: "", width: 300, height: 470, compact: true, noResize: true });
    const cores = navigator.hardwareConcurrency || 8, mem = navigator.deviceMemory ? Math.max(8, navigator.deviceMemory * 2) : 16;
    win.bodyEl.innerHTML = `<div class="about-mac">${macPicture()}<h1>MacBook Pro</h1><div class="sub">14", 2025</div>
      <dl class="about-table"><dt>Chip</dt><dd>Apple M4 Pro (${cores} Kerne)</dd><dt>Speicher</dt><dd>${mem} GB</dd><dt>Startvolume</dt><dd>Macintosh HD</dd>
      <dt>Seriennummer</dt><dd style="user-select:text">${serial()}</dd><dt>macOS</dt><dd>Tahoe 26.1</dd></dl>
      <button class="btn" type="button" id="about-more">Weitere Infos …</button>
      <div style="font-size:10.5px;color:var(--text-2);margin-top:18px">™ und © 1983–2025 Apple Inc.<br>Alle Rechte vorbehalten.</div></div>`;
    win.bodyEl.querySelector("#about-more").onclick = () => window.TahoeApps.launch("settings", { pane: "about" });
  }

  function forceQuit() {
    const ex = window.TahoeWM.appWindows("forcequit")[0];
    if (ex) return window.TahoeWM.focusWindow(ex.id);
    const win = window.TahoeWM.createWindow({ appId: "forcequit", appName: "Programme sofort beenden", title: "Programme sofort beenden", width: 360, height: 380, compact: true, noResize: true });
    let sel = null;
    const render = () => {
      const ids = [...new Set(window.TahoeWM.getWindows().map((w) => w.appId))].filter((id) => !["forcequit", "about"].includes(id));
      win.bodyEl.innerHTML = `<div style="padding:4px 16px 16px;display:flex;flex-direction:column;gap:10px;height:100%">
        <div style="font-size:12px;color:var(--text-2)">Wenn ein Programm nicht reagiert, wähle es aus der Liste und klicke auf „Sofort beenden“.</div>
        <div class="setup-list" style="flex:1;max-height:none">${["finder", ...ids.filter((i) => i !== "finder")].map((id) => `<button type="button" data-id="${esc(id)}" class="${sel === id ? "selected" : ""}">${window.TahoeApps.icon(id, 22)}${esc(window.TahoeApps.meta(id) ? window.TahoeApps.meta(id).name : id)}</button>`).join("")}</div>
        <div style="display:flex;justify-content:flex-end"><button class="btn primary" type="button" ${sel ? "" : "disabled"}>${sel === "finder" ? "Neu starten" : "Sofort beenden"}</button></div></div>`;
      win.bodyEl.querySelectorAll("[data-id]").forEach((b) => b.onclick = () => { sel = b.dataset.id; render(); });
      win.bodyEl.querySelector(".btn.primary").onclick = () => { if (sel !== "finder") window.TahoeWM.closeByApp(sel); else window.TahoeWM.closeByApp("finder"); sel = null; render(); };
    };
    render();
  }

  // ---------------------------------------------------------------- import (host files → VFS)
  function triggerFileImport(targetDir) {
    const inp = $("global-file-import");
    inp.value = "";
    inp.onchange = () => importHostFiles(inp.files, targetDir);
    inp.click();
  }

  const readAs = (file, how) => new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = () => rej(fr.error);
    fr[how](file);
  });

  async function importHostFiles(fileList, targetDir) {
    const dest = targetDir || window.TahoeVFS.homeDir() + "/Desktop";
    let count = 0;
    for (const file of Array.from(fileList || [])) {
      const name = file.name;
      try {
        if (/\.zip$/i.test(name)) {
          const entries = await window.TahoeVFS.extractZipEntries(await readAs(file, "readAsArrayBuffer"));
          const folder = dest + "/" + name.replace(/\.zip$/i, "");
          window.TahoeVFS.mkdir(folder);
          for (const en of entries) {
            const parts = en.name.split("/");
            let p = folder;
            for (const part of parts.slice(0, -1)) { p += "/" + part; window.TahoeVFS.mkdir(p); }
            const text = /\.(txt|md|html?|css|js|json|xml|plist|csv|svg)$/i.test(en.name);
            window.TahoeVFS.writeFile(folder + "/" + en.name, text ? new TextDecoder().decode(en.bytes) : "data:application/octet-stream;base64," + btoa(String.fromCharCode(...en.bytes.subarray(0, 2_000_000))), text ? "text/plain" : "application/octet-stream");
          }
        } else if (file.type.startsWith("text/") || /\.(md|txt|html?|css|js|json|xml|plist|csv|svg)$/i.test(name)) {
          window.TahoeVFS.writeFile(dest + "/" + name, await readAs(file, "readAsText"), file.type || "text/plain");
        } else {
          if (file.size > 25 * 1024 * 1024) throw new Error("Datei größer als 25 MB");
          window.TahoeVFS.writeFile(dest + "/" + name, await readAs(file, "readAsDataURL"), file.type || "application/octet-stream");
        }
        count++;
      } catch (err) {
        S().addNotification("Import fehlgeschlagen", `${name}: ${err.message}`, "finder");
      }
    }
    if (count) S().addNotification("Import abgeschlossen", `${count} Objekt${count > 1 ? "e" : ""} nach „${dest.split("/").pop()}“ kopiert.`, "finder");
  }

  // ---------------------------------------------------------------- init + global events
  function closeOverlays() {
    closeMenus();
    $("control-center").classList.add("hidden");
    $("notification-center").classList.add("hidden");
    $("spotlight-overlay").classList.add("hidden");
    $("launchpad-overlay").classList.add("hidden");
  }

  function initDesktop(firstLogin) {
    renderStatusItems();
    renderDock();
    renderDesktopIcons();
    renderMenubar();
    if (initialized) return;
    initialized = true;
    clearInterval(clockTimer);
    clockTimer = setInterval(() => { const c = $("mb-clock"); if (c) c.textContent = S().getMenuBarClockText(); }, 5000);

    window.addEventListener("tahoe:windows-changed", () => { renderMenubar(); renderDock(); });
    window.addEventListener("tahoe:vfs-changed", () => { renderDesktopIcons(); renderDock(); });
    window.addEventListener("tahoe:notification", (e) => banner(e.detail));
    window.addEventListener("online", renderStatusItems);
    window.addEventListener("offline", renderStatusItems);
    if (navigator.getBattery) navigator.getBattery().then((b) => {
      if (b.charging && b.level === 1 && b.dischargingTime === Infinity) return; // desktop computer without battery
      battery = b;
      b.onlevelchange = b.onchargingchange = renderStatusItems;
      renderStatusItems();
    }).catch(() => {});

    $("apple-menu-btn").onclick = () => toggleTopMenu($("apple-menu-btn"), appleMenu);
    $("apple-menu-btn").onmouseenter = () => openMenuBtn && openMenuBtn !== $("apple-menu-btn") && toggleTopMenu($("apple-menu-btn"), appleMenu);
    $("spotlight-input").addEventListener("input", (e) => renderSpotlight(e.target.value));
    $("spotlight-input").addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); spItems.length && setSpActive((spActive + (e.key === "ArrowDown" ? 1 : spItems.length - 1)) % spItems.length); }
      if (e.key === "Enter" && spItems[spActive]) { toggleSpotlight(false); spItems[spActive].run(); }
    });
    $("spotlight-overlay").addEventListener("mousedown", (e) => { if (e.target.id === "spotlight-overlay") toggleSpotlight(false); });
    $("launchpad-search-icon").innerHTML = I().glyph("search", 14);
    document.querySelector(".spotlight-glass-icon").innerHTML = I().glyph("search", 22);
    $("launchpad-search").addEventListener("input", (e) => renderLaunchpad(e.target.value));
    $("launchpad-overlay").addEventListener("click", (e) => { if (e.target.id === "launchpad-overlay" || e.target.id === "launchpad-grid") toggleLaunchpad(false); });

    document.addEventListener("mousedown", (e) => {
      if (!e.target.closest(".menu, .mb-item")) closeMenus();
      if (!e.target.closest("#control-center, #mb-cc")) $("control-center").classList.add("hidden");
      if (!e.target.closest("#notification-center, #mb-clock")) $("notification-center").classList.add("hidden");
    });

    const desk = $("desktop-screen");
    desk.addEventListener("contextmenu", (e) => {
      if (e.target.closest(".mac-window, .dock, .menubar, .desk-icon, .control-center, .notification-center, input, textarea")) return;
      e.preventDefault();
      const home = window.TahoeVFS.homeDir();
      showMenu([
        { label: "Neuer Ordner", action: () => window.TahoeVFS.newFolder(home + "/Desktop") },
        { sep: true },
        { label: "Dateien importieren …", action: () => triggerFileImport(home + "/Desktop") },
        { sep: true },
        { label: "Hintergrundbild ändern …", action: () => window.TahoeApps.launch("settings", { pane: "wallpaper" }) },
      ], e.clientX, e.clientY);
    });
    desk.addEventListener("mousedown", (e) => {
      if (e.target.id === "desktop-wallpaper" || e.target.id === "desktop-icons" || e.target.id === "windows-layer") {
        $("desktop-icons").querySelectorAll(".selected").forEach((x) => x.classList.remove("selected"));
      }
    });
    desk.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });
    desk.addEventListener("drop", (e) => {
      if (!e.dataTransfer.files.length || e.target.closest(".mac-window")) return;
      e.preventDefault();
      importHostFiles(e.dataTransfer.files);
    });

    document.addEventListener("keydown", (e) => {
      if (!$("desktop-screen").classList.contains("active")) return;
      const k = e.key.toLowerCase();
      if ((e.altKey || e.ctrlKey || e.metaKey) && e.code === "Space") { e.preventDefault(); return toggleSpotlight(); }
      if (e.key === "F4") { e.preventDefault(); return toggleLaunchpad(); }
      if (e.key === "Escape") return closeOverlays();
      if (e.ctrlKey && e.altKey && k === "q") { e.preventDefault(); return window.TahoeSession.lock(); }
      if (e.altKey && !e.ctrlKey && k === "w") { const w = window.TahoeWM.getActiveWindow(); if (w) { e.preventDefault(); window.TahoeWM.closeWindow(w.id); } }
      if (e.altKey && !e.ctrlKey && k === "m") { const w = window.TahoeWM.getActiveWindow(); if (w) { e.preventDefault(); window.TahoeWM.minimizeWindow(w.id); } }
    });
    window.addEventListener("resize", () => window.TahoeWM.getWindows().forEach((w) => w.maximized && window.TahoeWM.toggleMaximizeWindow(w.id)));
    window.TahoeApps.applyDockAutohide();
    document.addEventListener("mousemove", (e) => {
      const dc = $("dock-container");
      if (!dc.classList.contains("autohide")) return;
      if (e.clientY >= window.innerHeight - 3) dc.classList.add("reveal");
      else if (e.clientY < window.innerHeight - $("dock").offsetHeight - 30) dc.classList.remove("reveal");
    });
    setInterval(() => S().get().appearance.theme === "auto" && S().applyAppearance(), 60000);

    if (firstLogin) setTimeout(() => S().addNotification("Willkommen bei macOS Tahoe", "Öffne den App Store, um echte Apps wie WhatsApp zu laden.", "appstore"), 1200);
  }

  function closeAllWindows() {
    window.TahoeWM.getWindows().forEach((w) => window.TahoeWM.closeWindow(w.id));
    closeOverlays();
  }

  window.TahoeSystemUI = {
    initDesktop, closeAllWindows, renderDock, renderMenubar, renderStatusItems, renderDesktopIcons,
    toggleLaunchpad, toggleSpotlight, triggerFileImport, importHostFiles, emptyTrash, openAbout, macPicture,
  };
  window.TahoeUI = { showMenu, closeMenus, dialog, confirm: confirmDialog, prompt, banner, WMO, weather, esc };
})();
