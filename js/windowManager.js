(function () {
  "use strict";

  let z = 200, seq = 1, activeId = null;
  const windows = new Map();
  const MENUBAR = 26;

  const TRAFFIC = `<div class="traffic">
    <button type="button" class="t-close" aria-label="Schließen"><svg viewBox="0 0 9 9"><path d="m2.2 2.2 4.6 4.6M6.8 2.2 2.2 6.8"/></svg></button>
    <button type="button" class="t-min" aria-label="Minimieren"><svg viewBox="0 0 9 9"><path d="M1.8 4.5h5.4"/></svg></button>
    <button type="button" class="t-max" aria-label="Zoomen"><svg viewBox="0 0 9 9"><path d="M2 2h4.2L2 6.2zM7 7H2.8L7 2.8z" fill="rgba(0,0,0,.6)" stroke="none"/></svg></button>
  </div>`;

  function workArea() {
    const dock = document.getElementById("dock");
    const dockH = dock ? dock.getBoundingClientRect().height + 14 : 80;
    return { left: 0, top: MENUBAR, width: window.innerWidth, height: window.innerHeight - MENUBAR - dockH };
  }

  function createWindow(opts) {
    const layer = document.getElementById("windows-layer");
    const id = "win-" + seq++;
    const wa = workArea();
    const width = Math.min(opts.width || 760, wa.width - 20);
    const height = Math.min(opts.height || 520, wa.height - 10);
    const n = windows.size % 8;
    const left = opts.left ?? Math.max(8, Math.round((wa.width - width) / 2) + n * 24 - 60);
    const top = opts.top ?? Math.max(wa.top + 6, Math.round(wa.top + (wa.height - height) / 2.6) + n * 24 - 30);

    const el = document.createElement("section");
    el.className = "mac-window opening" + (opts.toolbar ? " has-toolbar" : "") + (opts.compact ? " compact" : "");
    el.id = id;
    Object.assign(el.style, { left: left + "px", top: Math.max(wa.top, top) + "px", width: width + "px", height: height + "px", zIndex: ++z });
    el.innerHTML = `${TRAFFIC}<div class="win-titlebar"><div class="win-title"></div></div><div class="win-body"></div><div class="win-shield"></div>` +
      (opts.noResize ? "" : ["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((d) => `<div class="resize-handle resize-${d}" data-dir="${d}"></div>`).join(""));
    layer.appendChild(el);
    setTimeout(() => el.classList.remove("opening"), 260);

    const win = {
      id, el, appId: opts.appId || "app", appName: opts.appName || opts.title || "App", title: opts.title || opts.appName || "",
      bodyEl: el.querySelector(".win-body"), titleEl: el.querySelector(".win-title"),
      minimized: false, maximized: false, restore: null, onClose: opts.onClose || null, onResize: opts.onResize || null,
      minW: opts.minWidth || 320, minH: opts.minHeight || 200, menus: opts.menus || null,
    };
    win.titleEl.textContent = win.title;
    windows.set(id, win);

    el.addEventListener("pointerdown", () => focusWindow(id), true);
    el.querySelector(".t-close").addEventListener("click", (e) => { e.stopPropagation(); closeWindow(id); });
    el.querySelector(".t-min").addEventListener("click", (e) => { e.stopPropagation(); minimizeWindow(id); });
    el.querySelector(".t-max").addEventListener("click", (e) => { e.stopPropagation(); toggleMaximizeWindow(id); });
    setupDrag(win);
    if (!opts.noResize) setupResize(win);
    focusWindow(id);
    notify();
    return win;
  }

  // Drag by the title bar, the unified toolbar or any [data-drag] area — but not by its controls.
  function setupDrag(win) {
    const isHandle = (t) => t.closest(".win-titlebar, .toolbar, [data-drag]") && !t.closest("button, input, select, textarea, a, [contenteditable], .tb-group, .no-drag, .traffic");
    win.el.addEventListener("dblclick", (e) => { if (isHandle(e.target)) toggleMaximizeWindow(win.id); });
    win.el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !isHandle(e.target)) return;
      e.preventDefault();
      const sx = e.clientX, sy = e.clientY;
      let ox = win.el.offsetLeft, oy = win.el.offsetTop, moved = false;
      const move = (ev) => {
        if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 3) return;
        if (!moved && win.maximized) { // drag out of zoom restores the old size under the cursor
          const r = win.restore;
          win.maximized = false;
          win.el.classList.remove("maximized");
          ox = Math.min(Math.max(0, sx - r.width / 2), window.innerWidth - r.width);
          Object.assign(win.el.style, { width: r.width + "px", height: r.height + "px" });
          win.onResize && win.onResize();
        }
        moved = true;
        document.body.classList.add("dragging-window");
        win.el.style.left = Math.min(window.innerWidth - 60, Math.max(-win.el.offsetWidth + 80, ox + ev.clientX - sx)) + "px";
        win.el.style.top = Math.min(window.innerHeight - 60, Math.max(MENUBAR, oy + ev.clientY - sy)) + "px";
      };
      const up = () => {
        document.body.classList.remove("dragging-window");
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    });
  }

  function setupResize(win) {
    win.el.querySelectorAll(".resize-handle").forEach((h) => {
      h.addEventListener("pointerdown", (e) => {
        if (win.maximized) return;
        e.preventDefault();
        e.stopPropagation();
        const dir = h.dataset.dir, sx = e.clientX, sy = e.clientY;
        const r = { l: win.el.offsetLeft, t: win.el.offsetTop, w: win.el.offsetWidth, h: win.el.offsetHeight };
        document.body.classList.add("dragging-window");
        const move = (ev) => {
          const dx = ev.clientX - sx, dy = ev.clientY - sy;
          let { l, t, w, h: hh } = r;
          if (dir.includes("e")) w = Math.max(win.minW, r.w + dx);
          if (dir.includes("s")) hh = Math.max(win.minH, r.h + dy);
          if (dir.includes("w")) { w = Math.max(win.minW, r.w - dx); l = r.l + r.w - w; }
          if (dir.includes("n")) { hh = Math.max(win.minH, r.h - dy); t = Math.max(MENUBAR, r.t + r.h - hh); hh = r.t + r.h - t; }
          Object.assign(win.el.style, { left: l + "px", top: t + "px", width: w + "px", height: hh + "px" });
          win.onResize && win.onResize();
        };
        const up = () => {
          document.body.classList.remove("dragging-window");
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          win.onResize && win.onResize(true);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      });
    });
  }

  function focusWindow(id) {
    const w = windows.get(id);
    if (!w) return;
    if (w.minimized) {
      w.minimized = false;
      w.el.classList.remove("minimized", "minimizing");
      w.el.style.transform = "";
      w.el.classList.add("opening");
      setTimeout(() => w.el.classList.remove("opening"), 260);
    }
    if (activeId !== id || w.el.style.zIndex != z) w.el.style.zIndex = ++z;
    activeId = id;
    windows.forEach((o) => o.el.classList.toggle("inactive", o.id !== id));
    notify();
  }

  function dockIconRect(appId) {
    const el = document.querySelector(`.dock-item[data-app="${appId}"]`) || document.getElementById("dock");
    return el ? el.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight, width: 0, height: 0 };
  }

  function minimizeWindow(id) {
    const w = windows.get(id);
    if (!w || w.minimized) return;
    const r = w.el.getBoundingClientRect(), d = dockIconRect(w.appId);
    const s = Math.max(0.05, d.width / r.width);
    w.el.style.transformOrigin = "top left";
    w.el.classList.add("minimizing");
    w.el.style.transform = `translate(${d.left - r.left}px, ${d.top - r.top}px) scale(${s})`;
    w.minimized = true;
    setTimeout(() => { if (w.minimized) w.el.classList.add("minimized"); }, 380);
    if (activeId === id) {
      const next = topWindow(id);
      activeId = null;
      if (next) focusWindow(next.id);
    }
    notify();
  }

  function toggleMaximizeWindow(id) {
    const w = windows.get(id);
    if (!w) return;
    w.el.classList.add("animate-geom");
    if (!w.maximized) {
      w.restore = { left: w.el.offsetLeft, top: w.el.offsetTop, width: w.el.offsetWidth, height: w.el.offsetHeight };
      const wa = workArea();
      Object.assign(w.el.style, { left: "4px", top: wa.top + 4 + "px", width: wa.width - 8 + "px", height: wa.height - 6 + "px" });
    } else if (w.restore) {
      const r = w.restore;
      Object.assign(w.el.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    }
    w.maximized = !w.maximized;
    w.el.classList.toggle("maximized", w.maximized);
    setTimeout(() => { w.el.classList.remove("animate-geom"); w.onResize && w.onResize(true); }, 300);
  }

  function closeWindow(id) {
    const w = windows.get(id);
    if (!w) return;
    if (w.onClose) {
      try { if (w.onClose() === false) return; } catch (e) { console.warn(e); }
    }
    windows.delete(id);
    w.el.classList.add("closing");
    setTimeout(() => w.el.remove(), 170);
    if (activeId === id) {
      activeId = null;
      const next = topWindow();
      if (next) focusWindow(next.id);
    }
    notify();
  }

  function topWindow(exclude) {
    let best = null;
    windows.forEach((w) => {
      if (w.id !== exclude && !w.minimized && (!best || +w.el.style.zIndex > +best.el.style.zIndex)) best = w;
    });
    return best;
  }

  function setTitle(id, title) {
    const w = windows.get(id);
    if (!w) return;
    w.title = title;
    w.titleEl.textContent = title;
    notify();
  }

  function notify() {
    window.dispatchEvent(new CustomEvent("tahoe:windows-changed"));
  }

  window.TahoeWM = {
    createWindow, focusWindow, minimizeWindow, toggleMaximizeWindow, closeWindow, setTitle, workArea,
    closeByApp: (appId) => [...windows.values()].filter((w) => w.appId === appId).forEach((w) => closeWindow(w.id)),
    getWindows: () => [...windows.values()],
    getActiveWindow: () => (activeId ? windows.get(activeId) : null),
    isAppRunning: (appId) => [...windows.values()].some((w) => w.appId === appId),
    appWindows: (appId) => [...windows.values()].filter((w) => w.appId === appId),
  };
})();
