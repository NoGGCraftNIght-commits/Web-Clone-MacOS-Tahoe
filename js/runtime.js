(function () {
  "use strict";

  // Client for server.py's app runtime: shows a real Chromium page (MJPEG stream) and forwards input.
  const post = (url, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) })
    .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "HTTP " + r.status); return d; });

  const caps = () => window.TahoeHostCapabilities || {};
  const available = () => location.protocol.startsWith("http") && !!caps().runtimeAvailable;

  const MODS = (e) => (e.altKey ? 1 : 0) | (e.ctrlKey || e.metaKey ? 2 : 0) | (e.shiftKey ? 8 : 0);
  const BUTTON = ["left", "middle", "right"];
  const EDIT_COMMANDS = { a: "selectAll", x: "cut", c: "copy", z: "undo" };

  /**
   * Mount a streamed page into `container`.
   * opts: { url, profile, onInfo(info), onError(msg) } → controller { navigate, back, forward, reload, close, focus, id }
   */
  function mount(container, opts) {
    container.innerHTML = `<div class="rt-view" tabindex="0"><img alt="" draggable="false"><div class="rt-loading"><div class="spinner"></div><div data-msg>Wird geladen …</div></div></div>`;
    const view = container.firstElementChild, img = view.querySelector("img"), loading = view.querySelector(".rt-loading");
    const ctl = { id: null, closed: false };
    let queue = [], flushing = false, infoTimer = null, resizeTimer = null;

    const size = () => ({ w: Math.max(200, Math.round(view.clientWidth)), h: Math.max(150, Math.round(view.clientHeight)), scale: Math.min(2, window.devicePixelRatio || 1) });

    function fail(msg) {
      loading.classList.remove("hidden");
      loading.innerHTML = `<div style="font-size:15px;font-weight:600;color:var(--text)">App konnte nicht gestartet werden</div><div>${msg}</div>`;
      opts.onError && opts.onError(msg);
    }

    function send(ev) {
      if (!ctl.id) return;
      const last = queue[queue.length - 1];
      if (ev.type === "mouseMoved" && last && last.type === "mouseMoved") queue[queue.length - 1] = ev; // coalesce moves
      else queue.push(ev);
      if (!flushing) {
        flushing = true;
        requestAnimationFrame(() => {
          const events = queue;
          queue = [];
          post(`/api/rt/${ctl.id}/input`, { events }).catch(() => {}).finally(() => { flushing = false; if (queue.length) send(queue.pop()); });
        });
      }
    }

    const pos = (e) => { const r = img.getBoundingClientRect(); return { x: Math.round(e.clientX - r.left), y: Math.round(e.clientY - r.top) }; };
    let buttons = 0;
    img.addEventListener("pointerdown", (e) => {
      view.focus({ preventScroll: true });
      img.setPointerCapture(e.pointerId);
      buttons = e.buttons;
      send({ t: "m", type: "mousePressed", ...pos(e), button: BUTTON[e.button] || "left", buttons, clicks: e.detail || 1, mods: MODS(e) });
      e.preventDefault();
    });
    img.addEventListener("pointerup", (e) => {
      buttons = e.buttons;
      send({ t: "m", type: "mouseReleased", ...pos(e), button: BUTTON[e.button] || "left", buttons, clicks: e.detail || 1, mods: MODS(e) });
    });
    img.addEventListener("pointermove", (e) => send({ t: "m", type: "mouseMoved", ...pos(e), button: buttons ? "left" : "none", buttons: e.buttons, mods: MODS(e) }));
    img.addEventListener("contextmenu", (e) => e.preventDefault());
    view.addEventListener("wheel", (e) => {
      e.preventDefault();
      const k = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1;
      send({ t: "w", ...pos(e), dx: e.deltaX * k, dy: e.deltaY * k, mods: MODS(e) });
    }, { passive: false });

    view.addEventListener("keydown", (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "v") return; // let the browser fire "paste" with the host clipboard
      e.preventDefault();
      e.stopPropagation();
      const text = !mod && e.key.length === 1 ? e.key : e.key === "Enter" ? "\r" : "";
      const ev = { t: "k", type: text ? "keyDown" : "rawKeyDown", key: e.key, code: e.code, keyCode: e.keyCode, text, mods: MODS(e) };
      const cmd = mod && EDIT_COMMANDS[e.key.toLowerCase()];
      if (cmd) ev.commands = [e.shiftKey && cmd === "undo" ? "redo" : cmd];
      send(ev);
      if (mod && e.key.toLowerCase() === "c") {
        setTimeout(() => fetch(`/api/rt/${ctl.id}/selection`).then((r) => r.json()).then((d) => d.text && navigator.clipboard && navigator.clipboard.writeText(d.text)).catch(() => {}), 120);
      }
    });
    view.addEventListener("keyup", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") return;
      e.preventDefault();
      e.stopPropagation();
      send({ t: "k", type: "keyUp", key: e.key, code: e.code, keyCode: e.keyCode, mods: MODS(e) });
    });
    view.addEventListener("paste", (e) => {
      const text = e.clipboardData && e.clipboardData.getData("text/plain");
      if (text) send({ t: "txt", text });
      e.preventDefault();
    });

    img.addEventListener("load", () => loading.classList.add("hidden"), { once: true });
    img.addEventListener("error", () => { if (!ctl.closed) fail("Die Verbindung zur App wurde getrennt."); });

    const ro = new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => ctl.id && !ctl.closed && post(`/api/rt/${ctl.id}/resize`, size()).catch(() => {}), 120);
    });

    if (!available()) {
      fail("Für echte Web-Apps braucht der Server Google Chrome oder Chromium auf diesem Computer.");
      return ctl;
    }

    requestAnimationFrame(() => {
      post("/api/rt/open", { url: opts.url, profile: opts.profile || "safari", ...size() })
        .then((d) => {
          if (ctl.closed) return post(`/api/rt/${d.id}/close`);
          ctl.id = d.id;
          img.src = `/api/rt/${d.id}/stream`;
          ro.observe(view);
          const poll = () => fetch(`/api/rt/${ctl.id}/info`).then((r) => (r.ok ? r.json() : null)).then((i) => i && opts.onInfo && opts.onInfo(i)).catch(() => {});
          poll();
          infoTimer = setInterval(poll, 1200);
          view.focus({ preventScroll: true });
        })
        .catch((err) => fail(err.message));
    });

    const act = (a, body) => ctl.id && post(`/api/rt/${ctl.id}/${a}`, body).catch(() => {});
    ctl.navigate = (url) => act("navigate", { url });
    ctl.back = () => act("back");
    ctl.forward = () => act("forward");
    ctl.reload = () => act("reload");
    ctl.focus = () => view.focus({ preventScroll: true });
    ctl.close = () => {
      if (ctl.closed) return;
      ctl.closed = true;
      clearInterval(infoTimer);
      ro.disconnect();
      img.removeAttribute("src");
      if (ctl.id) post(`/api/rt/${ctl.id}/close`).catch(() => {});
    };
    return ctl;
  }

  window.TahoeRuntime = { mount, available, post };
})();
