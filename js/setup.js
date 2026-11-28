(function () {
  "use strict";

  const S = () => window.TahoeState;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  let lockTimer = null, failedAttempts = 0;

  const HELLO = "M30 150C60 140 95 110 115 75C130 50 130 28 115 26C98 24 90 60 88 95C86 125 84 145 82 162C90 135 105 118 122 117C140 116 142 135 140 150C139 162 150 166 162 160C180 152 200 140 210 126C218 114 212 104 200 106C184 109 176 130 180 146C185 164 210 166 228 156C250 143 268 115 280 82C290 55 292 30 280 28C266 27 258 60 256 95C254 130 256 158 272 162C290 165 306 140 318 108C328 80 332 32 318 30C304 29 296 62 295 98C294 132 298 160 314 162C330 164 342 150 350 135C358 118 375 108 392 112C412 116 418 140 408 155C398 168 372 168 366 150C360 132 375 112 395 110C412 109 425 116 440 112";

  function showScreen(id) {
    document.querySelectorAll(".screen").forEach((el) => el.classList.toggle("active", el.id === id));
  }

  // ---------------- Boot ----------------
  function boot(target) {
    clearInterval(lockTimer);
    $("power-screen").classList.add("hidden");
    showScreen("boot-screen");
    const fill = $("boot-fill");
    fill.style.transition = "none";
    fill.style.width = "0";
    void fill.offsetWidth;
    fill.style.transition = "";
    [[120, 18], [520, 46], [900, 71], [1300, 92], [1550, 100]].forEach(([t, p]) => setTimeout(() => (fill.style.width = p + "%"), t));
    setTimeout(() => {
      if (!S().get().isInstalled || target === "setup") startSetup();
      else showLockScreen();
    }, 1900);
  }

  // ---------------- Setup Assistant ----------------
  const draft = { step: 0, country: "DE", fullName: "", username: "", usernameEdited: false, password: "", password2: "", hint: "", place: null, autoTz: false, look: "light" };
  const STEPS = ["country", "account", "timezone", "look", "finish"];

  function browserPlace() {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const c = window.TahoeCities.find((x) => x[4] === tz);
    return c ? window.TahoeWorldMap.cityObj(c) : null;
  }

  function countryDefaultPlace(iso2) {
    const c = window.TahoeCities.find((x) => x[1] === iso2);
    return c ? window.TahoeWorldMap.cityObj(c) : null;
  }

  function startSetup() {
    showScreen("setup-screen");
    const lang = (navigator.language || "de-DE").split("-")[1];
    draft.country = lang && window.TahoeCities.some((c) => c[1] === lang) ? lang : "DE";
    draft.place = browserPlace() || countryDefaultPlace(draft.country);
    draft.step = 0;
    S().get().appearance.theme = "light";
    S().applyAppearance();
    $("setup-panel").classList.add("hidden");
    showHello();
  }

  function showHello() {
    const box = $("setup-hello");
    box.classList.remove("hidden");
    box.innerHTML = `<svg viewBox="0 0 470 200" aria-label="hello"><defs><linearGradient id="helloGrad" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dbeaff"/></linearGradient></defs><path class="hello-path" d="${HELLO}"/></svg>
      <button class="hello-start glass" type="button" aria-label="Los geht's">${window.TahoeIcons.glyph("chevron-right", 26)}</button>`;
    const path = box.querySelector("path"), len = path.getTotalLength();
    path.style.strokeDasharray = len;
    path.style.strokeDashoffset = len;
    path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 3200, easing: "cubic-bezier(.45,.05,.35,1)", fill: "forwards" });
    const btn = box.querySelector(".hello-start");
    setTimeout(() => btn.classList.add("show"), 2600);
    const go = () => {
      document.removeEventListener("keydown", onKey);
      box.classList.add("hidden");
      $("setup-panel").classList.remove("hidden");
      renderStep();
    };
    const onKey = (e) => { if (e.key === "Enter" || e.key === " ") go(); };
    btn.addEventListener("click", go);
    document.addEventListener("keydown", onKey);
  }

  function stepHeader(icon, title, lead) {
    return `<div class="step-icon">${window.TahoeIcons.glyph(icon, 58)}</div><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}`;
  }

  function renderStep() {
    const content = $("setup-content"), back = $("setup-back-btn"), next = $("setup-next-btn");
    const step = STEPS[draft.step];
    back.style.visibility = draft.step === 0 || step === "finish" ? "hidden" : "visible";
    $("setup-footer").classList.toggle("hidden", step === "finish");
    next.textContent = "Fortfahren";
    next.disabled = false;

    if (step === "country") {
      const codes = [...new Set(window.TahoeCities.map((c) => c[1]))]
        .map((code) => ({ code, name: window.TahoeWorldMap.country(code) }))
        .sort((a, b) => (a.code === draft.country ? -1 : b.code === draft.country ? 1 : a.name.localeCompare(b.name, "de")));
      content.innerHTML = stepHeader("globe", "Land oder Region auswählen") +
        `<div class="setup-list" id="su-countries">${codes.map((c) => `<button type="button" data-c="${c.code}" class="${c.code === draft.country ? "selected" : ""}">${esc(c.name)}</button>`).join("")}</div>`;
      content.querySelectorAll("[data-c]").forEach((b) => b.addEventListener("click", () => {
        draft.country = b.dataset.c;
        draft.place = countryDefaultPlace(draft.country) || draft.place;
        content.querySelectorAll("[data-c]").forEach((x) => x.classList.toggle("selected", x === b));
      }));
      content.querySelectorAll("[data-c]").forEach((b) => b.addEventListener("dblclick", () => next.click()));
    } else if (step === "account") {
      content.innerHTML = stepHeader("person", "Computeraccount erstellen", "Gib deinen vollständigen Namen und einen Accountnamen ein und lege ein Passwort für diesen Mac fest.") + `
        <div class="setup-form">
          <label for="su-full">Vollständiger Name</label><input id="su-full" class="input" value="${esc(draft.fullName)}" autocomplete="off" />
          <label for="su-user">Accountname</label><input id="su-user" class="input" value="${esc(draft.username)}" autocomplete="off" />
          <span></span><span class="full">Dies wird der Name für deinen Benutzerordner.</span>
          <label for="su-pass">Passwort</label><input id="su-pass" class="input" type="password" value="${esc(draft.password)}" placeholder="Erforderlich" />
          <label for="su-pass2"></label><input id="su-pass2" class="input" type="password" value="${esc(draft.password2)}" placeholder="Bestätigen" />
          <label for="su-hint">Merkhilfe</label><input id="su-hint" class="input" value="${esc(draft.hint)}" placeholder="Empfohlen" />
        </div><div class="setup-error" id="su-err"></div>`;
      const full = $("su-full"), user = $("su-user");
      full.addEventListener("input", () => {
        draft.fullName = full.value;
        if (!draft.usernameEdited) user.value = draft.username = slug(full.value);
      });
      user.addEventListener("input", () => { draft.usernameEdited = true; draft.username = user.value; });
      $("su-pass").addEventListener("input", (e) => (draft.password = e.target.value));
      $("su-pass2").addEventListener("input", (e) => (draft.password2 = e.target.value));
      $("su-hint").addEventListener("input", (e) => (draft.hint = e.target.value));
      content.querySelectorAll("input").forEach((i) => i.addEventListener("keydown", (e) => e.key === "Enter" && next.click()));
      setTimeout(() => full.focus(), 50);
    } else if (step === "timezone") {
      content.innerHTML = stepHeader("clock", "Zeitzone auswählen", "Klicke auf die Karte, um deine Zeitzone zu wählen, oder gib die nächstgelegene Stadt ein.") + `
        <div class="tz-wrap"><div class="tz-map" id="su-map"></div>
        <div class="tz-fields">
          <span>Zeitzone:</span><span class="value" id="su-zone"></span>
          <span>Nächstgelegene Stadt:</span>
          <div class="tz-city"><input class="input" id="su-city" autocomplete="off" spellcheck="false" /><div class="tz-suggest hidden" id="su-suggest"></div></div>
        </div>
        <label class="setup-check" style="justify-content:center"><input type="checkbox" class="check" id="su-auto" ${draft.autoTz ? "checked" : ""}/> Zeitzone automatisch anhand des Standorts dieses Computers einstellen</label></div>`;
      const cityInput = $("su-city"), sug = $("su-suggest");
      const update = (place) => {
        draft.place = place;
        cityInput.value = window.TahoeWorldMap.cityLabel([place.city, place.country]);
        const now = new Date();
        $("su-zone").textContent = `${window.TahoeWorldMap.zoneName(place.timezone)} · ${new Intl.DateTimeFormat("de-DE", { timeZone: place.timezone, hour: "2-digit", minute: "2-digit" }).format(now)}`;
      };
      const map = window.TahoeWorldMap.create($("su-map"), draft.place, (p) => { draft.autoTz = false; $("su-auto").checked = false; update(p); });
      update(draft.place);
      let items = [], active = 0;
      const pick = (c) => { const p = window.TahoeWorldMap.cityObj(c); map.select(p); update(p); sug.classList.add("hidden"); };
      cityInput.addEventListener("input", () => {
        items = window.TahoeWorldMap.searchCities(cityInput.value);
        active = 0;
        sug.classList.toggle("hidden", !items.length);
        sug.innerHTML = items.map((c, i) => `<button type="button" data-i="${i}" class="${i === 0 ? "active" : ""}">${esc(window.TahoeWorldMap.cityLabel(c))}</button>`).join("");
        sug.querySelectorAll("button").forEach((b) => b.addEventListener("mousedown", (e) => { e.preventDefault(); pick(items[+b.dataset.i]); }));
      });
      cityInput.addEventListener("keydown", (e) => {
        if (!items.length || sug.classList.contains("hidden")) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          active = (active + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length;
          sug.querySelectorAll("button").forEach((b, i) => b.classList.toggle("active", i === active));
        } else if (e.key === "Enter") { e.preventDefault(); pick(items[active]); }
      });
      cityInput.addEventListener("blur", () => setTimeout(() => sug.classList.add("hidden"), 150));
      $("su-auto").addEventListener("change", (e) => {
        draft.autoTz = e.target.checked;
        const p = draft.autoTz && browserPlace();
        if (p) { map.select(p); update(p); }
      });
    } else if (step === "look") {
      content.innerHTML = stepHeader("appearance", "Erscheinungsbild wählen", "Wähle ein Erscheinungsbild. Du kannst es später in den Systemeinstellungen ändern.") +
        `<div class="look-cards">${[["light", "Hell"], ["dark", "Dunkel"], ["auto", "Automatisch"]].map(([id, name]) =>
          `<button type="button" class="look-card ${draft.look === id ? "selected" : ""}" data-look="${id}"><div class="look-preview look-${id}"><div class="lp-bar"></div><div class="lp-win"></div></div>${name}</button>`).join("")}</div>`;
      content.querySelectorAll("[data-look]").forEach((b) => b.addEventListener("click", () => {
        draft.look = b.dataset.look;
        S().get().appearance.theme = draft.look;
        S().applyAppearance();
        renderStep();
      }));
    } else if (step === "finish") {
      content.innerHTML = `<div style="margin:auto;text-align:center"><div class="spinner setup-spinner"></div><h1>Dein Mac wird eingerichtet …</h1><p class="lead" id="su-status">Account wird erstellt</p></div>`;
      finish();
    }
  }

  function slug(v) {
    return String(v || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]/g, "");
  }

  function validateAccount() {
    const err = $("su-err");
    const user = slug(draft.username);
    const msg = !draft.fullName.trim() ? "Gib deinen vollständigen Namen ein."
      : !user ? "Der Accountname darf nur Buchstaben und Ziffern enthalten."
        : draft.password.length < 4 ? "Das Passwort muss mindestens 4 Zeichen lang sein."
          : draft.password !== draft.password2 ? "Die Passwörter stimmen nicht überein."
            : draft.hint && draft.hint.includes(draft.password) ? "Die Merkhilfe darf das Passwort nicht enthalten." : "";
    err.textContent = msg;
    if (!msg) draft.username = user;
    return !msg;
  }

  async function finish() {
    const st = S().get();
    st.user = { fullName: draft.fullName.trim(), username: draft.username, passwordHash: await S().hashPassword(draft.password), passwordHint: draft.hint.trim() };
    draft.password = draft.password2 = "";
    st.computerName = `MacBook Pro von ${st.user.fullName.split(" ")[0]}`;
    st.region = { country: draft.country, timezone: draft.place.timezone, city: draft.place.city, lat: draft.place.lat, lon: draft.place.lon };
    st.appearance.theme = draft.look;
    st.appearance.wallpaper = draft.look === "dark" ? "wp-tahoe-night" : "wp-tahoe-day";
    st.isInstalled = true;
    window.TahoeVFS.reinitForUser(st.user.username);
    S().save();
    setTimeout(() => ($("su-status").textContent = "Schreibtisch wird vorbereitet"), 900);
    setTimeout(() => { S().applyAppearance(); enterDesktop(true); }, 2000);
  }

  function bindSetupButtons() {
    $("setup-back-btn").addEventListener("click", () => { if (draft.step > 0) { draft.step--; renderStep(); } });
    $("setup-next-btn").addEventListener("click", () => {
      if (STEPS[draft.step] === "account" && !validateAccount()) return;
      if (draft.step < STEPS.length - 1) { draft.step++; renderStep(); }
    });
  }

  // ---------------- Login / Lock ----------------
  function showLockScreen() {
    const st = S().get();
    S().applyAppearance();
    showScreen("lock-screen");
    $("lock-username").textContent = st.user.fullName || st.user.username;
    $("lock-hint").textContent = "";
    const input = $("lock-password-input");
    input.value = "";
    $("lock-field").classList.remove("has-text");
    failedAttempts = 0;
    setTimeout(() => input.focus(), 60);
    const tick = () => {
      const now = new Date();
      $("lock-date").textContent = S().formatInTimezone(now, { weekday: "long", day: "numeric", month: "long" });
      $("lock-time").textContent = S().formatInTimezone(now, { hour: "numeric", minute: "2-digit" });
    };
    tick();
    clearInterval(lockTimer);
    lockTimer = setInterval(tick, 1000);
    const g = window.TahoeIcons.glyph;
    $("lock-status").innerHTML = `<span>DE</span>${navigator.onLine ? g("wifi", 16) : ""}${g("battery", 22)}`;
  }

  function bindLock() {
    const input = $("lock-password-input"), field = $("lock-field");
    field.querySelector(".lock-go").innerHTML = window.TahoeIcons.glyph("arrow-right-circle", 18);
    input.addEventListener("input", () => field.classList.toggle("has-text", !!input.value));
    $("lock-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (await S().verifyPassword(input.value)) {
        input.value = "";
        enterDesktop();
        return;
      }
      failedAttempts++;
      field.classList.remove("shake");
      void field.offsetWidth;
      field.classList.add("shake");
      input.value = "";
      field.classList.remove("has-text");
      const hint = S().get().user.passwordHint;
      if (failedAttempts >= 3 && hint) $("lock-hint").textContent = "Merkhilfe: " + hint;
    });
    const icons = { "lock-sleep-btn": "moon", "lock-restart-btn": "reload", "lock-shutdown-btn": "power" };
    Object.entries(icons).forEach(([id, ic]) => ($(id).querySelector(".lock-action-icon").innerHTML = window.TahoeIcons.glyph(ic, 17)));
    $("lock-sleep-btn").addEventListener("click", sleep);
    $("lock-restart-btn").addEventListener("click", () => boot());
    $("lock-shutdown-btn").addEventListener("click", shutdown);
  }

  function enterDesktop(firstLogin) {
    clearInterval(lockTimer);
    S().applyAppearance();
    showScreen("desktop-screen");
    window.TahoeSystemUI.initDesktop(firstLogin);
  }

  // ---------------- Power ----------------
  function blackout(onWake) {
    const scr = $("power-screen");
    scr.classList.remove("hidden");
    setTimeout(() => {
      const wake = () => {
        window.removeEventListener("pointerdown", wake, true);
        window.removeEventListener("keydown", wake, true);
        scr.classList.add("hidden");
        onWake();
      };
      window.addEventListener("pointerdown", wake, true);
      window.addEventListener("keydown", wake, true);
    }, 400);
  }

  function sleep() { blackout(() => showLockScreen()); }
  function shutdown() {
    window.TahoeSystemUI && window.TahoeSystemUI.closeAllWindows();
    blackout(() => boot());
  }
  function restart() {
    window.TahoeSystemUI && window.TahoeSystemUI.closeAllWindows();
    $("power-screen").classList.remove("hidden");
    setTimeout(() => boot(), 900);
  }
  function lock() { showLockScreen(); }
  function logout() {
    window.TahoeSystemUI && window.TahoeSystemUI.closeAllWindows();
    showLockScreen();
  }

  document.addEventListener("DOMContentLoaded", async () => {
    bindSetupButtons();
    bindLock();
    if (location.protocol.startsWith("http")) {
      try {
        const data = await (await fetch("/api/bootstrap")).json();
        window.TahoeHostCapabilities = data.capabilities || {};
        if (data.resetLocalStorage) {
          S().resetAll();
          location.reload();
          return;
        }
      } catch { /* static hosting without server */ }
    }
    S().applyAppearance();
    boot();
  });

  window.TahoeSession = { boot, lock, logout, sleep, shutdown, restart, enterDesktop, showLockScreen };
})();
