(function () {
  "use strict";

  const S = () => window.TahoeState;
  const V = () => window.TahoeVFS;
  const WM = () => window.TahoeWM;
  const I = () => window.TahoeIcons;
  const UI = () => window.TahoeUI;
  const g = (n, s = 16) => window.TahoeIcons.glyph(n, s);
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // ------------------------------------------------------------------ registry
  const REG = {};
  function register(id, def) { REG[id] = def; }

  function storeApps() { return V().getInstalledApps().filter((a) => !REG[a.id]); }

  function meta(id) {
    if (id === "launchpad") return { id, name: "Apps", icon: "apps" };
    if (id === "finder") return { id, name: "Finder", icon: "finder" };
    const b = V().BUILTIN_APPS.find((x) => x.id === id);
    if (b) return { id, name: b.name, icon: b.icon };
    if (REG[id]) return { id, name: REG[id].name, icon: REG[id].icon };
    const s = V().getInstalledApps().find((a) => a.id === id);
    return s ? { id, name: s.name, icon: s.icon || "generic", iconUrl: s.iconUrl, shaped: s.shaped, store: s } : null;
  }

  function icon(id, size = 64) {
    const m = meta(id) || { icon: "generic" };
    return I().app(m.icon, size, m.iconUrl ? { src: "/api/appstore/artwork?url=" + encodeURIComponent(m.iconUrl), shaped: m.shaped } : {});
  }

  function allApps() {
    return V().getInstalledApps().map((a) => meta(a.id)).filter(Boolean);
  }

  const activeAppId = () => (WM().getActiveWindow() || { appId: "finder" }).appId;

  function launch(id, opts = {}) {
    if (id === "launchpad") return window.TahoeSystemUI.toggleLaunchpad(true);
    const wins = WM().appWindows(id);
    if (wins.length && !opts.forceNew && !opts.path && !opts.url && !opts.pane && !opts.file) {
      const top = wins.sort((a, b) => +b.el.style.zIndex - +a.el.style.zIndex)[0];
      WM().focusWindow(top.id);
      return top;
    }
    if (REG[id]) return REG[id].open(opts);
    const m = meta(id);
    if (m && m.store) return openStoreApp(m.store);
    return null;
  }

  function menus(appId, win) { return REG[appId] && REG[appId].menus ? REG[appId].menus(win) : null; }

  function about(appId) {
    const m = meta(appId) || { name: appId };
    UI().dialog({ title: m.name, message: `Version ${m.store ? m.store.version : "26.1"}\n© 2025 ${m.store ? m.store.sellerName || "" : "Apple Inc."}`, icon: icon(appId, 64), buttons: [{ label: "OK", primary: true }] });
  }

  // ------------------------------------------------------------------ files
  const DISPLAY = { Desktop: "Schreibtisch", Documents: "Dokumente", Downloads: "Downloads", Pictures: "Bilder", Music: "Musik", Movies: "Filme", Applications: "Programme", ".Trash": "Papierkorb" };
  function displayName(path) {
    if (path === "/") return "Macintosh HD";
    const name = path.split("/").pop();
    return DISPLAY[name] || name;
  }
  const ext = (name) => (name.match(/\.([a-z0-9]+)$/i) || [, ""])[1].toLowerCase();
  const IMAGE = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "heic"], AUDIO = ["mp3", "m4a", "wav", "ogg", "aac", "flac"], TEXT = ["txt", "md", "json", "js", "css", "csv", "xml", "plist", "sh", "py", "log"];

  function fileIcon(entry, size = 64) {
    const n = entry.node;
    if (n.isAppBundle && n.appMeta) return I().app(n.appMeta.icon, size, n.appMeta.iconUrl ? { src: "/api/appstore/artwork?url=" + encodeURIComponent(n.appMeta.iconUrl), shaped: n.appMeta.shaped } : {});
    if (n.type === "dir") {
      const special = { Downloads: "folder-downloads", Documents: "folder-documents", Desktop: "folder-desktop", Applications: "folder-apps", Pictures: "folder-pictures", Music: "folder-music" }[entry.name];
      return I().file(entry.path === V().homeDir() ? "folder-home" : special || "folder", size);
    }
    const e = ext(entry.name);
    if (IMAGE.includes(e) && typeof n.content === "string" && size >= 40) {
      const src = n.content.startsWith("data:") ? n.content : "data:image/svg+xml;charset=utf-8," + encodeURIComponent(n.content);
      return `<img src="${esc(src)}" alt="" style="max-width:${size}px;max-height:${size}px;border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,.25);background:#fff">`;
    }
    return I().file(IMAGE.includes(e) ? "doc-image" : e === "html" || e === "htm" ? "doc-html" : e === "md" ? "doc-md" : e === "pdf" ? "doc-pdf" : e === "zip" ? "doc-zip" : "doc-text", size);
  }

  function kindOf(entry) {
    const n = entry.node;
    if (n.isAppBundle) return "Programm";
    if (n.type === "dir") return "Ordner";
    const e = ext(entry.name);
    return IMAGE.includes(e) ? `${e.toUpperCase()}-Bild` : AUDIO.includes(e) ? "Audio" : e === "pdf" ? "PDF-Dokument" : e === "html" ? "HTML-Dokument" : e ? `${e.toUpperCase()}-Dokument` : "Dokument";
  }

  function sizeOf(node) {
    if (node.type === "dir") return null;
    const c = String(node.content || "");
    return c.startsWith("data:") ? Math.round((c.length - c.indexOf(",")) * 0.75) : new Blob([c]).size;
  }
  const fmtSize = (b) => (b == null ? "--" : b < 1000 ? b + " Byte" : b < 1e6 ? (b / 1e3).toFixed(1).replace(".", ",") + " KB" : (b / 1e6).toFixed(1).replace(".", ",") + " MB");
  const fmtDate = (t) => new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: S().get().region.timezone }).format(new Date(t || Date.now()));

  function openPath(path) {
    const node = V().getNode(path);
    if (!node) return;
    if (node.isAppBundle) {
      const m = node.appMeta || {};
      return REG[m.id] || m.id === "finder" ? launch(m.id) : openStoreApp(m);
    }
    if (node.type === "dir") return launch("finder", { path, forceNew: true });
    const e = ext(path);
    if (IMAGE.includes(e) || e === "pdf" || node.mime === "application/x-mach-binary") return launch("preview", { file: path });
    if (AUDIO.includes(e)) return launch("music", { file: path });
    if (e === "html" || e === "htm") return launch("safari", { file: path, forceNew: true });
    return launch("textedit", { file: path });
  }

  function fileMenu(path, after) {
    const node = V().getNode(path), inTrash = path.includes("/.Trash/");
    const done = () => after && after();
    return [
      { label: "Öffnen", action: () => openPath(path) },
      { sep: true },
      ...(inTrash ? [{ label: "Zurücklegen auf Schreibtisch", action: () => { V().moveNode(path, V().homeDir() + "/Desktop"); done(); } }]
        : [{ label: "In den Papierkorb legen", action: () => { V().moveToTrash(path); done(); } }]),
      { sep: true },
      { label: "Informationen", action: () => showInfo(path) },
      { label: "Umbenennen", action: async () => { const n = await UI().prompt("Umbenennen", "", path.split("/").pop()); if (n) { V().renameNode(path, n); done(); } } },
      { label: "Duplizieren", disabled: !node || node.type === "dir", action: () => { const p = path.replace(/(\.[^./]+)?$/, " Kopie$1"); V().writeFile(p, node.content, node.mime); done(); } },
      { sep: true },
      { label: "Im Finder zeigen", action: () => launch("finder", { path: path.split("/").slice(0, -1).join("/") || "/", forceNew: true }) },
    ];
  }

  function showInfo(path) {
    const node = V().getNode(path);
    if (!node) return;
    const entry = { name: path.split("/").pop(), path, node };
    const win = WM().createWindow({ appId: "finder", appName: "Finder", title: `Informationen zu „${entry.name}“`, width: 300, height: 360, compact: true, noResize: true });
    win.bodyEl.innerHTML = `<div style="padding:10px 18px;display:flex;flex-direction:column;gap:12px">
      <div style="display:flex;gap:12px;align-items:center">${fileIcon(entry, 52)}<div><b>${esc(entry.name)}</b><div style="color:var(--text-2);font-size:12px">${fmtSize(sizeOf(node))}</div></div></div>
      <dl class="about-table" style="grid-template-columns:90px 1fr"><dt>Art:</dt><dd>${kindOf(entry)}</dd><dt>Ort:</dt><dd style="overflow-wrap:anywhere">${esc(path.split("/").slice(0, -1).join("/") || "/")}</dd>
      <dt>Erstellt:</dt><dd>${fmtDate(node.createdAt)}</dd><dt>Geändert:</dt><dd>${fmtDate(node.modifiedAt)}</dd>
      ${node.appMeta ? `<dt>Version:</dt><dd>${esc(node.appMeta.version)}</dd><dt>Bundle-ID:</dt><dd style="overflow-wrap:anywhere">${esc(node.appMeta.bundleId)}</dd>` : ""}</dl></div>`;
  }

  // ------------------------------------------------------------------ Finder
  function sidebarItem(icon, label, attrs, selected) {
    return `<button class="sb-item ${selected ? "selected" : ""}" type="button" ${attrs}>${g(icon, 16)}<span>${esc(label)}</span></button>`;
  }

  register("finder", {
    name: "Finder", icon: "finder",
    open(opts) {
      const home = V().homeDir();
      let cwd = opts.path || home, view = "grid", hist = [cwd], hi = 0, filter = "", selected = null;
      const win = WM().createWindow({ appId: "finder", appName: "Finder", title: displayName(cwd), width: 900, height: 540, toolbar: true, minWidth: 520 });
      win.bodyEl.innerHTML = `<div class="split"><aside class="sidebar" data-drag></aside><div class="main-pane">
        <div class="toolbar"><div class="tb-group"><button class="tb-btn" data-a="back">${g("chevron-left", 17)}</button><button class="tb-btn" data-a="fwd">${g("chevron-right", 17)}</button></div>
        <div class="tb-title" data-title></div><span class="spacer"></span>
        <div class="tb-group"><button class="tb-btn" data-v="grid">${g("grid", 16)}</button><button class="tb-btn" data-v="list">${g("list", 16)}</button></div>
        <div class="tb-group"><button class="tb-btn" data-a="newfolder" title="Neuer Ordner">${g("folder", 16)}</button><button class="tb-btn" data-a="import" title="Dateien importieren">${g("share", 16)}</button><button class="tb-btn" data-a="more">${g("ellipsis-circle", 17)}</button></div>
        <div class="tb-search tb-group">${g("search", 14)}<input placeholder="Suchen" data-search></div></div>
        <div class="content-scroll" data-content tabindex="0"></div></div></div>`;
      const $ = (s) => win.bodyEl.querySelector(s);
      const content = $("[data-content]");

      function go(p, push = true) {
        cwd = p;
        selected = null;
        filter = "";
        $("[data-search]").value = "";
        if (push) { hist = hist.slice(0, hi + 1); hist.push(p); hi = hist.length - 1; }
        render();
      }

      function renderSidebar() {
        const favs = [["clock", "Zuletzt benutzt", "@recents"], ["apps", "Programme", "/Applications"], ["display", "Schreibtisch", home + "/Desktop"], ["doc", "Dokumente", home + "/Documents"],
          ["download", "Downloads", home + "/Downloads"], ["photo", "Bilder", home + "/Pictures"], ["note", "Musik", home + "/Music"], ["house", S().get().user.username, home]];
        $(".sidebar").innerHTML = `<div class="sb-section">Favoriten</div>${favs.map(([i, l, p]) => sidebarItem(i, l, `data-p="${esc(p)}"`, cwd === p)).join("")}
          <div class="sb-section">Orte</div>${sidebarItem("disk", "Macintosh HD", 'data-p="/"', cwd === "/")}${sidebarItem("trash", "Papierkorb", `data-p="${esc(home + "/.Trash")}"`, cwd === home + "/.Trash")}`;
        $(".sidebar").querySelectorAll("[data-p]").forEach((b) => {
          b.onclick = () => go(b.dataset.p);
          b.ondragover = (e) => e.preventDefault();
          b.ondrop = (e) => drop(e, b.dataset.p);
        });
      }

      function entries() {
        if (cwd === "@recents") {
          const out = [];
          (function walk(p) { (V().listDir(p) || []).forEach((e) => { if (e.node.type === "dir" && !e.node.isAppBundle) walk(e.path); else if (!e.node.isAppBundle) out.push(e); }); })(home);
          return out.sort((a, b) => b.node.modifiedAt - a.node.modifiedAt).slice(0, 60);
        }
        const list = V().listDir(cwd, cwd === "/") || [];
        return list.filter((e) => !filter || e.name.toLowerCase().includes(filter));
      }

      function render() {
        const title = cwd === "@recents" ? "Zuletzt benutzt" : displayName(cwd);
        $("[data-title]").textContent = title;
        WM().setTitle(win.id, title);
        win.bodyEl.querySelectorAll("[data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === view));
        $("[data-a=back]").disabled = hi <= 0;
        $("[data-a=fwd]").disabled = hi >= hist.length - 1;
        renderSidebar();
        const list = filter && cwd !== "@recents" ? V().search(filter).filter((f) => f.path.startsWith(cwd === "/" ? "/" : cwd + "/")) : entries();
        const isTrash = cwd === home + "/.Trash";
        if (!list.length) {
          content.innerHTML = `<div class="f-empty">${isTrash ? "Der Papierkorb ist leer." : filter ? "Keine Treffer" : "Dieser Ordner ist leer.<br><small>Ziehe Dateien hierher, um sie zu importieren.</small>"}</div>`;
        } else if (view === "grid") {
          content.innerHTML = `${isTrash ? `<div style="display:flex;justify-content:flex-end;padding:10px 16px 0"><button class="btn small" data-a="empty">Entleeren</button></div>` : ""}<div class="finder-grid">${list.map((e) =>
            `<button class="f-item ${selected === e.path ? "selected" : ""}" type="button" data-path="${esc(e.path)}" draggable="true"><span class="f-icon">${fileIcon(e, 62)}</span><span class="f-name">${esc(displayName(e.path).replace(/\.app$/, ""))}</span></button>`).join("")}</div>`;
        } else {
          content.innerHTML = `<table class="f-list"><thead><tr><th>Name</th><th>Änderungsdatum</th><th>Größe</th><th>Art</th></tr></thead><tbody>${list.map((e) =>
            `<tr class="${selected === e.path ? "selected" : ""}" data-path="${esc(e.path)}" draggable="true"><td><span class="f-cell-name">${fileIcon(e, 18)}${esc(displayName(e.path))}</span></td><td>${fmtDate(e.node.modifiedAt)}</td><td>${fmtSize(sizeOf(e.node))}</td><td>${kindOf(e)}</td></tr>`).join("")}</tbody></table>`;
        }
        const emptyBtn = content.querySelector("[data-a=empty]");
        if (emptyBtn) emptyBtn.onclick = () => window.TahoeSystemUI.emptyTrash();
        content.querySelectorAll("[data-path]").forEach((el) => {
          const p = el.dataset.path, node = V().getNode(p);
          el.onclick = (ev) => { ev.stopPropagation(); selected = p; content.querySelectorAll(".selected").forEach((x) => x.classList.remove("selected")); el.classList.add("selected"); };
          el.ondblclick = () => (node && node.type === "dir" && !node.isAppBundle ? go(p) : openPath(p));
          el.oncontextmenu = (ev) => { ev.preventDefault(); ev.stopPropagation(); el.onclick(ev); UI().showMenu(fileMenu(p, render), ev.clientX, ev.clientY); };
          el.ondragstart = (ev) => ev.dataTransfer.setData("text/tahoe-path", p);
          if (node && node.type === "dir" && !node.isAppBundle) {
            el.ondragover = (ev) => { ev.preventDefault(); el.classList.add("drop-target"); };
            el.ondragleave = () => el.classList.remove("drop-target");
            el.ondrop = (ev) => { el.classList.remove("drop-target"); drop(ev, p); };
          }
        });
      }

      function drop(e, dest) {
        e.preventDefault();
        e.stopPropagation();
        const p = e.dataTransfer.getData("text/tahoe-path");
        if (p) { if (p !== dest) V().moveNode(p, dest); }
        else if (e.dataTransfer.files.length) window.TahoeSystemUI.importHostFiles(e.dataTransfer.files, dest);
        render();
      }

      content.ondragover = (e) => e.preventDefault();
      content.ondrop = (e) => cwd !== "@recents" && drop(e, cwd);
      content.onclick = () => { selected = null; content.querySelectorAll(".selected").forEach((x) => x.classList.remove("selected")); };
      content.oncontextmenu = (e) => {
        if (e.target.closest("[data-path]") || cwd === "@recents") return;
        e.preventDefault();
        UI().showMenu([
          { label: "Neuer Ordner", action: () => { V().newFolder(cwd); render(); } },
          { label: "Neues Textdokument", action: async () => { const n = await UI().prompt("Neues Dokument", "Name:", "Ohne Titel.txt"); if (n) { V().writeFile(cwd + "/" + n, "", "text/plain"); render(); } } },
          { sep: true },
          { label: "Dateien importieren …", action: () => window.TahoeSystemUI.triggerFileImport(cwd) },
          { sep: true },
          { label: "Als Symbole", checked: view === "grid", action: () => { view = "grid"; render(); } },
          { label: "Als Liste", checked: view === "list", action: () => { view = "list"; render(); } },
        ], e.clientX, e.clientY);
      };
      content.onkeydown = (e) => {
        if (!selected) return;
        if (e.key === "Enter") { e.preventDefault(); fileMenu(selected, render).find((i) => i.label === "Umbenennen").action(); }
        if (e.key === "Delete" || (e.key === "Backspace" && (e.metaKey || e.ctrlKey))) { V().moveToTrash(selected); selected = null; render(); }
      };
      win.bodyEl.querySelector("[data-a=back]").onclick = () => { if (hi > 0) { hi--; go(hist[hi], false); } };
      win.bodyEl.querySelector("[data-a=fwd]").onclick = () => { if (hi < hist.length - 1) { hi++; go(hist[hi], false); } };
      win.bodyEl.querySelector("[data-a=newfolder]").onclick = () => { if (cwd !== "@recents") { V().newFolder(cwd); render(); } };
      win.bodyEl.querySelector("[data-a=import]").onclick = () => window.TahoeSystemUI.triggerFileImport(cwd === "@recents" ? home + "/Downloads" : cwd);
      win.bodyEl.querySelector("[data-a=more]").onclick = (e) => content.oncontextmenu(Object.assign(e, { target: content }));
      win.bodyEl.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { view = b.dataset.v; render(); }));
      $("[data-search]").oninput = (e) => { filter = e.target.value.trim().toLowerCase(); render(); };
      const onChange = () => document.body.contains(win.el) && render();
      window.addEventListener("tahoe:vfs-changed", onChange);
      win.onClose = () => window.removeEventListener("tahoe:vfs-changed", onChange);
      render();
      return win;
    },
  });

  // ------------------------------------------------------------------ Safari
  const FAVORITES = [
    ["Apple", "https://www.apple.com/de/", "#1d1d1f", ""], ["Google", "https://www.google.com", "#fff", "G"], ["Wikipedia", "https://de.wikipedia.org", "#fff", "W"],
    ["YouTube", "https://www.youtube.com", "#ff0033", "▶"], ["WhatsApp", "https://web.whatsapp.com", "#25d366", "✆"], ["iCloud", "https://www.icloud.com", "#3d8bff", "☁"],
    ["GitHub", "https://github.com", "#24292f", "⌥"], ["OpenStreetMap", "https://www.openstreetmap.org", "#7ebc6f", "⌖"],
  ];

  function normalizeUrl(raw) {
    const t = String(raw || "").trim();
    if (!t) return "";
    if (/^https?:\/\//i.test(t)) return t;
    if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(t) && !t.includes(" ")) return "https://" + t;
    return "https://www.google.com/search?q=" + encodeURIComponent(t);
  }

  register("safari", {
    name: "Safari", icon: "safari",
    open(opts) {
      const win = WM().createWindow({ appId: "safari", appName: "Safari", title: "Startseite", width: 1080, height: 700, toolbar: true, minWidth: 480 });
      win.bodyEl.innerHTML = `<div class="toolbar with-traffic">
          <div class="tb-group"><button class="tb-btn" data-a="back">${g("chevron-left", 17)}</button><button class="tb-btn" data-a="fwd">${g("chevron-right", 17)}</button></div>
          <div class="safari-bar"><div class="safari-url tb-group">${g("lock", 13)}<input data-url placeholder="Suchbegriff oder Websitename eingeben" spellcheck="false"><button class="tb-btn" data-a="reload" style="height:24px;min-width:24px">${g("reload", 14)}</button><div class="safari-progress"></div></div></div>
          <div class="tb-group"><button class="tb-btn" data-a="share">${g("share", 16)}</button><button class="tb-btn" data-a="newtab">${g("plus", 16)}</button></div></div>
        <div class="safari-tabs hidden" data-tabs></div><div class="safari-view" data-view></div>`;
      const $ = (s) => win.bodyEl.querySelector(s);
      const urlInput = $("[data-url]"), viewEl = $("[data-view]"), progress = $(".safari-progress");
      const tabs = [];
      let active = null;
      const runtime = window.TahoeRuntime.available();

      function newTab(url, html) {
        const pane = document.createElement("div");
        pane.style.cssText = "position:absolute;inset:0";
        viewEl.appendChild(pane);
        const tab = { id: Math.random().toString(36).slice(2), url: "", title: "Startseite", pane, ctl: null, info: null };
        tabs.push(tab);
        select(tab);
        if (html != null) showHtml(tab, html);
        else if (url) navigate(tab, url);
        else showStart(tab);
        return tab;
      }

      function select(tab) {
        active = tab;
        tabs.forEach((t) => (t.pane.style.display = t === tab ? "" : "none"));
        syncChrome();
        tab.ctl && tab.ctl.focus && tab.ctl.focus();
      }

      function closeTab(tab) {
        tab.ctl && tab.ctl.close && tab.ctl.close();
        tab.pane.remove();
        tabs.splice(tabs.indexOf(tab), 1);
        if (!tabs.length) return WM().closeWindow(win.id);
        if (active === tab) select(tabs[tabs.length - 1]);
        else syncChrome();
      }

      function syncChrome() {
        const t = active;
        if (document.activeElement !== urlInput) urlInput.value = t.url && !t.url.startsWith("about:") ? t.url.replace(/^https:\/\//, "").replace(/\/$/, "") : "";
        WM().setTitle(win.id, t.title || "Safari");
        $("[data-a=back]").disabled = !(t.info && t.info.canBack);
        $("[data-a=fwd]").disabled = !(t.info && t.info.canForward);
        const bar = $("[data-tabs]");
        bar.classList.toggle("hidden", tabs.length < 2);
        bar.innerHTML = tabs.map((x) => `<button class="safari-tab ${x === t ? "active" : ""}" data-id="${x.id}"><span class="t-x" data-x="${x.id}">${g("xmark", 10)}</span><span class="t-label">${esc(x.title || "Ohne Titel")}</span></button>`).join("");
        bar.querySelectorAll("[data-id]").forEach((b) => (b.onclick = (e) => { const tab = tabs.find((x) => x.id === b.dataset.id); if (e.target.closest("[data-x]")) closeTab(tab); else select(tab); }));
      }

      function showStart(tab) {
        tab.url = "";
        tab.title = "Startseite";
        const hist = S().get().safariHistory || [];
        tab.pane.innerHTML = `<div class="start-page"><h2>Favoriten</h2><div class="fav-grid">${FAVORITES.map(([n, u, c, l]) =>
          `<button class="fav" data-u="${u}"><span class="fav-tile" style="background:${c};color:${c === "#fff" ? "#444" : "#fff"}">${n === "Apple" ? '<svg viewBox="0 0 170 170" width="30" height="30" fill="#fff"><use href="#apple-glyph"/></svg>' : l}</span>${n}</button>`).join("")}</div>
          ${hist.length ? `<h2 style="margin-top:34px">Häufig besucht</h2><div class="fav-grid">${hist.slice(0, 8).map((h) => `<button class="fav" data-u="${esc(h.url)}"><span class="fav-tile" style="background:var(--fill);color:var(--text)">${esc(h.host[0].toUpperCase())}</span>${esc(h.host.replace(/^www\./, ""))}</button>`).join("")}</div>` : ""}</div>`;
        tab.pane.querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => navigate(tab, b.dataset.u)));
        syncChrome();
      }

      function showHtml(tab, html) {
        tab.title = "Lokale Datei";
        tab.pane.innerHTML = `<iframe sandbox="allow-scripts allow-forms allow-modals"></iframe>`;
        tab.pane.firstChild.srcdoc = html;
        syncChrome();
      }

      function remember(url) {
        try {
          const host = new URL(url).hostname;
          const st = S().get();
          st.safariHistory = [{ host, url }, ...(st.safariHistory || []).filter((h) => h.host !== host)].slice(0, 12);
          S().save();
        } catch { /* invalid url */ }
      }

      function navigate(tab, raw) {
        const url = normalizeUrl(raw);
        if (!url) return showStart(tab);
        if (!S().get().system.wifi) {
          tab.pane.innerHTML = `<div class="empty-state">${g("wifi", 42)}<h3>Du bist nicht mit dem Internet verbunden.</h3><div>Aktiviere WLAN im Kontrollzentrum.</div></div>`;
          return;
        }
        tab.url = url;
        tab.title = url.replace(/^https?:\/\//, "").split("/")[0];
        progress.classList.remove("loading");
        void progress.offsetWidth;
        progress.classList.add("loading");
        setTimeout(() => progress.classList.remove("loading"), 2500);
        remember(url);
        if (runtime) {
          if (tab.ctl && tab.ctl.navigate && tab.ctl.id) tab.ctl.navigate(url);
          else {
            tab.ctl = window.TahoeRuntime.mount(tab.pane, {
              url, profile: "safari",
              onInfo: (info) => {
                tab.info = info;
                if (info.url && !info.url.startsWith("about:")) tab.url = info.url;
                if (info.title) tab.title = info.title;
                if (tab === active) syncChrome();
              },
            });
          }
        } else {
          tab.pane.innerHTML = `<iframe src="${esc(url)}" referrerpolicy="no-referrer"></iframe>`;
        }
        syncChrome();
      }

      urlInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { navigate(active, urlInput.value); urlInput.blur(); } });
      urlInput.addEventListener("focus", () => { urlInput.value = active.url || ""; urlInput.select(); });
      urlInput.addEventListener("blur", syncChrome);
      $("[data-a=back]").onclick = () => active.ctl && active.ctl.back();
      $("[data-a=fwd]").onclick = () => active.ctl && active.ctl.forward();
      $("[data-a=reload]").onclick = () => (active.ctl && active.ctl.id ? active.ctl.reload() : active.url && navigate(active, active.url));
      $("[data-a=newtab]").onclick = () => { newTab(); urlInput.focus(); };
      $("[data-a=share]").onclick = (e) => UI().showMenu([
        { label: "Link kopieren", disabled: !active.url, action: () => navigator.clipboard && navigator.clipboard.writeText(active.url) },
        { label: "Im Systembrowser öffnen", disabled: !active.url, action: () => window.open(active.url, "_blank", "noopener") },
      ], e.clientX - 80, e.clientY + 16);
      win.onClose = () => tabs.forEach((t) => t.ctl && t.ctl.close && t.ctl.close());
      win.safari = { newTab, navigate: (u) => navigate(active, u) };

      if (opts.file) newTab(null, V().readFile(opts.file) || "");
      else newTab(opts.url);
      if (!opts.url && !opts.file) setTimeout(() => urlInput.focus(), 60);
      return win;
    },
    menus: (win) => [{ title: "Ablage", items: [
      { label: "Neues Fenster", shortcut: "⌘N", action: () => launch("safari", { forceNew: true }) },
      { label: "Neuer Tab", shortcut: "⌘T", disabled: !win || !win.safari, action: () => win.safari.newTab() },
      { sep: true },
      { label: "Fenster schließen", shortcut: "⇧⌘W", disabled: !win, action: () => WM().closeWindow(win.id) },
    ] }],
  });

  // ------------------------------------------------------------------ store apps (real web apps in the runtime)
  function openStoreApp(m) {
    if (m.html) return openHtmlApp(m.name, m.html, m.id);
    if (m.webUrl && window.TahoeRuntime.available()) {
      const win = WM().createWindow({ appId: m.id, appName: m.name, title: m.name, width: 1100, height: 720, compact: true, minWidth: 420 });
      win.bodyEl.innerHTML = `<div style="position:relative;flex:1"></div>`;
      const ctl = window.TahoeRuntime.mount(win.bodyEl.firstChild, { url: m.webUrl, profile: "app-" + m.id });
      win.onClose = () => ctl.close && ctl.close();
      return win;
    }
    const vmUp = (window.TahoeHostCapabilities || {}).macosVmRunning;
    UI().dialog({
      title: `„${m.name}“ kann nicht direkt geöffnet werden.`,
      message: m.webUrl
        ? "Für Web-Apps braucht der Server Google Chrome oder Chromium."
        : "Dies ist eine native macOS-App. Sie läuft in der macOS-VM (Docker + KVM) – starte die VM im App Store unter „Einstellungen“.",
      icon: icon(m.id, 64),
      buttons: [{ label: vmUp ? "macOS-VM öffnen" : "Im App Store zeigen", primary: true }, { label: "Abbrechen", cancel: true }],
    }).then((r) => {
      if (r.index !== 0) return;
      if (vmUp) openVmWindow();
      else launch("appstore", { trackId: m.trackId });
    });
    return null;
  }

  function openHtmlApp(name, html, id) {
    const win = WM().createWindow({ appId: id || "html-" + Date.now(), appName: name, title: name, width: 760, height: 520, compact: true });
    win.bodyEl.innerHTML = `<iframe sandbox="allow-scripts allow-forms allow-modals" style="flex:1;border:none;background:#fff"></iframe>`;
    win.bodyEl.firstChild.srcdoc = html;
    return win;
  }

  function openVmWindow() {
    const win = WM().createWindow({ appId: "macos-vm", appName: "macOS-VM", title: "macOS-VM", width: 1180, height: 760, compact: true });
    win.bodyEl.innerHTML = `<iframe src="http://127.0.0.1:8006" style="flex:1;border:none;background:#000"></iframe>`;
    return win;
  }

  window.TahoeApps = {
    register, launch, meta, icon, allApps, menus, about, openPath, fileIcon, fileMenu, kindOf, sizeOf, fmtSize, fmtDate, displayName,
    openStoreApp, openHtmlApp, openVmWindow, normalizeUrl, activeAppId, ext, IMAGE, AUDIO, TEXT, storeApps,
    activeIcon: () => (meta(activeAppId()) || { icon: "finder" }).icon,
  };
})();
