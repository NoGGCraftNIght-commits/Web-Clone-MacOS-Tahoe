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
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const tz = () => S().get().region.timezone;
  const listen = (win, evt, fn) => { window.addEventListener(evt, fn); const prev = win.onClose; win.onClose = () => { window.removeEventListener(evt, fn); return prev ? prev() : true; }; };

  function splitWindow(opts, sidebarHtml, toolbarHtml) {
    const win = WM().createWindow({ toolbar: true, ...opts });
    win.bodyEl.innerHTML = `<div class="split">${sidebarHtml != null ? `<aside class="sidebar" data-drag>${sidebarHtml}</aside>` : ""}<div class="main-pane"><div class="toolbar ${sidebarHtml == null ? "with-traffic" : ""}">${toolbarHtml}</div><div class="content-scroll" data-c style="display:flex;flex-direction:column"></div></div></div>`;
    return win;
  }

  // ================================================================== Notes
  A().register("notes", {
    name: "Notizen", icon: "notes",
    open() {
      const st = S().get();
      let sel = st.notes[0] ? st.notes[0].id : null, q = "";
      const win = WM().createWindow({ appId: "notes", appName: "Notizen", title: "Notizen", width: 860, height: 560, toolbar: true });
      win.bodyEl.innerHTML = `<div class="split"><aside class="sidebar" data-drag style="width:190px"><div class="sb-section">iCloud</div><button class="sb-item selected">${g("folder", 16)}<span>Notizen</span><span class="sb-count" data-count></span></button></aside>
        <div class="notes-list" data-list></div><div class="main-pane"><div class="toolbar"><span class="spacer"></span><div class="tb-group"><button class="tb-btn" data-a="del" title="Löschen">${g("trash", 16)}</button><button class="tb-btn" data-a="new" title="Neue Notiz">${g("compose", 17)}</button></div><div class="tb-search tb-group">${g("search", 14)}<input placeholder="Suchen" data-q></div></div>
        <div class="note-editor" data-ed></div></div></div>`;
      const $ = (s) => win.bodyEl.querySelector(s);
      const fmt = (t) => new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: tz() }).format(new Date(t));
      const titleOf = (n) => (n.body.trim().split("\n")[0] || "Neue Notiz").slice(0, 60);

      function renderList() {
        const list = st.notes.filter((n) => !q || n.body.toLowerCase().includes(q)).sort((a, b) => b.updatedAt - a.updatedAt);
        $("[data-count]").textContent = st.notes.length;
        $("[data-list]").innerHTML = list.length ? list.map((n) => `<button class="note-item ${n.id === sel ? "selected" : ""}" data-id="${n.id}"><b>${esc(titleOf(n))}</b><span>${new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: tz() }).format(new Date(n.updatedAt))}  ${esc(n.body.split("\n").slice(1).join(" ").trim() || "Kein zusätzlicher Text")}</span></button>`).join("")
          : `<div class="f-empty" style="padding:40px 10px">Keine Notizen</div>`;
        $("[data-list]").querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => { sel = b.dataset.id; renderList(); renderEditor(); }));
      }

      function renderEditor() {
        const n = st.notes.find((x) => x.id === sel);
        $("[data-ed]").innerHTML = n ? `<div class="note-date">${fmt(n.updatedAt)}</div><textarea spellcheck="true"></textarea>` : `<div class="empty-state">Keine Notiz ausgewählt</div>`;
        if (!n) return;
        const ta = $("[data-ed] textarea");
        ta.value = n.body;
        ta.oninput = () => { n.body = ta.value; n.updatedAt = Date.now(); S().save(); renderList(); };
        ta.focus();
      }

      $("[data-a=new]").onclick = () => { const n = { id: uid(), body: "", updatedAt: Date.now() }; st.notes.unshift(n); sel = n.id; S().save(); renderList(); renderEditor(); };
      $("[data-a=del]").onclick = () => { if (!sel) return; st.notes = st.notes.filter((n) => n.id !== sel); sel = st.notes[0] ? st.notes[0].id : null; S().save(); renderList(); renderEditor(); };
      $("[data-q]").oninput = (e) => { q = e.target.value.toLowerCase(); renderList(); };
      renderList();
      renderEditor();
      if (!st.notes.length) $("[data-a=new]").onclick();
      return win;
    },
  });

  // ================================================================== Calculator
  A().register("calculator", {
    name: "Rechner", icon: "calculator",
    open() {
      const win = WM().createWindow({ appId: "calculator", appName: "Rechner", title: "", width: 260, height: 412, compact: true, noResize: true });
      const keys = [["AC", "fn"], ["+/−", "fn"], ["%", "fn"], ["÷", "op"], ["7"], ["8"], ["9"], ["×", "op"], ["4"], ["5"], ["6"], ["−", "op"], ["1"], ["2"], ["3"], ["+", "op"], ["0", "zero"], [","], ["=", "op"]];
      win.bodyEl.innerHTML = `<div class="calc" data-drag><div class="calc-display" data-d>0</div><div class="calc-keys">${keys.map(([k, c]) => `<button class="${c || ""}" data-k="${k}">${k}</button>`).join("")}</div></div>`;
      win.el.querySelector(".win-titlebar").style.background = "rgba(30,30,32,.92)";
      const d = win.bodyEl.querySelector("[data-d]");
      let cur = "0", acc = null, op = null, fresh = true;
      const num = () => parseFloat(cur.replace(",", "."));
      const show = () => {
        const n = num();
        d.textContent = Math.abs(n) >= 1e12 ? n.toExponential(5).replace(".", ",") : cur.includes(",") && cur.endsWith(",") ? cur : n.toLocaleString("de-DE", { maximumFractionDigits: 9 });
        d.style.fontSize = d.textContent.length > 9 ? "38px" : "52px";
        win.bodyEl.querySelectorAll(".op").forEach((b) => b.classList.toggle("on", fresh && op === b.dataset.k));
        win.bodyEl.querySelector("[data-k=AC]").textContent = cur !== "0" ? "C" : "AC";
      };
      const calc = (a, b, o) => ({ "+": a + b, "−": a - b, "×": a * b, "÷": b === 0 ? NaN : a / b })[o];
      function press(k) {
        if (/^\d$/.test(k)) { cur = fresh || cur === "0" ? k : cur.length < 12 ? cur + k : cur; fresh = false; }
        else if (k === ",") { if (fresh) { cur = "0,"; fresh = false; } else if (!cur.includes(",")) cur += ","; }
        else if (k === "AC") { if (cur !== "0") cur = "0"; else { acc = null; op = null; } fresh = true; }
        else if (k === "+/−") cur = String(-num()).replace(".", ",");
        else if (k === "%") cur = String(num() / 100).replace(".", ",");
        else if (k === "=") { if (op != null && acc != null) { const r = calc(acc, num(), op); cur = isNaN(r) ? "Fehler" : String(+r.toPrecision(12)).replace(".", ","); acc = null; op = null; fresh = true; } }
        else { if (op && !fresh && acc != null) { const r = calc(acc, num(), op); cur = String(+r.toPrecision(12)).replace(".", ","); } acc = num(); op = k; fresh = true; }
        if (cur === "Fehler") { d.textContent = "Fehler"; cur = "0"; return; }
        show();
      }
      win.bodyEl.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => press(b.dataset.k)));
      win.el.tabIndex = 0;
      win.el.addEventListener("keydown", (e) => {
        const map = { "/": "÷", "*": "×", "-": "−", "+": "+", Enter: "=", "=": "=", Escape: "AC", Backspace: "AC", ".": ",", ",": ",", "%": "%" };
        const k = /^\d$/.test(e.key) ? e.key : map[e.key];
        if (k) { e.preventDefault(); press(k); }
      });
      win.el.focus();
      return win;
    },
  });

  // ================================================================== Calendar
  A().register("calendar", {
    name: "Kalender", icon: "calendar",
    open() {
      const st = S().get(), now = new Date();
      let y = +S().formatInTimezone(now, { year: "numeric" }), m = +S().formatInTimezone(now, { month: "numeric" }) - 1;
      const win = splitWindow({ appId: "calendar", appName: "Kalender", title: "Kalender", width: 960, height: 640 },
        `<div class="sb-section">iCloud</div><label class="sb-item"><input type="checkbox" class="check" checked disabled style="accent-color:#ff3b30"> Privat</label><label class="sb-item"><input type="checkbox" class="check" checked disabled style="accent-color:#0a84ff"> Arbeit</label><div style="padding:14px 6px" data-mini></div>`,
        `<div class="tb-group"><button class="tb-btn" data-a="add">${g("plus", 16)}</button></div><span class="spacer"></span><div class="segmented"><button>Tag</button><button>Woche</button><button class="on">Monat</button><button>Jahr</button></div><span class="spacer"></span><div class="tb-group"><button class="tb-btn" data-a="prev">${g("chevron-left", 16)}</button><button class="tb-btn" data-a="today" style="padding:0 10px">Heute</button><button class="tb-btn" data-a="next">${g("chevron-right", 16)}</button></div>`);
      const c = win.bodyEl.querySelector("[data-c]");
      const key = (yy, mm, dd) => `${yy}-${String(mm + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;

      async function addEvent(date) {
        const title = await UI().prompt("Neues Ereignis", `Am ${new Intl.DateTimeFormat("de-DE", { dateStyle: "full" }).format(new Date(date + "T12:00"))}`, "", "Hinzufügen");
        if (!title) return;
        st.events.push({ id: uid(), date, title, color: st.events.length % 2 ? "#0a84ff" : "#ff3b30" });
        S().save();
        render();
      }

      function render() {
        const first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), prevDays = new Date(y, m, 0).getDate();
        const today = key(+S().formatInTimezone(new Date(), { year: "numeric" }), +S().formatInTimezone(new Date(), { month: "numeric" }) - 1, +S().formatInTimezone(new Date(), { day: "numeric" }));
        const cells = [];
        for (let i = 0; i < 42; i++) {
          const d = i - first + 1, other = d < 1 || d > days;
          const dt = new Date(y, m, d), k = key(dt.getFullYear(), dt.getMonth(), dt.getDate());
          const evs = st.events.filter((e) => e.date === k);
          cells.push(`<div class="cal-cell ${other ? "other" : ""} ${k === today ? "today" : ""} ${i % 7 > 4 ? "weekend" : ""}" data-day="${k}"><span class="num">${d < 1 ? prevDays + d : d > days ? d - days : d}</span>${evs.map((e) => `<span class="cal-ev" style="--c:${e.color}" data-ev="${e.id}">${esc(e.title)}</span>`).join("")}</div>`);
        }
        c.innerHTML = `<div class="cal-head"><h1>${new Intl.DateTimeFormat("de-DE", { month: "long" }).format(new Date(y, m, 1))} <span>${y}</span></h1></div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr)">${["Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa.", "So."].map((d) => `<div class="cal-wd">${d}</div>`).join("")}</div><div class="cal-grid">${cells.join("")}</div>`;
        c.querySelectorAll("[data-day]").forEach((el) => (el.ondblclick = () => addEvent(el.dataset.day)));
        c.querySelectorAll("[data-ev]").forEach((el) => (el.oncontextmenu = (e) => {
          e.preventDefault();
          e.stopPropagation();
          UI().showMenu([{ label: "Löschen", action: () => { st.events = st.events.filter((x) => x.id !== el.dataset.ev); S().save(); render(); } }], e.clientX, e.clientY);
        }));
        win.bodyEl.querySelector("[data-mini]").innerHTML = `<div style="font-size:11px;color:var(--text-2)">Doppelklicke auf einen Tag, um ein Ereignis hinzuzufügen.</div>`;
      }
      const $ = (s) => win.bodyEl.querySelector(s);
      $("[data-a=prev]").onclick = () => { m--; if (m < 0) { m = 11; y--; } render(); };
      $("[data-a=next]").onclick = () => { m++; if (m > 11) { m = 0; y++; } render(); };
      $("[data-a=today]").onclick = () => { y = +S().formatInTimezone(new Date(), { year: "numeric" }); m = +S().formatInTimezone(new Date(), { month: "numeric" }) - 1; render(); };
      $("[data-a=add]").onclick = () => addEvent(key(y, m, Math.min(+S().formatInTimezone(new Date(), { day: "numeric" }), new Date(y, m + 1, 0).getDate())));
      render();
      return win;
    },
  });

  // ================================================================== Reminders
  A().register("reminders", {
    name: "Erinnerungen", icon: "reminders",
    open() {
      const st = S().get();
      let filter = "all";
      const win = splitWindow({ appId: "reminders", appName: "Erinnerungen", title: "Erinnerungen", width: 780, height: 540 }, "",
        `<span class="spacer"></span><div class="tb-group"><button class="tb-btn" data-a="add">${g("plus", 17)}</button></div>`);
      const c = win.bodyEl.querySelector("[data-c]"), sb = win.bodyEl.querySelector(".sidebar");
      const LISTS = [["all", "Alle", "#5e5ce6"], ["open", "Offen", "#0a84ff"], ["done", "Erledigt", "#8e8e93"]];

      function render(focusId) {
        const count = (f) => st.reminders.filter((r) => f === "all" || (f === "done" ? r.done : !r.done)).length;
        sb.innerHTML = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:4px 2px 10px">${LISTS.map(([id, n, col]) => `<button class="cc-tile" data-f="${id}" style="flex-direction:column;align-items:flex-start;gap:4px;background:${filter === id ? col : "var(--group-bg)"};color:${filter === id ? "#fff" : "var(--text)"}"><span style="display:flex;justify-content:space-between;width:100%"><span class="badge-icon" style="--bg:${filter === id ? "rgba(255,255,255,.3)" : col};width:24px;height:24px">${g("checklist", 15)}</span><b style="font-size:18px">${count(id)}</b></span><span style="font-size:12px;font-weight:600">${n}</span></button>`).join("")}</div>`;
        sb.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { filter = b.dataset.f; render(); }));
        const list = st.reminders.filter((r) => filter === "all" || (filter === "done" ? r.done : !r.done));
        const [, title, col] = LISTS.find((l) => l[0] === filter);
        c.innerHTML = `<div class="rem-list" style="--c:${col}"><h1>${title}</h1>${list.map((r) => `<div class="rem-item ${r.done ? "done" : ""}" data-id="${r.id}"><button class="rem-dot" data-toggle></button><input value="${esc(r.title)}" data-title></div>`).join("")}
          <div class="rem-item" style="opacity:.6"><span class="rem-dot" style="border-style:dashed"></span><input placeholder="Neue Erinnerung" data-new></div></div>`;
        c.querySelectorAll("[data-id]").forEach((el) => {
          const r = st.reminders.find((x) => x.id === el.dataset.id);
          el.querySelector("[data-toggle]").onclick = () => { r.done = !r.done; S().save(); render(); };
          const inp = el.querySelector("[data-title]");
          inp.onchange = () => { if (inp.value.trim()) r.title = inp.value.trim(); else st.reminders = st.reminders.filter((x) => x !== r); S().save(); render(); };
          el.oncontextmenu = (e) => { e.preventDefault(); UI().showMenu([{ label: "Löschen", action: () => { st.reminders = st.reminders.filter((x) => x !== r); S().save(); render(); } }], e.clientX, e.clientY); };
          if (focusId === r.id) inp.focus();
        });
        const nw = c.querySelector("[data-new]");
        nw.onkeydown = (e) => { if (e.key === "Enter" && nw.value.trim()) { st.reminders.push({ id: uid(), title: nw.value.trim(), done: false }); S().save(); render(); c.querySelector("[data-new]").focus(); } };
        if (focusId === "new") nw.focus();
      }
      win.bodyEl.querySelector("[data-a=add]").onclick = () => { filter = filter === "done" ? "all" : filter; render("new"); };
      render(st.reminders.length ? null : "new");
      return win;
    },
  });

  // ================================================================== Contacts
  A().register("contacts", {
    name: "Kontakte", icon: "contacts",
    open() {
      const st = S().get();
      if (!st.contacts.length) {
        const [first, ...rest] = st.user.fullName.split(" ");
        st.contacts.push({ id: uid(), first, last: rest.join(" "), phone: "", email: "", address: "", me: true });
        S().save();
      }
      let sel = st.contacts[0].id, q = "";
      const win = splitWindow({ appId: "contacts", appName: "Kontakte", title: "Kontakte", width: 760, height: 520 }, "",
        `<span class="spacer"></span><div class="tb-group"><button class="tb-btn" data-a="del">${g("trash", 16)}</button><button class="tb-btn" data-a="add">${g("plus", 17)}</button></div>`);
      const c = win.bodyEl.querySelector("[data-c]"), sb = win.bodyEl.querySelector(".sidebar");
      const name = (p) => [p.first, p.last].filter(Boolean).join(" ") || "Kein Name";
      const FIELDS = [["first", "Vorname"], ["last", "Nachname"], ["phone", "Mobil"], ["email", "E-Mail"], ["address", "Adresse"]];

      function render() {
        const list = st.contacts.filter((p) => !q || name(p).toLowerCase().includes(q)).sort((a, b) => (a.last || a.first).localeCompare(b.last || b.first, "de"));
        sb.innerHTML = `<div class="settings-search">${g("search", 13)}<input placeholder="Suchen" data-q value="${esc(q)}"></div>${list.map((p) => `<button class="sb-item ${p.id === sel ? "selected" : ""}" data-id="${p.id}"><span>${esc(name(p))}</span>${p.me ? '<span class="sb-count">ich</span>' : ""}</button>`).join("")}`;
        sb.querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => { sel = b.dataset.id; render(); }));
        const qi = sb.querySelector("[data-q]");
        qi.oninput = () => { q = qi.value.toLowerCase(); render(); const n = sb.querySelector("[data-q]"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
        const p = st.contacts.find((x) => x.id === sel);
        if (!p) { c.innerHTML = `<div class="empty-state">Kein Kontakt ausgewählt</div>`; return; }
        const initials = ((p.first || "")[0] || "") + ((p.last || "")[0] || "");
        c.innerHTML = `<div class="contact-card"><div class="c-initials">${esc(initials.toUpperCase() || "?")}</div><h1>${esc(name(p))}</h1>${FIELDS.map(([k, l]) => `<div class="c-field"><label>${l}</label><input data-k="${k}" value="${esc(p[k])}" placeholder="${l}"></div>`).join("")}</div>`;
        c.querySelectorAll("[data-k]").forEach((inp) => (inp.onchange = () => { p[inp.dataset.k] = inp.value.trim(); S().save(); render(); }));
      }
      win.bodyEl.querySelector("[data-a=add]").onclick = () => { const p = { id: uid(), first: "Neuer", last: "Kontakt", phone: "", email: "", address: "" }; st.contacts.push(p); sel = p.id; S().save(); render(); c.querySelector("[data-k=first]").select(); };
      win.bodyEl.querySelector("[data-a=del]").onclick = async () => {
        const p = st.contacts.find((x) => x.id === sel);
        if (!p || p.me) return;
        if (await UI().confirm(`Möchtest du „${name(p)}“ wirklich löschen?`, "", "Löschen", true)) { st.contacts = st.contacts.filter((x) => x !== p); sel = st.contacts[0].id; S().save(); render(); }
      };
      render();
      return win;
    },
  });

  // ================================================================== Photos
  function allImages() {
    const home = V().homeDir(), out = [];
    ["/Pictures", "/Desktop", "/Downloads", "/Documents"].forEach((d) => (function walk(p) {
      (V().listDir(p) || []).forEach((e) => { if (e.node.type === "dir" && !e.node.isAppBundle) walk(e.path); else if (A().IMAGE.includes(A().ext(e.name))) out.push(e); });
    })(home + d));
    return out.sort((a, b) => b.node.createdAt - a.node.createdAt);
  }
  const imgSrc = (n) => (String(n.content).startsWith("data:") ? n.content : "data:image/svg+xml;charset=utf-8," + encodeURIComponent(n.content));

  A().register("photos", {
    name: "Fotos", icon: "photos",
    open() {
      const win = splitWindow({ appId: "photos", appName: "Fotos", title: "Fotos", width: 920, height: 600 },
        `<div class="sb-section">Fotos</div><button class="sb-item selected">${g("photo", 16)}<span>Mediathek</span></button>`,
        `<div class="tb-title">Mediathek</div><span class="spacer"></span><div class="tb-group"><button class="tb-btn" data-a="import" style="padding:0 12px">Importieren</button></div>`);
      const c = win.bodyEl.querySelector("[data-c]");
      function render() {
        const imgs = allImages();
        c.innerHTML = imgs.length ? `<div class="photo-grid">${imgs.map((e, i) => `<button data-i="${i}" style="background-image:url('${esc(imgSrc(e.node))}')" title="${esc(e.name)}"></button>`).join("")}</div>`
          : `<div class="empty-state">${g("photo", 44)}<h3>Keine Fotos</h3><div>Importiere Bilder oder ziehe sie in dieses Fenster.</div><button class="btn primary" data-imp>Importieren …</button></div>`;
        const imp = c.querySelector("[data-imp]");
        if (imp) imp.onclick = () => window.TahoeSystemUI.triggerFileImport(V().homeDir() + "/Pictures");
        c.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => view(imgs, +b.dataset.i)));
      }
      function view(imgs, i) {
        const ov = document.createElement("div");
        ov.className = "photo-viewer";
        ov.tabIndex = 0;
        const show = () => { ov.innerHTML = `<img src="${esc(imgSrc(imgs[i].node))}" alt="">`; WM().setTitle(win.id, imgs[i].name); };
        show();
        c.appendChild(ov);
        ov.focus();
        ov.onclick = () => { ov.remove(); WM().setTitle(win.id, "Fotos"); };
        ov.onkeydown = (e) => {
          if (e.key === "ArrowRight" && i < imgs.length - 1) { i++; show(); }
          if (e.key === "ArrowLeft" && i > 0) { i--; show(); }
          if (e.key === "Escape") ov.onclick();
        };
      }
      win.bodyEl.querySelector("[data-a=import]").onclick = () => window.TahoeSystemUI.triggerFileImport(V().homeDir() + "/Pictures");
      c.ondragover = (e) => e.preventDefault();
      c.ondrop = (e) => { e.preventDefault(); window.TahoeSystemUI.importHostFiles(e.dataTransfer.files, V().homeDir() + "/Pictures"); };
      listen(win, "tahoe:vfs-changed", render);
      render();
      return win;
    },
  });

  // ================================================================== Music (+ internet radio)
  const RADIO = [
    { title: "Deutschlandfunk", artist: "Radio · Nachrichten & Kultur", url: "https://st01.sslstream.dlf.de/dlf/01/128/mp3/stream.mp3" },
    { title: "SomaFM Groove Salad", artist: "Radio · Ambient & Downtempo", url: "https://ice2.somafm.com/groovesalad-128-mp3" },
    { title: "SomaFM Drone Zone", artist: "Radio · Ambient", url: "https://ice2.somafm.com/dronezone-128-mp3" },
    { title: "Radio Paradise", artist: "Radio · Eclectic Mix", url: "https://stream.radioparadise.com/mp3-128" },
  ];
  const audio = new Audio();
  let queue = [], qi = -1;
  const setVol = () => (audio.volume = (S().get().system.volume || 0) / 100);
  window.addEventListener("tahoe:volume", setVol);

  function playAt(i) {
    if (!queue[i]) return;
    qi = i;
    setVol();
    audio.src = queue[i].url;
    audio.play().catch(() => {});
    window.dispatchEvent(new CustomEvent("tahoe:music"));
  }
  audio.addEventListener("ended", () => playAt(qi + 1));
  ["play", "pause"].forEach((ev) => audio.addEventListener(ev, () => window.dispatchEvent(new CustomEvent("tahoe:music"))));

  A().nowPlaying = () => (queue[qi] && audio.src ? { title: queue[qi].title, artist: queue[qi].artist, playing: !audio.paused } : null);
  A().musicControl = (cmd) => {
    if (cmd === "toggle") audio.paused ? audio.play().catch(() => {}) : audio.pause();
    if (cmd === "next") playAt(Math.min(queue.length - 1, qi + 1));
    if (cmd === "prev") playAt(Math.max(0, qi - 1));
  };

  A().register("music", {
    name: "Musik", icon: "music",
    open(opts) {
      let tab = "library";
      const win = splitWindow({ appId: "music", appName: "Musik", title: "Musik", width: 900, height: 600 },
        `<div class="sb-section">Mediathek</div><button class="sb-item selected" data-t="library">${g("note", 16)}<span>Titel</span></button><div class="sb-section">Apple Music</div><button class="sb-item" data-t="radio">${g("airdrop", 16)}<span>Radio</span></button>`,
        `<div class="tb-group"><button class="tb-btn" data-a="prev">${g("backward", 15)}</button><button class="tb-btn" data-a="toggle">${g("play", 16)}</button><button class="tb-btn" data-a="next">${g("forward", 15)}</button></div>
         <div class="tb-group" style="flex:1;max-width:420px;margin:0 auto;padding:0 12px;justify-content:center" data-now><span style="font-size:12px;color:var(--text-2)">Musik</span></div>
         <div class="tb-group"><button class="tb-btn" data-a="import" style="padding:0 10px">Importieren</button></div>`);
      const c = win.bodyEl.querySelector("[data-c]");
      const tracks = () => (V().listDir(V().homeDir() + "/Music") || []).filter((e) => A().AUDIO.includes(A().ext(e.name))).map((e) => ({ title: e.name.replace(/\.[^.]+$/, ""), artist: "Unbekannter Künstler", url: e.node.content, path: e.path }));

      function render() {
        win.bodyEl.querySelectorAll("[data-t]").forEach((b) => b.classList.toggle("selected", b.dataset.t === tab));
        const list = tab === "radio" ? RADIO : tracks();
        const cur = queue[qi];
        c.innerHTML = `<div class="music-hero"><div class="music-art">${g(tab === "radio" ? "airdrop" : "note", 60)}</div><div><div style="font-size:12px;color:var(--text-2);font-weight:600;text-transform:uppercase">${tab === "radio" ? "Live-Radio" : "Mediathek"}</div><h1 style="margin:4px 0;font-size:28px">${tab === "radio" ? "Radio" : "Titel"}</h1><div style="color:var(--text-2)">${list.length} ${tab === "radio" ? "Sender" : "Titel"}</div></div></div>` +
          (list.length ? list.map((t, i) => `<button class="track ${cur && cur.url === t.url ? "playing" : ""}" data-i="${i}"><span>${cur && cur.url === t.url && !audio.paused ? g("speaker", 14) : i + 1}</span><span><b style="font-weight:500">${esc(t.title)}</b><br><small style="color:var(--text-2)">${esc(t.artist)}</small></span><span style="color:var(--text-2);font-size:12px">${tab === "radio" ? "LIVE" : ""}</span></button>`).join("")
            : `<div class="empty-state">${g("note", 40)}<h3>Keine Musik</h3><div>Importiere MP3-, M4A- oder WAV-Dateien in deine Mediathek.</div></div>`);
        c.querySelectorAll("[data-i]").forEach((b) => (b.ondblclick = b.onclick = () => { queue = list; playAt(+b.dataset.i); }));
        const now = win.bodyEl.querySelector("[data-now]"), np = A().nowPlaying();
        now.innerHTML = np ? `<span style="font-size:12px;text-align:center;line-height:1.2;overflow:hidden;white-space:nowrap;text-overflow:ellipsis"><b>${esc(np.title)}</b><br><span style="color:var(--text-2)">${esc(np.artist)}</span></span>` : `<span style="color:var(--text-2)">${g("note", 16)}</span>`;
        win.bodyEl.querySelector("[data-a=toggle]").innerHTML = g(np && np.playing ? "pause" : "play", 16);
      }
      win.bodyEl.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { tab = b.dataset.t; render(); }));
      ["prev", "toggle", "next"].forEach((a) => (win.bodyEl.querySelector(`[data-a=${a}]`).onclick = () => { if (!audio.src && a === "toggle") { queue = tab === "radio" ? RADIO : tracks(); playAt(0); } else A().musicControl(a); }));
      win.bodyEl.querySelector("[data-a=import]").onclick = () => window.TahoeSystemUI.triggerFileImport(V().homeDir() + "/Music");
      listen(win, "tahoe:music", render);
      listen(win, "tahoe:vfs-changed", render);
      const prev = win.onClose;
      win.onClose = () => { audio.pause(); audio.removeAttribute("src"); queue = []; qi = -1; return prev(); };
      if (opts.file) { const t = tracks(); queue = t; playAt(Math.max(0, t.findIndex((x) => x.path === opts.file))); }
      render();
      return win;
    },
  });

  // ================================================================== Maps (OpenStreetMap)
  A().register("maps", {
    name: "Karten", icon: "maps",
    open() {
      const r = S().get().region;
      let center = { lat: r.lat, lon: r.lon, label: r.city };
      const win = splitWindow({ appId: "maps", appName: "Karten", title: "Karten", width: 1000, height: 660 },
        `<div class="settings-search">${g("search", 13)}<input placeholder="In Karten suchen" data-q></div><div data-res></div><div class="sb-section">Favoriten</div><button class="sb-item" data-home>${g("house", 16)}<span>${esc(r.city)}</span></button>`,
        `<div class="tb-title" data-title></div><span class="spacer"></span><div class="tb-group"><button class="tb-btn" data-z="-1">${g("minus", 16)}</button><button class="tb-btn" data-z="1">${g("plus", 16)}</button></div>`);
      const c = win.bodyEl.querySelector("[data-c]");
      let zoom = 0.08;
      function show() {
        win.bodyEl.querySelector("[data-title]").textContent = center.label;
        const dLat = zoom * 0.6;
        c.innerHTML = `<iframe class="maps-frame" src="https://www.openstreetmap.org/export/embed.html?bbox=${center.lon - zoom},${center.lat - dLat},${center.lon + zoom},${center.lat + dLat}&layer=mapnik&marker=${center.lat},${center.lon}"></iframe><div style="position:absolute;right:10px;bottom:6px;font-size:10px;color:#555;background:rgba(255,255,255,.7);padding:1px 4px;border-radius:3px">© OpenStreetMap-Mitwirkende</div>`;
        c.style.position = "relative";
      }
      const q = win.bodyEl.querySelector("[data-q]"), res = win.bodyEl.querySelector("[data-res]");
      q.onkeydown = async (e) => {
        if (e.key !== "Enter" || !q.value.trim()) return;
        res.innerHTML = `<div style="padding:8px"><div class="spinner" style="width:18px;height:18px"></div></div>`;
        try {
          const list = await (await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=de&q=${encodeURIComponent(q.value)}`)).json();
          res.innerHTML = list.map((p, i) => `<button class="sb-item" style="height:auto;padding:6px 10px;flex-direction:column;align-items:flex-start" data-i="${i}"><b>${esc(p.name || p.display_name.split(",")[0])}</b><small style="color:var(--text-2)">${esc(p.display_name.split(",").slice(1, 3).join(","))}</small></button>`).join("") || `<div style="padding:8px;color:var(--text-2)">Keine Ergebnisse</div>`;
          res.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { const p = list[+b.dataset.i]; center = { lat: +p.lat, lon: +p.lon, label: p.name || p.display_name.split(",")[0] }; zoom = 0.02; show(); }));
        } catch { res.innerHTML = `<div style="padding:8px;color:var(--text-2)">Suche nicht möglich (offline?)</div>`; }
      };
      win.bodyEl.querySelector("[data-home]").onclick = () => { center = { lat: r.lat, lon: r.lon, label: r.city }; zoom = 0.08; show(); };
      win.bodyEl.querySelectorAll("[data-z]").forEach((b) => (b.onclick = () => { zoom = Math.min(60, Math.max(0.002, zoom * (b.dataset.z === "1" ? 0.5 : 2))); show(); }));
      show();
      return win;
    },
  });

  // ================================================================== Weather (Open-Meteo)
  A().register("weather", {
    name: "Wetter", icon: "weather",
    open() {
      const r = S().get().region;
      let place = { name: r.city, lat: r.lat, lon: r.lon };
      const win = WM().createWindow({ appId: "weather", appName: "Wetter", title: "", width: 560, height: 640, compact: true });
      win.bodyEl.innerHTML = `<div class="weather-app" data-w data-drag><div class="spinner" style="margin:120px auto;color:#fff"></div></div>`;
      const w = win.bodyEl.firstChild;
      const icon = (code, day) => (code <= 1 ? (day ? "sun" : "moon") : code >= 95 ? "bolt" : "cloud");
      async function load() {
        try {
          const d = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,weather_code,is_day,apparent_temperature,wind_speed_10m,relative_humidity_2m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7`)).json();
          const [desc] = UI().WMO[d.current.weather_code] || ["–"];
          w.classList.toggle("night", !d.current.is_day);
          w.innerHTML = `<div style="display:flex;gap:6px;justify-content:center;margin:-24px 0 18px" class="no-drag"><input class="input" data-q placeholder="Stadt suchen" style="max-width:240px;background:rgba(255,255,255,.2);color:#fff;box-shadow:none"></div>
            <div class="w-city">${esc(place.name)}</div><div class="w-temp">${Math.round(d.current.temperature_2m)}°</div><div class="w-desc">${desc}</div>
            <div style="font-size:15px;opacity:.85;margin-top:4px">H: ${Math.round(d.daily.temperature_2m_max[0])}°  T: ${Math.round(d.daily.temperature_2m_min[0])}°</div>
            <div class="weather-days"><div style="font-size:12px;opacity:.7;padding:4px 0 6px;text-transform:uppercase">7-Tage-Vorhersage · Gefühlt ${Math.round(d.current.apparent_temperature)}° · Wind ${Math.round(d.current.wind_speed_10m)} km/h · ${d.current.relative_humidity_2m} % Luftfeuchte</div>
            ${d.daily.time.map((t, i) => `<div class="wday"><span>${i === 0 ? "Heute" : new Intl.DateTimeFormat("de-DE", { weekday: "short" }).format(new Date(t + "T12:00"))}</span><span>${g(icon(d.daily.weather_code[i], true), 20)}</span><span style="opacity:.75">${Math.round(d.daily.temperature_2m_min[i])}° – ${Math.round(d.daily.temperature_2m_max[i])}°</span><span style="text-align:right;font-size:12px;opacity:.8">${(UI().WMO[d.daily.weather_code[i]] || [""])[0]}</span></div>`).join("")}</div>`;
          const q = w.querySelector("[data-q]");
          q.onkeydown = async (e) => {
            if (e.key !== "Enter" || !q.value.trim()) return;
            const geo = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=de&format=json&name=${encodeURIComponent(q.value)}`)).json().catch(() => ({}));
            const p = geo.results && geo.results[0];
            if (p) { place = { name: p.name, lat: p.latitude, lon: p.longitude }; load(); } else q.value = "Nicht gefunden";
          };
        } catch {
          w.innerHTML = `<div style="margin-top:120px">${g("cloud", 50)}<h2>Keine Wetterdaten</h2><div style="opacity:.8">Prüfe deine Internetverbindung.</div></div>`;
        }
      }
      load();
      return win;
    },
  });

  // ================================================================== Mail (real webmail in the app runtime)
  const MAIL = [["iCloud", "https://www.icloud.com/mail", "#3d8bff"], ["Google", "https://mail.google.com", "#ea4335"], ["Outlook", "https://outlook.live.com/mail/", "#0078d4"],
    ["Yahoo!", "https://mail.yahoo.com", "#6001d2"], ["GMX", "https://www.gmx.net", "#1c449b"], ["WEB.DE", "https://web.de", "#ffd800"]];
  A().register("mail", {
    name: "Mail", icon: "mail",
    open(opts) {
      const st = S().get();
      if (st.mailProvider && !opts.chooser) {
        const win = WM().createWindow({ appId: "mail", appName: "Mail", title: "Mail", width: 1100, height: 720, compact: true });
        win.bodyEl.innerHTML = `<div style="position:relative;flex:1"></div>`;
        const ctl = window.TahoeRuntime.mount(win.bodyEl.firstChild, { url: st.mailProvider, profile: "mail" });
        win.onClose = () => ctl.close && ctl.close();
        return win;
      }
      const win = WM().createWindow({ appId: "mail", appName: "Mail", title: "", width: 520, height: 470, compact: true, noResize: true });
      win.bodyEl.innerHTML = `<div style="padding:4px 40px 30px;text-align:center"><div style="display:flex;justify-content:center">${I().app("mail", 72)}</div><h2 style="margin:8px 0 4px">Wähle deinen Mail-Account-Anbieter …</h2><p style="color:var(--text-2);font-size:12px;margin:0 0 18px">Dein Postfach wird echt in einem isolierten Container geladen – Anmeldungen bleiben gespeichert.</p>
        <div class="setup-list" style="max-width:none">${MAIL.map(([n, u, c]) => `<button data-u="${u}" style="justify-content:center;font-size:17px;font-weight:600;color:${c === "#ffd800" ? "#333" : c};padding:12px">${n}</button>`).join("")}</div></div>`;
      win.bodyEl.querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => { st.mailProvider = b.dataset.u; S().save(); WM().closeWindow(win.id); A().launch("mail", { forceNew: true }); }));
      return win;
    },
    menus: () => [{ title: "Mail", bold: true, items: [{ label: "Über Mail", action: () => A().about("mail") }, { sep: true }, { label: "Accounts …", action: () => A().launch("mail", { chooser: true, forceNew: true }) }, { sep: true }, { label: "Mail beenden", shortcut: "⌘Q", action: () => WM().closeByApp("mail") }] }],
  });

  // ================================================================== Activity Monitor
  A().register("activity", {
    name: "Aktivitätsanzeige", icon: "activity",
    open() {
      const win = splitWindow({ appId: "activity", appName: "Aktivitätsanzeige", title: "Aktivitätsanzeige", width: 820, height: 560 }, null,
        `<div class="tb-title">Aktivitätsanzeige<span class="tb-sub">Alle Prozesse</span></div><span class="spacer"></span><div class="tb-group"><button class="tb-btn" data-a="kill" title="Prozess beenden">${g("xmark", 15)}</button></div><div class="segmented"><button class="on">CPU</button><button>Speicher</button></div>`);
      const c = win.bodyEl.querySelector("[data-c]");
      c.innerHTML = `<div style="flex:1;overflow:auto"><table class="am-table"><thead><tr><th>Prozessname</th><th class="r">% CPU</th><th class="r">CPU-Zeit</th><th class="r">Threads</th><th class="r">PID</th><th>Benutzer</th></tr></thead><tbody data-rows></tbody></table></div>
        <div class="am-graph"><div>System: <b data-sys>0</b> %<br>Benutzer: <b data-usr>0</b> %<br>Inaktiv: <b data-idle>100</b> %</div><canvas width="400" height="64"></canvas><div>Threads: <b data-threads></b><br>Prozesse: <b data-procs></b><br>JS-Speicher: <b data-heap></b></div></div>`;
      let sel = null, lag = 0, last = performance.now(), hist = Array(80).fill(0);
      const start = Date.now(), pids = {};
      const pid = (k) => (pids[k] = pids[k] || 300 + Object.keys(pids).length * 17 + Math.floor(Math.random() * 9));
      const lagTimer = setInterval(() => { const n = performance.now(); lag = Math.max(0, n - last - 100); last = n; }, 100);
      function tick() {
        const load = Math.min(95, 4 + lag * 2 + Math.random() * 3); // event-loop delay is the real load signal here
        hist.push(load); hist.shift();
        const user = S().get().user.username;
        const apps = [...new Set(WM().getWindows().map((w) => w.appId))].map((id) => ({ id, name: (A().meta(id) || { name: id }).name, user, w: 1 + WM().appWindows(id).length }));
        const sys = [["kernel_task", 3], ["WindowServer", 2.5], ["launchd", 0.2], ["Dock", 0.4], ["Finder", 0.3], ["SystemUIServer", 0.2], ["Spotlight", 0.3], ["ControlCenter", 0.2]].map(([n, w]) => ({ id: n, name: n, user: n === "Dock" || n === "Finder" ? user : "root", w, sys: true }));
        const all = [...apps, ...sys], total = all.reduce((s, p) => s + p.w, 0);
        const secs = (Date.now() - start) / 1000;
        win.bodyEl.querySelector("[data-rows]").innerHTML = all.map((p) => {
          const cpu = ((load * p.w) / total).toFixed(1).replace(".", ",");
          return `<tr data-id="${esc(p.id)}" class="${sel === p.id ? "selected" : ""}" style="${sel === p.id ? "background:var(--accent);color:#fff" : ""}"><td style="display:flex;gap:6px;align-items:center">${p.sys ? g("cpu", 14) : A().icon(p.id, 18)}${esc(p.name)}</td><td class="r">${cpu}</td><td class="r">${(secs * p.w * 0.01).toFixed(2).replace(".", ",")}</td><td class="r">${Math.round(p.w * 4 + 3)}</td><td class="r">${pid(p.id)}</td><td>${esc(p.user)}</td></tr>`;
        }).join("");
        win.bodyEl.querySelectorAll("[data-rows] tr").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; tick(); }));
        win.bodyEl.querySelector("[data-sys]").textContent = (load * 0.4).toFixed(1).replace(".", ",");
        win.bodyEl.querySelector("[data-usr]").textContent = (load * 0.6).toFixed(1).replace(".", ",");
        win.bodyEl.querySelector("[data-idle]").textContent = (100 - load).toFixed(1).replace(".", ",");
        win.bodyEl.querySelector("[data-procs]").textContent = all.length;
        win.bodyEl.querySelector("[data-threads]").textContent = all.reduce((s, p) => s + Math.round(p.w * 4 + 3), 0);
        win.bodyEl.querySelector("[data-heap]").textContent = performance.memory ? A().fmtSize(performance.memory.usedJSHeapSize) : "–";
        const cv = win.bodyEl.querySelector("canvas"), ctx = cv.getContext("2d");
        ctx.clearRect(0, 0, cv.width, cv.height);
        hist.forEach((v, i) => { const h = (v / 100) * cv.height, x = (i / hist.length) * cv.width; ctx.fillStyle = "#ff453a"; ctx.fillRect(x, cv.height - h * 0.4, cv.width / hist.length, h * 0.4); ctx.fillStyle = "#30d158"; ctx.fillRect(x, cv.height - h, cv.width / hist.length, h * 0.6); });
      }
      win.bodyEl.querySelector("[data-a=kill]").onclick = async () => {
        if (!sel || ["kernel_task", "WindowServer", "launchd"].includes(sel)) return;
        if (await UI().confirm(`Möchtest du diesen Prozess wirklich beenden?`, "", "Sofort beenden", true)) WM().closeByApp(sel);
      };
      const timer = setInterval(tick, 1500);
      win.onClose = () => { clearInterval(timer); clearInterval(lagTimer); };
      tick();
      return win;
    },
  });

  // Books: Apple Books for Mac is not on the web; show the store page.
  A().register("books", { name: "Bücher", icon: "books", open: () => A().launch("safari", { url: "https://www.apple.com/de/apple-books/", forceNew: true }) });
})();
