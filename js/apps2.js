(function () {
  "use strict";

  const S = () => window.TahoeState;
  const V = () => window.TahoeVFS;
  const WM = () => window.TahoeWM;
  const I = () => window.TahoeIcons;
  const UI = () => window.TahoeUI;
  const A = () => window.TahoeApps;
  const g = (n, s = 16) => window.TahoeIcons.glyph(n, s);
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const sw = (key, on) => `<label class="switch"><input type="checkbox" data-sw="${key}" ${on ? "checked" : ""}><span></span></label>`;
  const row = (label, right, sub) => `<div class="row"><span class="row-label">${label}${sub ? `<span class="row-sub">${sub}</span>` : ""}</span>${right ?? ""}</div>`;
  const api = (path, body) => fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {})
    .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Fehler " + r.status); return d; });

  // ================================================================== System Settings
  const PANES = [
    { id: "wifi", name: "WLAN", icon: "wifi", color: "#0a84ff" },
    { id: "bluetooth", name: "Bluetooth", icon: "bluetooth", color: "#0a84ff" },
    { id: "network", name: "Netzwerk", icon: "globe", color: "#0a84ff" },
    { id: "battery", name: "Batterie", icon: "battery", color: "#34c759", needs: () => !!document.getElementById("mb-battery") },
    { sep: true },
    { id: "general", name: "Allgemein", icon: "gear", color: "#8e8e93" },
    { id: "accessibility", name: "Bedienungshilfen", icon: "accessibility", color: "#0a84ff" },
    { id: "appearance", name: "Erscheinungsbild", icon: "appearance", color: "#1d1d1f" },
    { id: "dock", name: "Schreibtisch & Dock", icon: "dock", color: "#1d1d1f" },
    { id: "displays", name: "Displays", icon: "display", color: "#0a84ff" },
    { id: "wallpaper", name: "Hintergrundbild", icon: "photo", color: "#32ade6" },
    { sep: true },
    { id: "notifications", name: "Mitteilungen", icon: "bell", color: "#ff3b30" },
    { id: "sound", name: "Ton", icon: "speaker", color: "#ff2d55" },
    { id: "focus", name: "Fokus", icon: "moon", color: "#5e5ce6" },
    { sep: true },
    { id: "lock", name: "Sperrbildschirm", icon: "lock", color: "#1d1d1f" },
    { id: "password", name: "Touch ID & Passwort", icon: "key", color: "#ff375f" },
    { id: "users", name: "Benutzer:innen & Gruppen", icon: "people", color: "#0a84ff" },
  ];
  const SUBPANES = { about: ["Info", "general"], update: ["Softwareupdate", "general"], storage: ["Speicher", "general"], datetime: ["Datum & Uhrzeit", "general"], region: ["Sprache & Region", "general"], reset: ["Übertragen oder zurücksetzen", "general"] };

  function paneTitle(id) { return (PANES.find((p) => p.id === id) || {}).name || (SUBPANES[id] || [])[0] || ""; }

  function shrinkImage(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 2560 / img.width);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const top = ctx.getImageData(0, 0, c.width, Math.min(40, c.height)).data;
        let sum = 0;
        for (let i = 0; i < top.length; i += 16) sum += top[i] * 0.299 + top[i + 1] * 0.587 + top[i + 2] * 0.114;
        resolve({ url: c.toDataURL("image/jpeg", 0.85), menubar: sum / (top.length / 16) > 150 ? "dark" : "light" });
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => reject(new Error("Bild konnte nicht gelesen werden"));
      img.src = URL.createObjectURL(file);
    });
  }

  A().register("settings", {
    name: "Systemeinstellungen", icon: "settings",
    open(opts) {
      const win = WM().createWindow({ appId: "settings", appName: "Systemeinstellungen", title: "Systemeinstellungen", width: 860, height: 640, toolbar: true, minWidth: 700 });
      let pane = opts.pane || "appearance", hist = [pane], hi = 0, query = "";
      win.bodyEl.innerHTML = `<div class="split"><aside class="sidebar" data-drag></aside><div class="main-pane">
        <div class="toolbar"><div class="tb-group"><button class="tb-btn" data-a="back">${g("chevron-left", 17)}</button><button class="tb-btn" data-a="fwd">${g("chevron-right", 17)}</button></div><div class="tb-title" data-title></div></div>
        <div class="settings-pane" data-pane></div></div></div>`;
      const $ = (s) => win.bodyEl.querySelector(s);
      const st = S().get();

      function go(p, push = true) {
        pane = p;
        if (push) { hist = hist.slice(0, hi + 1); hist.push(p); hi = hist.length - 1; }
        render();
      }

      function renderSidebar() {
        const list = PANES.filter((p) => p.sep || ((!p.needs || p.needs()) && (!query || p.name.toLowerCase().includes(query))));
        const active = SUBPANES[pane] ? SUBPANES[pane][1] : pane;
        $(".sidebar").innerHTML = `<div class="settings-search">${g("search", 13)}<input placeholder="Suchen" value="${esc(query)}" data-q></div>
          <button class="settings-user sb-item ${pane === "users" ? "selected" : ""}" style="height:auto" data-p="users"><b>${esc(st.user.fullName)}</b><span>Lokaler Account</span></button>
          ${list.map((p) => (p.sep ? (query ? "" : '<div style="height:10px"></div>') : `<button class="sb-item ${active === p.id ? "selected" : ""}" data-p="${p.id}">${I().badge(p.icon, p.color, 22)}<span>${p.name}</span></button>`)).join("")}`;
        $(".sidebar").querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => go(b.dataset.p)));
        const q = $("[data-q]");
        q.oninput = () => { query = q.value.toLowerCase(); renderSidebar(); const n = $("[data-q]"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
      }

      function render() {
        renderSidebar();
        $("[data-title]").textContent = paneTitle(pane);
        $("[data-a=back]").disabled = hi <= 0;
        $("[data-a=fwd]").disabled = hi >= hist.length - 1;
        const el = $("[data-pane]");
        el.innerHTML = (RENDER[pane] || RENDER.general)();
        el.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go)));
        (BIND[pane] || (() => {}))(el);
        el.querySelectorAll("[data-sw]").forEach((inp) => inp.addEventListener("change", () => {
          const [obj, key] = inp.dataset.sw.split(".");
          if (obj === "system") st.system[key] = inp.checked;
          if (obj === "glass") st.appearance.glass = inp.checked ? "reduced" : "liquid";
          if (obj === "nightshift") document.documentElement.style.filter = inp.checked ? "sepia(.25) saturate(1.1) brightness(.97)" : "";
          if (obj === "autohide") { st.appearance.autohide = inp.checked; window.TahoeApps.applyDockAutohide(); }
          S().save();
          S().applyAppearance();
          window.TahoeSystemUI.renderStatusItems();
        }));
      }

      const header = (icon, color, title, sub) => `<div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding:10px 0 18px">${I().badge(icon, color, 56)}<h2 style="font-size:20px;margin:12px 0 4px">${title}</h2><div style="color:var(--text-2);font-size:12px;max-width:440px">${sub}</div></div>`;
      const conn = navigator.connection || {};
      const RENDER = {
        wifi: () => header("wifi", "#0a84ff", "WLAN", "Mit dem Internet verbunden bleiben.") +
          `<div class="group">${row("WLAN", sw("system.wifi", st.system.wifi))}${row("Status", `<span class="row-value">${st.system.wifi && navigator.onLine ? "Verbunden" : "Nicht verbunden"}</span>`)}${conn.effectiveType ? row("Verbindungsqualität", `<span class="row-value">${conn.effectiveType.toUpperCase()} · ${conn.downlink || "?"} Mbit/s</span>`) : ""}</div>`,
        bluetooth: () => header("bluetooth", "#0a84ff", "Bluetooth", "Mit Zubehör wie Tastaturen, Mäusen und Kopfhörern verbinden.") +
          `<div class="group">${row("Bluetooth", sw("system.bluetooth", st.system.bluetooth))}${row("Meine Geräte", `<span class="row-value">Keine Geräte</span>`)}</div>`,
        network: () => `<div class="group">${row(`${I().badge("wifi", "#0a84ff", 26)} &nbsp;WLAN`, `<span class="row-value">${navigator.onLine ? "Verbunden" : "Nicht verbunden"}</span>`)}
          ${row("Verbindungstyp", `<span class="row-value">${esc(conn.type || conn.effectiveType || "Unbekannt")}</span>`)}${row("Downlink", `<span class="row-value">${conn.downlink ? conn.downlink + " Mbit/s" : "–"}</span>`)}${row("Latenz", `<span class="row-value">${conn.rtt != null ? conn.rtt + " ms" : "–"}</span>`)}</div>`,
        battery: () => `<div class="group" data-bat>${row("Batteriestand", '<span class="row-value" data-level>…</span>')}${row("Status", '<span class="row-value" data-charging>…</span>')}</div>`,
        general: () => header("gear", "#8e8e93", "Allgemein", "Verwalte die allgemeine Konfiguration deines Mac, z. B. Softwareupdates und Speicher.") +
          `<div class="group">${[["about", "Info", "info", "#8e8e93"], ["update", "Softwareupdate", "update", "#8e8e93"], ["storage", "Speicher", "disk", "#8e8e93"]].map(([p, n, i, c]) => `<div class="row clickable" data-go="${p}">${I().badge(i, c, 22)}<span class="row-label">${n}</span>${g("chevron-right", 13)}</div>`).join("")}</div>
           <div class="group">${[["datetime", "Datum & Uhrzeit", "clock", "#0a84ff"], ["region", "Sprache & Region", "globe", "#0a84ff"]].map(([p, n, i, c]) => `<div class="row clickable" data-go="${p}">${I().badge(i, c, 22)}<span class="row-label">${n}</span>${g("chevron-right", 13)}</div>`).join("")}</div>
           <div class="group"><div class="row clickable" data-go="reset">${I().badge("reload", "#8e8e93", 22)}<span class="row-label">Übertragen oder zurücksetzen</span>${g("chevron-right", 13)}</div></div>`,
        about: () => `<div style="text-align:center;padding:6px 0 18px">${window.TahoeSystemUI.macPicture()}<h2 style="font-size:22px;margin:6px 0 2px">MacBook Pro</h2><div style="color:var(--text-2)">14", 2025</div></div>
          <div class="group">${row("Name", `<input class="input" data-cname value="${esc(st.computerName)}" style="max-width:260px">`)}${row("Chip", `<span class="row-value">Apple M4 Pro (${navigator.hardwareConcurrency || 8} Kerne)</span>`)}${row("Speicher", `<span class="row-value">${navigator.deviceMemory ? Math.max(8, navigator.deviceMemory * 2) : 16} GB</span>`)}${row("macOS", '<span class="row-value">Tahoe 26.1</span>')}</div>
          <div class="group">${row("Displays", `<span class="row-value">${screen.width} × ${screen.height} (${window.devicePixelRatio > 1 ? "Retina" : "Standard"})</span>`)}${row("Speicherplatz", '<span class="row-value" data-quota>…</span>')}</div>`,
        update: () => `<div class="group"><div class="row" data-upd><div class="spinner" style="width:18px;height:18px"></div><span class="row-label">Nach Updates suchen …</span></div></div>`,
        storage: () => `<div class="group" style="padding:16px"><b>Macintosh HD</b><div style="color:var(--text-2);font-size:12px;margin:2px 0 10px" data-quota>…</div><div style="height:22px;border-radius:6px;background:var(--fill);overflow:hidden"><div data-bar style="height:100%;width:0;background:linear-gradient(90deg,#ff9f0a,#ffd60a)"></div></div></div>
          <div class="group">${row("Dateien im Finder", `<span class="row-value">${A().fmtSize(V().usage())}</span>`)}</div>`,
        datetime: () => `<div class="group">${row("Uhrzeit und Datum automatisch einstellen", sw("x", true))}${row("24-Stunden-Format verwenden", sw("y", true))}</div>
          <div class="group" style="padding:14px"><div class="tz-map" data-map style="border-radius:10px"></div><div class="tz-fields" style="margin-top:12px"><span>Zeitzone:</span><span class="value" data-zone></span><span>Nächstgelegene Stadt:</span><span class="value" data-city></span></div></div>
          <div class="group">${row("Zeitzone automatisch anhand des Standorts einstellen", `<button class="btn small" data-auto>Jetzt übernehmen</button>`)}</div>`,
        region: () => `<div class="group">${row("Region", `<select class="input" data-region style="max-width:260px">${[...new Set(window.TahoeCities.map((c) => c[1]))].map((c) => [c, window.TahoeWorldMap.country(c)]).sort((a, b) => a[1].localeCompare(b[1], "de")).map(([c, n]) => `<option value="${c}" ${c === st.region.country ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>`)}
          ${row("Bevorzugte Sprache", '<span class="row-value">Deutsch</span>')}${row("Kalender", '<span class="row-value">Gregorianisch</span>')}${row("Erster Wochentag", '<span class="row-value">Montag</span>')}</div><div class="note">Die Region bestimmt auch das Land des App Store.</div>`,
        reset: () => `<div class="group"><div class="row"><span class="row-label">Alle Inhalte & Einstellungen löschen<span class="row-sub">Löscht Account, Dateien, App-Logins (z. B. WhatsApp) und startet die Ersteinrichtung neu.</span></span><button class="btn danger" data-reset>Löschen …</button></div></div>`,
        accessibility: () => header("accessibility", "#0a84ff", "Bedienungshilfen", "Passe macOS an deine Bedürfnisse an.") + `<div class="group">${row("Transparenz reduzieren", sw("glass", st.appearance.glass === "reduced"))}</div>`,
        appearance: () => `<div class="group"><div class="row"><span class="row-label">Erscheinungsbild</span><div class="look-cards" style="margin:6px 0;gap:14px">${[["light", "Hell"], ["dark", "Dunkel"], ["auto", "Automatisch"]].map(([id, n]) =>
          `<button class="look-card ${st.appearance.theme === id ? "selected" : ""}" data-look="${id}" style="font-size:12px"><div class="look-preview look-${id}" style="width:86px;height:56px"><div class="lp-bar"></div><div class="lp-win" style="left:10px;top:10px;right:14px"></div></div>${n}</button>`).join("")}</div></div>
          <div class="row"><span class="row-label">Akzentfarbe</span><div class="accent-dots">${S().ACCENTS.map((a) => `<button title="${a.name}" data-accent="${a.id}" class="${st.appearance.accent === a.id ? "on" : ""}" style="--c:${a.id === "multicolor" ? "conic-gradient(#ff5257,#ffc600,#62ba46,#0088ff,#a550a7,#ff5257)" : a.color};background:var(--c)"></button>`).join("")}</div></div>
          ${row("Transparenz (Liquid Glass) reduzieren", sw("glass", st.appearance.glass === "reduced"))}</div>`,
        dock: () => `<div class="group">${row("Größe", `<input type="range" min="36" max="80" value="${st.appearance.dockSize || 54}" data-docksize style="width:220px">`)}${row("Dock automatisch ein- und ausblenden", sw("autohide", !!st.appearance.autohide))}</div>
          <div class="group">${row("Programme im Dock", `<span class="row-value">${st.dockApps.length}</span>`)}<div class="row"><span class="row-label">Dock zurücksetzen</span><button class="btn small" data-dockreset>Zurücksetzen</button></div></div>`,
        displays: () => header("display", "#0a84ff", "Displays", `${screen.width} × ${screen.height} · ${window.devicePixelRatio > 1 ? "Retina-Display" : "Standard-Display"}`) +
          `<div class="group">${row("Helligkeit", `<input type="range" min="30" max="100" value="${st.system.brightness}" data-bright style="width:220px">`)}${row("Night Shift", sw("nightshift", !!document.documentElement.style.filter))}</div>`,
        wallpaper: () => `<div class="group"><div class="wp-grid">${S().WALLPAPERS.map((w) => `<button class="wp-choice ${st.appearance.wallpaper === w.id ? "selected" : ""}" data-wp="${w.id}"><span class="wp-thumb ${w.id}"></span>${w.name}</button>`).join("")}
          ${S().customWallpaper() ? `<button class="wp-choice ${st.appearance.wallpaper === "custom" ? "selected" : ""}" data-wp="custom"><span class="wp-thumb" style="background-image:url('${S().customWallpaper()}')"></span>Eigenes Foto</button>` : ""}</div>
          <div class="row"><span class="row-label">Eigenes Bild verwenden</span><button class="btn small" data-wpadd>Foto hinzufügen …</button></div></div>`,
        notifications: () => header("bell", "#ff3b30", "Mitteilungen", "Lege fest, wie Mitteilungen angezeigt werden.") + `<div class="group">${row("Nicht stören", sw("system.focus", st.system.focus))}${row("Mitteilungen in der Mitteilungszentrale", `<span class="row-value">${st.notifications.length}</span>`)}<div class="row"><span class="row-label">Alle Mitteilungen löschen</span><button class="btn small" data-clearn>Löschen</button></div></div>`,
        sound: () => header("speaker", "#ff2d55", "Ton", "Lautstärke für Musik und Radio.") + `<div class="group">${row("Ausgabelautstärke", `<input type="range" min="0" max="100" value="${st.system.volume}" data-vol style="width:220px">`)}</div>`,
        focus: () => header("moon", "#5e5ce6", "Fokus", "Mitteilungen stummschalten, wenn du dich konzentrieren möchtest.") + `<div class="group">${row("Nicht stören", sw("system.focus", st.system.focus))}</div>`,
        lock: () => `<div class="group">${row("Passwort nach Ruhezustand oder Bildschirmschoner anfordern", '<span class="row-value">Sofort</span>')}<div class="row"><span class="row-label">Bildschirm jetzt sperren</span><button class="btn small" data-lock>Sperren</button></div></div>`,
        password: () => header("key", "#ff375f", "Touch ID & Passwort", "Ändere das Anmeldepasswort dieses Mac.") +
          `<div class="group" style="padding:14px;display:grid;grid-template-columns:150px 1fr;gap:10px;align-items:center"><span>Altes Passwort</span><input class="input" type="password" data-old><span>Neues Passwort</span><input class="input" type="password" data-new><span>Bestätigen</span><input class="input" type="password" data-new2><span>Merkhilfe</span><input class="input" data-hint value="${esc(st.user.passwordHint)}"><span></span><div style="display:flex;gap:10px;align-items:center"><button class="btn primary" data-pw>Passwort ändern</button><span data-pwmsg style="font-size:12px"></span></div></div>`,
        users: () => `<div class="group">${row("Vollständiger Name", `<input class="input" data-fullname value="${esc(st.user.fullName)}" style="max-width:260px">`)}${row("Accountname", `<span class="row-value">${esc(st.user.username)}</span>`)}${row("Benutzerordner", `<span class="row-value">/Users/${esc(st.user.username)}</span>`)}${row("Typ", '<span class="row-value">Administrator</span>')}</div>`,
      };

      const BIND = {
        battery: (el) => navigator.getBattery && navigator.getBattery().then((b) => {
          el.querySelector("[data-level]").textContent = Math.round(b.level * 100) + " %";
          el.querySelector("[data-charging]").textContent = b.charging ? "Wird geladen" : "Batteriebetrieb";
        }),
        about: (el) => {
          el.querySelector("[data-cname]").onchange = (e) => { st.computerName = e.target.value.trim() || st.computerName; S().save(); };
          quota(el);
        },
        storage: quota,
        update: (el) => setTimeout(() => { const r = el.querySelector("[data-upd]"); if (r) r.innerHTML = `${I().badge("check", "#34c759", 22)}<span class="row-label">macOS Tahoe 26.1<span class="row-sub">Dein Mac ist auf dem neuesten Stand.</span></span>`; }, 1600),
        datetime: (el) => {
          const show = (p) => { el.querySelector("[data-zone]").textContent = window.TahoeWorldMap.zoneName(p.timezone); el.querySelector("[data-city]").textContent = window.TahoeWorldMap.cityLabel([p.city, p.country]); };
          const apply = (p) => { st.region = { ...st.region, timezone: p.timezone, city: p.city, lat: p.lat, lon: p.lon }; S().save(); S().applyAppearance(); show(p); window.TahoeSystemUI.renderStatusItems(); };
          const map = window.TahoeWorldMap.create(el.querySelector("[data-map]"), { ...st.region, country: st.region.country }, apply);
          show({ ...st.region, country: (window.TahoeCities.find((c) => c[0] === st.region.city) || [, st.region.country])[1] });
          el.querySelector("[data-auto]").onclick = () => {
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, c = window.TahoeCities.find((x) => x[4] === tz);
            if (c) { const p = window.TahoeWorldMap.cityObj(c); map.select(p); apply(p); }
          };
        },
        region: (el) => (el.querySelector("[data-region]").onchange = (e) => { st.region.country = e.target.value; S().save(); }),
        reset: (el) => (el.querySelector("[data-reset]").onclick = async () => {
          const r = await UI().dialog({ title: "Alle Inhalte & Einstellungen löschen?", message: "Gib dein Passwort ein, um fortzufahren.", input: { password: true }, buttons: [{ label: "Abbrechen", cancel: true }, { label: "Löschen", danger: true }] });
          if (r.index !== 1) return;
          if (!(await S().verifyPassword(r.value))) return UI().dialog({ title: "Falsches Passwort", buttons: [{ label: "OK", primary: true }] });
          await api("/api/reset", {}).catch(() => {});
          S().resetAll();
          location.reload();
        }),
        appearance: (el) => {
          el.querySelectorAll("[data-look]").forEach((b) => (b.onclick = () => { st.appearance.theme = b.dataset.look; S().save(); S().applyAppearance(); render(); }));
          el.querySelectorAll("[data-accent]").forEach((b) => (b.onclick = () => { st.appearance.accent = b.dataset.accent; S().save(); S().applyAppearance(); render(); }));
        },
        dock: (el) => {
          el.querySelector("[data-docksize]").oninput = (e) => { st.appearance.dockSize = +e.target.value; S().applyAppearance(); window.TahoeSystemUI.renderDock(); };
          el.querySelector("[data-docksize]").onchange = () => S().save();
          el.querySelector("[data-dockreset]").onclick = () => { st.dockApps = ["finder", "launchpad", "safari", "mail", "maps", "photos", "calendar", "contacts", "reminders", "notes", "music", "appstore", "settings"]; S().save(); window.TahoeSystemUI.renderDock(); render(); };
        },
        displays: (el) => (el.querySelector("[data-bright]").oninput = (e) => { st.system.brightness = +e.target.value; S().applyAppearance(); S().save(); }),
        wallpaper: (el) => {
          el.querySelectorAll("[data-wp]").forEach((b) => (b.onclick = () => { st.appearance.wallpaper = b.dataset.wp; S().save(); S().applyAppearance(); render(); }));
          el.querySelector("[data-wpadd]").onclick = () => {
            const inp = document.createElement("input");
            inp.type = "file";
            inp.accept = "image/*";
            inp.onchange = async () => {
              try {
                const { url, menubar } = await shrinkImage(inp.files[0]);
                if (!S().setCustomWallpaper(url, menubar)) throw new Error("Bild ist zu groß für den Browser-Speicher.");
                render();
              } catch (err) { UI().dialog({ title: "Hintergrundbild konnte nicht gesetzt werden", message: err.message, buttons: [{ label: "OK", primary: true }] }); }
            };
            inp.click();
          };
        },
        notifications: (el) => (el.querySelector("[data-clearn]").onclick = () => { st.notifications = []; S().save(); render(); }),
        sound: (el) => (el.querySelector("[data-vol]").oninput = (e) => { st.system.volume = +e.target.value; S().save(); window.dispatchEvent(new CustomEvent("tahoe:volume")); }),
        lock: (el) => (el.querySelector("[data-lock]").onclick = () => window.TahoeSession.lock()),
        password: (el) => (el.querySelector("[data-pw]").onclick = async () => {
          const msg = el.querySelector("[data-pwmsg]"), nw = el.querySelector("[data-new]").value;
          const fail = (t) => { msg.style.color = "var(--red)"; msg.textContent = t; };
          if (!(await S().verifyPassword(el.querySelector("[data-old]").value))) return fail("Altes Passwort ist falsch.");
          if (nw.length < 4) return fail("Mindestens 4 Zeichen.");
          if (nw !== el.querySelector("[data-new2]").value) return fail("Passwörter stimmen nicht überein.");
          st.user.passwordHash = await S().hashPassword(nw);
          st.user.passwordHint = el.querySelector("[data-hint]").value.trim();
          S().save();
          el.querySelectorAll("input[type=password]").forEach((i) => (i.value = ""));
          msg.style.color = "var(--green)";
          msg.textContent = "Passwort geändert.";
        }),
        users: (el) => (el.querySelector("[data-fullname]").onchange = (e) => { if (e.target.value.trim()) { st.user.fullName = e.target.value.trim(); S().save(); renderSidebar(); } }),
      };

      function quota(el) {
        (navigator.storage && navigator.storage.estimate ? navigator.storage.estimate() : Promise.resolve({})).then(({ usage = V().usage(), quota = 0 }) => {
          const q = el.querySelector("[data-quota]");
          if (q) q.textContent = quota ? `${A().fmtSize(quota - usage)} von ${A().fmtSize(quota)} verfügbar` : `${A().fmtSize(usage)} belegt`;
          const bar = el.querySelector("[data-bar]");
          if (bar && quota) bar.style.width = Math.max(1, (usage / quota) * 100) + "%";
        });
      }

      $("[data-a=back]").onclick = () => { if (hi > 0) { hi--; go(hist[hi], false); } };
      $("[data-a=fwd]").onclick = () => { if (hi < hist.length - 1) { hi++; go(hist[hi], false); } };
      win.settingsGo = go;
      render();
      return win;
    },
  });
  A().settingsPanes = () => PANES.filter((p) => !p.sep);
  A().applyDockAutohide = () => document.getElementById("dock-container").classList.toggle("autohide", !!S().get().appearance.autohide);

  // ================================================================== App Store
  const CATEGORIES = [["discover", "Entdecken", "star"], ["work", "Arbeiten", "doc"], ["create", "Kreativ", "pencil"], ["play", "Spielen", "sparkles"], ["develop", "Entwickeln", "terminal"], ["installed", "Installiert", "download"]];
  const CAT_TERMS = { work: "productivity office", create: "photo video design", play: "games", develop: "developer code" };

  A().register("appstore", {
    name: "App Store", icon: "appstore",
    open(opts) {
      const win = WM().createWindow({ appId: "appstore", appName: "App Store", title: "App Store", width: 1040, height: 700, toolbar: true, minWidth: 720 });
      let section = "discover", detail = null, results = [], query = "";
      const country = () => (S().get().region.country || "DE").toLowerCase();
      win.bodyEl.innerHTML = `<div class="split"><aside class="sidebar" data-drag style="display:flex;flex-direction:column"></aside><div class="main-pane"><div class="toolbar"><div class="tb-group" data-backgrp style="display:none"><button class="tb-btn" data-a="back">${g("chevron-left", 17)}</button></div><div class="tb-title" data-title></div></div><div class="store-content" data-c></div></div></div>`;
      const $ = (s) => win.bodyEl.querySelector(s);
      const content = $("[data-c]");
      const installedApp = (item) => A().storeApps().find((a) => String(a.trackId) === String(item.trackId));
      const artSrc = (item) => "/api/appstore/artwork?url=" + encodeURIComponent(item.artwork);
      const appIcon = (item, size) => (item.artwork ? I().app("generic", size, { src: artSrc(item), shaped: item.shaped }) : I().app("generic", size));

      function renderSidebar() {
        $(".sidebar").innerHTML = `<div class="settings-search">${g("search", 13)}<input placeholder="Suchen" data-q value="${esc(query)}"></div>
          ${CATEGORIES.map(([id, n, ic]) => `<button class="sb-item ${section === id && !detail ? "selected" : ""}" data-s="${id}">${g(ic, 16)}<span>${n}</span></button>`).join("")}
          <span class="spacer"></span><button class="sb-item" data-settings>${g("gear", 16)}<span>Einstellungen</span></button>
          <div style="padding:8px 10px;font-size:12px"><b>${esc(S().get().user.fullName)}</b><div style="color:var(--text-2)">${esc(window.TahoeWorldMap.country(S().get().region.country))}</div></div>`;
        $(".sidebar").querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { section = b.dataset.s; detail = null; load(); }));
        $(".sidebar [data-settings]").onclick = openStoreSettings;
        const q = $("[data-q]");
        q.onkeydown = (e) => { if (e.key === "Enter" && q.value.trim()) { query = q.value.trim(); section = "search"; detail = null; load(); } };
      }

      function button(item) {
        const inst = installedApp(item);
        if (inst) return `<button class="btn pill-get" data-open="${item.trackId}">ÖFFNEN</button>`;
        return item.price > 0 ? `<button class="btn pill-get" data-buy="${item.trackId}">${esc(item.formattedPrice)}</button>` : `<button class="btn pill-get" data-get="${item.trackId}">LADEN</button>`;
      }

      function bindButtons(root) {
        root.querySelectorAll("[data-open]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const inst = installedApp({ trackId: b.dataset.open }); inst && A().launch(inst.id); }));
        root.querySelectorAll("[data-buy]").forEach((b) => (b.onclick = (e) => {
          e.stopPropagation();
          const item = results.find((r) => String(r.trackId) === b.dataset.buy) || detail;
          UI().dialog({ title: `„${item.trackName}“ kaufen`, message: `Käufe (${item.formattedPrice}) laufen über den echten App Store von Apple. Die Seite der App wird in Safari geöffnet.`, icon: appIcon(item, 64), buttons: [{ label: "Abbrechen", cancel: true }, { label: "In Safari öffnen", primary: true }] })
            .then((r) => r.index === 1 && A().launch("safari", { url: item.trackViewUrl, forceNew: true }));
        }));
        root.querySelectorAll("[data-get]").forEach((b) => (b.onclick = (e) => {
          e.stopPropagation();
          const item = results.find((r) => String(r.trackId) === b.dataset.get) || detail;
          b.outerHTML = `<span class="btn pill-get" style="pointer-events:none"><svg width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="9" fill="none" stroke="var(--fill)" stroke-width="2.5"/><circle cx="11" cy="11" r="9" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-dasharray="57" stroke-dashoffset="57" transform="rotate(-90 11 11)"><animate attributeName="stroke-dashoffset" from="57" to="0" dur="1.4s" fill="freeze"/></circle></svg></span>`;
          setTimeout(() => install(item), 1450);
        }));
      }

      function install(item) {
        const id = "store-" + item.trackId;
        V().createAppBundle("/Applications", { id, name: item.trackName.split(/[:–-]\s/)[0].trim(), icon: "generic", iconUrl: item.artwork, shaped: item.shaped, bundleId: item.bundleId,
          version: item.version, sellerName: item.sellerName, webUrl: item.webUrl || "", trackId: item.trackId, trackViewUrl: item.trackViewUrl });
        S().addNotification("App Store", `„${item.trackName}“ wurde geladen.`, "appstore");
        render();
      }

      function card(item) {
        return `<div class="store-row" data-d="${item.trackId}">${appIcon(item, 64)}<div class="s-meta"><b>${esc(item.trackName)}</b><span>${esc(item.genre || item.sellerName)}</span></div>${button(item)}</div>`;
      }

      async function load() {
        renderSidebar();
        content.innerHTML = `<div class="empty-state" style="height:60%"><div class="spinner"></div></div>`;
        try {
          if (!S().get().system.wifi) throw new Error("Keine Internetverbindung");
          if (section === "installed") results = [];
          else if (section === "discover") results = (await api(`/api/appstore/featured?country=${country()}`)).results;
          else results = (await api(`/api/appstore/search?q=${encodeURIComponent(section === "search" ? query : CAT_TERMS[section])}&country=${country()}`)).results;
          render();
        } catch (err) {
          content.innerHTML = `<div class="empty-state" style="height:70%">${g("wifi", 40)}<h3>Verbindung zum App Store nicht möglich</h3><div>${esc(err.message)}</div><button class="btn" data-retry>Erneut versuchen</button></div>`;
          content.querySelector("[data-retry]").onclick = load;
        }
      }

      function render() {
        renderSidebar();
        $("[data-backgrp]").style.display = detail ? "" : "none";
        if (detail) return renderDetail(detail);
        const title = section === "search" ? `Ergebnisse für „${query}“` : (CATEGORIES.find((c) => c[0] === section) || [, "App Store"])[1];
        $("[data-title]").textContent = title;
        if (section === "installed") {
          const apps = A().storeApps();
          content.innerHTML = `<h1 class="store-h">Installiert</h1>` + (apps.length ? `<div class="store-grid">${apps.map((a) => `<div class="store-row">${A().icon(a.id, 64)}<div class="s-meta"><b>${esc(a.name)}</b><span>${esc(a.sellerName)}</span></div><button class="btn small" data-rm="${esc(a.path)}">Löschen</button><button class="btn pill-get" data-launch="${esc(a.id)}">ÖFFNEN</button></div>`).join("")}</div>` : `<div class="empty-state">Noch keine Apps aus dem App Store geladen.</div>`);
          content.querySelectorAll("[data-launch]").forEach((b) => (b.onclick = () => A().launch(b.dataset.launch)));
          content.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { V().moveToTrash(b.dataset.rm); render(); }));
          return;
        }
        const hero = section === "discover" && results[0];
        content.innerHTML = (hero ? `<div class="store-hero"><small>Jetzt beliebt</small><h2>${esc(hero.trackName)}</h2><p>${esc(hero.description.split("\n")[0].slice(0, 160))}</p>
            <div style="display:flex;align-items:center;gap:12px;margin-top:16px">${appIcon(hero, 56)}${button(hero)}</div>
            <div style="position:absolute;right:30px;top:20px;opacity:.9;transform:rotate(-8deg)">${appIcon(hero, 140)}</div></div>` : "") +
          `<h1 class="store-h">${section === "discover" ? "Beliebte Apps für den Mac" : esc(title)}</h1>` +
          (results.length ? `<div class="store-grid">${results.map(card).join("")}</div>` : `<div class="empty-state">Keine Ergebnisse</div>`);
        bindButtons(content);
        content.querySelectorAll("[data-d]").forEach((el) => (el.onclick = () => { detail = results.find((r) => String(r.trackId) === el.dataset.d); render(); }));
        content.scrollTop = 0;
      }

      function renderDetail(item) {
        $("[data-title]").textContent = item.trackName;
        const rating = item.averageUserRating ? `<span class="stars">${"★".repeat(Math.round(item.averageUserRating))}${"☆".repeat(5 - Math.round(item.averageUserRating))}</span> ${String(item.averageUserRating).replace(".", ",")} · ${item.userRatingCount.toLocaleString("de-DE")} Bewertungen` : "";
        content.innerHTML = `<div class="store-detail">${appIcon(item, 128)}<div><h1>${esc(item.trackName)}</h1><div style="color:var(--text-2)">${esc(item.sellerName)}</div><div style="margin:6px 0 12px;font-size:12px;color:var(--text-2)">${rating}</div>${button(item)}
          ${item.webUrl ? `<div class="note" style="margin:12px 0 0">Läuft als echte Web-App in einem isolierten Container.</div>` : `<div class="note" style="margin:12px 0 0">Native macOS-App – läuft in der optionalen macOS-VM.</div>`}</div></div>
          ${item.screenshots.length ? `<div class="store-shots">${item.screenshots.map((s) => `<img src="/api/appstore/artwork?url=${encodeURIComponent(s)}" alt="" loading="lazy">`).join("")}</div>` : ""}
          <h2 class="store-h" style="font-size:17px;margin-top:20px">Beschreibung</h2><div class="store-desc">${esc(item.description)}</div>
          <h2 class="store-h" style="font-size:17px;margin-top:20px">Informationen</h2><div class="group">${row("Anbieter", `<span class="row-value">${esc(item.sellerName)}</span>`)}${row("Kategorie", `<span class="row-value">${esc(item.genre)}</span>`)}${row("Version", `<span class="row-value">${esc(item.version)}</span>`)}${item.fileSizeBytes ? row("Größe", `<span class="row-value">${A().fmtSize(+item.fileSizeBytes)}</span>`) : ""}${row("Preis", `<span class="row-value">${esc(item.formattedPrice)}</span>`)}</div>`;
        bindButtons(content);
        content.scrollTop = 0;
      }

      $("[data-a=back]").onclick = () => { detail = null; render(); };
      if (opts.trackId) {
        api(`/api/appstore/featured?country=${country()}`).then((d) => { results = d.results; detail = results.find((r) => String(r.trackId) === String(opts.trackId)) || null; render(); }).catch(() => load());
      } else load();
      win.storeSettings = openStoreSettings;
      return win;
    },
    menus: () => [{ title: "App Store", bold: true, items: [{ label: "Über App Store", action: () => A().about("appstore") }, { sep: true }, { label: "Einstellungen …", shortcut: "⌘,", action: openStoreSettings }, { sep: true }, { label: "App Store beenden", shortcut: "⌘Q", action: () => WM().closeByApp("appstore") }] }],
  });

  async function openStoreSettings() {
    const ex = WM().appWindows("appstore-settings")[0];
    if (ex) return WM().focusWindow(ex.id);
    const win = WM().createWindow({ appId: "appstore-settings", appName: "App Store", title: "Einstellungen", width: 560, height: 560, compact: true });
    win.bodyEl.innerHTML = `<div class="settings-pane" style="padding-top:8px"><div class="empty-state"><div class="spinner"></div></div></div>`;
    const el = win.bodyEl.firstChild;
    const [cfg, caps] = await Promise.all([api("/api/appstore/config").catch(() => ({})), api("/api/system").catch(() => ({}))]);
    window.TahoeHostCapabilities = { ...(window.TahoeHostCapabilities || {}), ...caps };
    el.innerHTML = `<div class="group-title">App-Store-API</div><div class="group">
        ${row("Quelle", `<select class="input" data-prov style="max-width:240px"><option value="itunes_public" ${cfg.provider !== "custom_proxy" ? "selected" : ""}>Apple iTunes Search API</option><option value="custom_proxy" ${cfg.provider === "custom_proxy" ? "selected" : ""}>Eigener API-Proxy</option></select>`)}
        ${row("Proxy-URL", `<input class="input" data-url placeholder="https://…" value="${esc(cfg.proxyUrl || "")}" style="max-width:240px">`)}
        ${row("API-Key", `<input class="input" data-key type="password" placeholder="${cfg.hasApiKey ? esc(cfg.apiKeyMasked) : "nicht gesetzt"}" style="max-width:240px">`, "Wird nur lokal im Server gespeichert.")}
        <div class="row"><span class="row-label" data-msg style="font-size:12px;color:var(--text-2)"></span><button class="btn small" data-clear>Key löschen</button><button class="btn small primary" data-save>Sichern</button></div></div>
      <div class="note">Ohne Key nutzt der App Store Apples öffentliche Suche. Ein eigener Proxy erhält dieselben Anfragen mit dem Header <code>X-API-Key</code>.</div>
      <div class="group-title">Echte Apps</div><div class="group">
        ${row("Web-App-Container (Chromium)", `<span class="row-value">${caps.runtimeAvailable ? "Bereit" : "Chrome/Chromium fehlt"}</span>`, "WhatsApp, Telegram, Slack, Discord, Office usw. laufen echt in isolierten Profilen.")}
        ${row("macOS-VM (native Apps)", `<span class="row-value" data-vmstate>${caps.macosVmRunning ? "Läuft" : caps.kvmAvailable && caps.dockerDaemonRunning ? "Bereit" : "Docker/KVM fehlt"}</span>`, "dockur/macos über Docker + KVM, nur auf Linux-Hosts.")}
        <div class="row"><span class="row-label"></span><button class="btn small" data-vm="stop">Stoppen</button><button class="btn small" data-vm="start">Starten</button><button class="btn small primary" data-vmopen ${caps.macosVmRunning ? "" : "disabled"}>Öffnen</button></div></div>`;
    const msg = el.querySelector("[data-msg]");
    el.querySelector("[data-save]").onclick = () => api("/api/appstore/config", { provider: el.querySelector("[data-prov]").value, proxyUrl: el.querySelector("[data-url]").value.trim(), apiKey: el.querySelector("[data-key]").value.trim() })
      .then(() => { msg.textContent = "Gesichert."; el.querySelector("[data-key]").value = ""; }).catch((e) => (msg.textContent = e.message));
    el.querySelector("[data-clear]").onclick = () => api("/api/appstore/config", { clearKey: true }).then(() => (msg.textContent = "Key gelöscht."));
    el.querySelectorAll("[data-vm]").forEach((b) => (b.onclick = () => {
      el.querySelector("[data-vmstate]").textContent = b.dataset.vm === "start" ? "Wird gestartet (erster Start lädt macOS herunter) …" : "Wird gestoppt …";
      api("/api/vm", { action: b.dataset.vm }).then(() => { win.onClose = null; WM().closeWindow(win.id); openStoreSettings(); })
        .catch((e) => (el.querySelector("[data-vmstate]").textContent = e.message));
    }));
    el.querySelector("[data-vmopen]").onclick = () => A().openVmWindow();
  }

  // ================================================================== Terminal
  A().register("terminal", {
    name: "Terminal", icon: "terminal",
    open(opts) {
      const st = S().get(), host = (st.computerName || "MacBook-Pro").replace(/[^A-Za-z0-9-]+/g, "-");
      const win = WM().createWindow({ appId: "terminal", appName: "Terminal", title: `${st.user.username} — -zsh — 80×24`, width: 680, height: 430, compact: true });
      win.bodyEl.innerHTML = `<div class="terminal" data-t></div>`;
      const term = win.bodyEl.firstChild;
      let cwd = V().homeDir(), hist = [], hi = 0;
      const short = () => (cwd === V().homeDir() ? "~" : cwd.split("/").pop() || "/");
      const out = (html) => { const d = document.createElement("div"); d.innerHTML = html; term.insertBefore(d, term.lastChild); term.scrollTop = term.scrollHeight; };
      const txt = (t, cls) => out(`<span class="${cls || ""}">${esc(t)}</span>`);

      function prompt() {
        const line = document.createElement("div");
        line.className = "t-line";
        line.innerHTML = `<span class="t-prompt">${esc(st.user.username)}@${esc(host)} ${esc(short())} % </span><input spellcheck="false" autocomplete="off">`;
        term.appendChild(line);
        const inp = line.querySelector("input");
        inp.focus();
        inp.onkeydown = (e) => {
          if (e.key === "Enter") {
            const cmd = inp.value;
            line.innerHTML = `<span class="t-prompt">${esc(st.user.username)}@${esc(host)} ${esc(short())} % </span>${esc(cmd)}`;
            line.className = "";
            if (cmd.trim()) { hist.push(cmd); hi = hist.length; }
            const after = run(cmd.trim());
            if (after !== "exit") prompt();
          } else if (e.key === "ArrowUp") { e.preventDefault(); if (hi > 0) inp.value = hist[--hi]; }
          else if (e.key === "ArrowDown") { e.preventDefault(); inp.value = hi < hist.length - 1 ? hist[++hi] : ((hi = hist.length), ""); }
          else if (e.key === "Tab") {
            e.preventDefault();
            const parts = inp.value.split(" "), last = parts.pop(), dir = last.includes("/") ? last.slice(0, last.lastIndexOf("/") + 1) : "";
            const base = V().normalizePath(dir || ".", cwd), m = (V().listDir(base) || []).filter((x) => x.name.startsWith(last.slice(dir.length)));
            if (m.length === 1) inp.value = [...parts, dir + m[0].name + (m[0].node.type === "dir" && !m[0].node.isAppBundle ? "/" : "")].join(" ");
            else if (m.length > 1) txt(m.map((x) => x.name).join("  "));
          } else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); [...term.children].slice(0, -1).forEach((c) => c.remove()); }
        };
      }

      function run(line) {
        if (!line) return;
        let redirect = null;
        const m = line.match(/^(.*?)\s*(>>?)\s*(\S+)$/);
        if (m && !line.startsWith("say")) { line = m[1]; redirect = { append: m[2] === ">>", path: V().normalizePath(m[3], cwd) }; }
        const args = (line.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((a) => a.replace(/^["']|["']$/g, ""));
        const cmd = args.shift();
        const path = (p) => V().normalizePath(p || ".", cwd);
        let buffer = [];
        const print = (t, cls) => (redirect ? buffer.push(t) : txt(t, cls));
        switch (cmd) {
          case "help": print("Befehle: ls, cd, pwd, cat, echo, mkdir, touch, rm, mv, cp, open, clear, whoami, hostname, date, uname, sw_vers, history, say, top, mkapp, neofetch, exit"); break;
          case "ls": {
            const flags = args.filter((a) => a.startsWith("-")).join(""), target = path(args.find((a) => !a.startsWith("-")));
            const node = V().getNode(target);
            if (!node) { print(`ls: ${target}: No such file or directory`, "t-err"); break; }
            const list = node.type === "dir" ? V().listDir(target, flags.includes("a")) : [{ name: target.split("/").pop(), node }];
            if (flags.includes("l")) list.forEach((e) => out(`<span class="t-dim">${e.node.type === "dir" ? "drwxr-xr-x" : "-rw-r--r--"}  ${esc(st.user.username)}  staff  ${String(A().sizeOf(e.node) || 0).padStart(8)}  </span><span class="${e.node.isAppBundle ? "t-app" : e.node.type === "dir" ? "t-dir" : ""}">${esc(e.name)}</span>`));
            else if (redirect) print(list.map((e) => e.name).join("\n"));
            else out(list.map((e) => `<span class="${e.node.isAppBundle ? "t-app" : e.node.type === "dir" ? "t-dir" : ""}">${esc(e.name)}</span>`).join("    "));
            break;
          }
          case "cd": {
            const t = path(args[0] || "~"), n = V().getNode(t);
            if (n && n.type === "dir") cwd = t; else print(`cd: no such file or directory: ${args[0]}`, "t-err");
            break;
          }
          case "pwd": print(cwd); break;
          case "cat": args.forEach((a) => { const c = V().readFile(path(a)); c == null ? print(`cat: ${a}: No such file or directory`, "t-err") : print(c.startsWith("data:") ? "(Binärdatei)" : c); }); break;
          case "echo": print(args.join(" ")); break;
          case "mkdir": args.filter((a) => a !== "-p").forEach((a) => V().mkdir(path(a)) || print(`mkdir: ${a}: File exists`, "t-err")); break;
          case "touch": args.forEach((a) => V().getNode(path(a)) || V().writeFile(path(a), "", "text/plain")); break;
          case "rm": args.filter((a) => !a.startsWith("-")).forEach((a) => { const n = V().getNode(path(a)); if (!n) print(`rm: ${a}: No such file or directory`, "t-err"); else if (n.type === "dir" && !args.some((x) => /^-.*r/.test(x))) print(`rm: ${a}: is a directory`, "t-err"); else V().deleteNode(path(a)); }); break;
          case "mv": case "cp": {
            const [src, dst] = args.map(path), n = V().getNode(src);
            if (!n || !dst) { print(`${cmd}: ungültige Argumente`, "t-err"); break; }
            const dn = V().getNode(dst);
            if (cmd === "mv") {
              if (dn && dn.type === "dir") V().moveNode(src, dst);
              else { const moved = V().moveNode(src, dst.split("/").slice(0, -1).join("/") || "/"); if (moved) V().renameNode(moved, dst.split("/").pop()); }
            }
            else if (n.type === "file") V().writeFile(dn && dn.type === "dir" ? dst + "/" + src.split("/").pop() : dst, n.content, n.mime);
            else print("cp: Ordner werden nicht unterstützt (-r fehlt)", "t-err");
            break;
          }
          case "open": {
            if (args[0] === "-a") { const app = A().allApps().find((a) => a.name.toLowerCase() === args.slice(1).join(" ").toLowerCase()); app ? A().launch(app.id) : print(`Unable to find application named '${args.slice(1).join(" ")}'`, "t-err"); }
            else if (/^https?:\/\//.test(args[0] || "")) A().launch("safari", { url: args[0], forceNew: true });
            else args.forEach((a) => (V().getNode(path(a)) ? A().openPath(path(a)) : print(`The file ${path(a)} does not exist.`, "t-err")));
            break;
          }
          case "clear": [...term.children].forEach((c) => c.remove()); break;
          case "whoami": print(st.user.username); break;
          case "hostname": print(host + ".local"); break;
          case "date": print(new Intl.DateTimeFormat("de-DE", { dateStyle: "full", timeStyle: "long", timeZone: st.region.timezone }).format(new Date())); break;
          case "uname": print(args.includes("-a") ? `Darwin ${host}.local 25.1.0 Darwin Kernel Version 25.1.0: root:xnu-12377.41.6~2/RELEASE_ARM64_T6041 arm64` : "Darwin"); break;
          case "sw_vers": print("ProductName:\t\tmacOS\nProductVersion:\t\t26.1\nBuildVersion:\t\t25B78"); break;
          case "history": hist.forEach((h, i) => print(`${String(i + 1).padStart(5)}  ${h}`)); break;
          case "which": args.forEach((a) => print(`/bin/${a}`)); break;
          case "say": if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(args.join(" ")); u.lang = "de-DE"; speechSynthesis.speak(u); } break;
          case "top": A().launch("activity"); break;
          case "neofetch": out(`<span class="t-app">                    'c.</span>   <b>${esc(st.user.username)}@${esc(host)}</b>\n<span class="t-app">                 ,xNMM.</span>    OS: macOS Tahoe 26.1 arm64\n<span style="color:#30d158">       .OMMMMo</span>          Shell: zsh 5.9\n<span style="color:#ffd60a">       OMMM0,</span>           Resolution: ${screen.width}x${screen.height}\n<span style="color:#ff9f0a">     .;loddo:' loolloddol;.</span>  CPU: Apple M4 Pro (${navigator.hardwareConcurrency || 8})\n<span style="color:#ff453a">   cKMMMMMMMMMMNWMMMMMMMMMM0:</span> Locale: de_DE.UTF-8`); break;
          case "mkapp": {
            const name = args.join(" ") || "Neue App";
            const html = `<!doctype html><html><body style="font-family:-apple-system,sans-serif;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h1>${esc(name)}</h1><p>Bearbeite mich mit TextEdit:<br><code>Contents/MacOS/${esc(name)}</code></p></div></body></html>`;
            V().createAppBundle("/Applications", { id: "local-" + name.toLowerCase().replace(/\W+/g, "-"), name, icon: "generic", html });
            print(`${name}.app wurde in /Applications erstellt.`);
            break;
          }
          case "exit": WM().closeWindow(win.id); return "exit";
          default: print(`zsh: command not found: ${cmd}`, "t-err");
        }
        if (redirect) {
          const prev = redirect.append ? V().readFile(redirect.path) || "" : "";
          V().writeFile(redirect.path, prev + buffer.join("\n") + "\n", "text/plain");
        }
      }

      const last = new Date(+(localStorage.getItem("tahoe_term_last") || Date.now()));
      txt(`Last login: ${new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(last).replace(/,/g, "")} on ttys000`);
      try { localStorage.setItem("tahoe_term_last", String(Date.now())); } catch { /* ignore */ }
      prompt();
      term.onclick = () => { if (!getSelection().toString()) { const i = term.querySelector(".t-line input"); i && i.focus(); } };
      return win;
    },
  });

  // ================================================================== TextEdit
  A().register("textedit", {
    name: "TextEdit", icon: "textedit",
    open(opts) {
      let path = opts.file || null;
      const node = path && V().getNode(path);
      const name = () => (path ? path.split("/").pop() : "Ohne Titel");
      const win = WM().createWindow({ appId: "textedit", appName: "TextEdit", title: name(), width: 700, height: 560, compact: true });
      const code = path && /\.(js|json|css|html?|sh|py|plist|xml)$/i.test(path);
      win.bodyEl.innerHTML = `<textarea class="textedit-area ${code ? "mono" : ""}" spellcheck="false"></textarea>`;
      const ta = win.bodyEl.firstChild;
      ta.value = node && typeof node.content === "string" && !node.content.startsWith("data:") ? node.content : "";
      let dirty = false, timer = null;
      const save = async () => {
        if (!path) {
          const n = await UI().prompt("Sichern unter:", "Das Dokument wird in „Dokumente“ gesichert.", "Ohne Titel.txt", "Sichern");
          if (!n) return false;
          path = V().homeDir() + "/Documents/" + n;
        }
        V().writeFile(path, ta.value, "text/plain");
        dirty = false;
        WM().setTitle(win.id, name());
        return true;
      };
      ta.oninput = () => {
        dirty = true;
        WM().setTitle(win.id, name() + " — Bearbeitet");
        if (path) { clearTimeout(timer); timer = setTimeout(save, 800); } // autosave like macOS
      };
      win.onClose = () => {
        if (!dirty || path) { if (dirty) save(); return true; }
        UI().dialog({ title: "Möchtest du die Änderungen am Dokument „Ohne Titel“ sichern?", message: "Deine Änderungen gehen verloren, wenn du sie nicht sicherst.", buttons: [{ label: "Sichern …", primary: true }, { label: "Nicht sichern", danger: true }, { label: "Abbrechen", cancel: true }] })
          .then(async (r) => { if (r.index === 0 && !(await save())) return; if (r.index <= 1) { win.onClose = null; WM().closeWindow(win.id); } });
        return false;
      };
      win.save = save;
      setTimeout(() => ta.focus(), 50);
      return win;
    },
    menus: (win) => [{ title: "Ablage", items: [
      { label: "Neu", shortcut: "⌘N", action: () => A().launch("textedit", { forceNew: true }) },
      { label: "Öffnen …", shortcut: "⌘O", action: () => A().launch("finder", { path: V().homeDir() + "/Documents", forceNew: true }) },
      { sep: true },
      { label: "Sichern …", shortcut: "⌘S", disabled: !win || !win.save, action: () => win.save() },
      { label: "Schließen", shortcut: "⌘W", disabled: !win, action: () => WM().closeWindow(win.id) },
    ] }],
  });

  // ================================================================== Preview
  A().register("preview", {
    name: "Vorschau", icon: "preview",
    open(opts) {
      if (!opts.file) {
        A().launch("finder", { path: V().homeDir() + "/Pictures", forceNew: true });
        return null;
      }
      const node = V().getNode(opts.file), name = opts.file.split("/").pop(), e = A().ext(name);
      const win = WM().createWindow({ appId: "preview", appName: "Vorschau", title: name, width: 760, height: 560, compact: true });
      const c = String(node.content || "");
      let body;
      if (A().IMAGE.includes(e)) {
        body = `<img src="${esc(c.startsWith("data:") ? c : "data:image/svg+xml;charset=utf-8," + encodeURIComponent(c))}" alt="">`;
      } else if (e === "pdf" && c.startsWith("data:")) {
        const blob = new Blob([Uint8Array.from(atob(c.split(",")[1]), (ch) => ch.charCodeAt(0))], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);
        win.onClose = () => URL.revokeObjectURL(url);
        win.bodyEl.innerHTML = `<iframe src="${url}" style="flex:1;border:none"></iframe>`;
        return win;
      } else {
        const bytes = c.startsWith("data:") ? Uint8Array.from(atob(c.split(",")[1] || ""), (ch) => ch.charCodeAt(0)) : new TextEncoder().encode(c);
        const info = V().inspectBinary(bytes);
        body = `<pre>${esc(`Datei:    ${name}\nFormat:   ${info.format}\nArchitektur: ${info.archs.join(", ") || "–"}\nGröße:    ${A().fmtSize(bytes.length)}\n\n${info.isMachO ? "Native macOS-Programme laufen in der macOS-VM (App Store → Einstellungen)." : ""}`)}</pre>`;
      }
      win.bodyEl.innerHTML = `<div class="preview-stage">${body}</div>`;
      return win;
    },
  });
})();
