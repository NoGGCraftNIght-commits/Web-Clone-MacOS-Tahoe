(function () {
  "use strict";

  const STORAGE_KEY = "tahoe_os_state_v2";
  const WALLPAPER_KEY = "tahoe_wallpaper_custom";

  // menubar: text color the wallpaper needs ("dark" text on bright images, "light" text on dark ones)
  const WALLPAPERS = [
    { id: "wp-tahoe-day", name: "Tahoe Tag", menubar: "dark" },
    { id: "wp-tahoe-dusk", name: "Tahoe Abend", menubar: "light" },
    { id: "wp-tahoe-night", name: "Tahoe Nacht", menubar: "light" },
    { id: "wp-sky", name: "Himmel", menubar: "dark" },
    { id: "wp-sunset", name: "Sonnenuntergang", menubar: "light" },
    { id: "wp-graphite", name: "Graphit", menubar: "light" },
  ];

  const ACCENTS = [
    { id: "multicolor", color: "#0088ff", name: "Mehrfarbig" }, { id: "blue", color: "#0088ff", name: "Blau" },
    { id: "purple", color: "#a550a7", name: "Lila" }, { id: "pink", color: "#f74f9e", name: "Rosa" },
    { id: "red", color: "#ff5257", name: "Rot" }, { id: "orange", color: "#f7821b", name: "Orange" },
    { id: "yellow", color: "#ffc600", name: "Gelb" }, { id: "green", color: "#62ba46", name: "Grün" },
    { id: "graphite", color: "#8c8c8c", name: "Graphit" },
  ];

  const DEFAULT_STATE = {
    isInstalled: false,
    user: { fullName: "", username: "", passwordHash: "", passwordHint: "" },
    computerName: "",
    region: { country: "DE", timezone: "Europe/Berlin", city: "Berlin", lat: 52.52, lon: 13.4 },
    appearance: { theme: "light", glass: "liquid", wallpaper: "wp-tahoe-day", accent: "multicolor", dockSize: 54 },
    system: { brightness: 100, volume: 70, wifi: true, bluetooth: true, airdrop: true, focus: false },
    dockApps: ["finder", "launchpad", "safari", "mail", "maps", "photos", "calendar", "contacts", "reminders", "notes", "music", "appstore", "settings"],
    notes: [],
    reminders: [],
    events: [],
    contacts: [],
    notifications: [],
  };

  const clone = (o) => JSON.parse(JSON.stringify(o));
  let state = loadState();

  function loadState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!parsed) return clone(DEFAULT_STATE);
      const base = clone(DEFAULT_STATE);
      for (const k of ["user", "region", "appearance", "system"]) parsed[k] = { ...base[k], ...(parsed[k] || {}) };
      return { ...base, ...parsed };
    } catch {
      return clone(DEFAULT_STATE);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("Zustand konnte nicht gespeichert werden:", e);
    }
  }

  function resetAll() {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith("tahoe_")).forEach((k) => localStorage.removeItem(k));
    } catch { /* storage unavailable */ }
    state = clone(DEFAULT_STATE);
  }

  // PBKDF2 with a random per-user salt; the password itself is never stored.
  async function hashPassword(password, saltHex) {
    const salt = saltHex ? new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16))) : crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(password)), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 150000, hash: "SHA-256" }, key, 256);
    const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
    return "pbkdf2$" + hex(salt) + "$" + hex(bits);
  }

  async function verifyPassword(candidate) {
    const [, salt] = String(state.user.passwordHash).split("$");
    if (!salt) return false;
    return (await hashPassword(candidate, salt)) === state.user.passwordHash;
  }

  function hourIn(tz) {
    try {
      return parseInt(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: tz }).format(new Date()), 10);
    } catch {
      return new Date().getHours();
    }
  }

  function resolveEffectiveTheme() {
    if (state.appearance.theme === "auto") {
      const h = hourIn(state.region.timezone);
      return h >= 19 || h < 7 ? "dark" : "light";
    }
    return state.appearance.theme === "dark" ? "dark" : "light";
  }

  function customWallpaper() {
    try { return localStorage.getItem(WALLPAPER_KEY) || ""; } catch { return ""; }
  }

  function setCustomWallpaper(dataUrl, menubar) {
    try {
      localStorage.setItem(WALLPAPER_KEY, dataUrl);
    } catch {
      return false; // image too large for browser storage
    }
    state.appearance.wallpaper = "custom";
    state.appearance.customMenubar = menubar;
    saveState();
    applyAppearance();
    return true;
  }

  function applyAppearance() {
    const root = document.documentElement;
    const theme = resolveEffectiveTheme();
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-glass", state.appearance.glass === "reduced" ? "reduced" : "liquid");
    const accent = ACCENTS.find((a) => a.id === state.appearance.accent) || ACCENTS[0];
    root.style.setProperty("--accent", accent.id === "multicolor" ? (theme === "dark" ? "#0091ff" : "#0088ff") : accent.color);
    root.style.setProperty("--dock-icon", (state.appearance.dockSize || 54) + "px");

    let wp = state.appearance.wallpaper || "wp-tahoe-day";
    const custom = wp === "custom" ? customWallpaper() : "";
    if (wp === "custom" && !custom) wp = "wp-tahoe-day";
    const meta = WALLPAPERS.find((w) => w.id === wp);
    root.setAttribute("data-menubar", custom ? state.appearance.customMenubar || "light" : meta ? meta.menubar : "dark");
    document.querySelectorAll(".wallpaper").forEach((el) => {
      el.className = "wallpaper " + (custom ? "" : wp);
      el.style.backgroundImage = custom ? `url("${custom}")` : "";
    });
    const overlay = document.getElementById("brightness-overlay");
    if (overlay) overlay.style.opacity = String(((100 - Math.max(30, Math.min(100, state.system.brightness))) / 100) * 0.75);
  }

  function formatInTimezone(date, options) {
    try {
      return new Intl.DateTimeFormat("de-DE", { ...options, timeZone: state.region.timezone }).format(date);
    } catch {
      return new Intl.DateTimeFormat("de-DE", options).format(date);
    }
  }

  function getMenuBarClockText() {
    const now = new Date();
    const wd = formatInTimezone(now, { weekday: "short" });
    return `${wd}${wd.endsWith(".") ? "" : "."} ${formatInTimezone(now, { day: "numeric", month: "short" })}  ${formatInTimezone(now, { hour: "2-digit", minute: "2-digit" })}`;
  }

  function addNotification(title, body, appIcon) {
    const n = { id: "n-" + Date.now() + Math.random().toString(16).slice(2, 6), title, body, appIcon: appIcon || "", at: Date.now() };
    state.notifications.unshift(n);
    state.notifications.length = Math.min(state.notifications.length, 20);
    saveState();
    window.dispatchEvent(new CustomEvent("tahoe:notification", { detail: n }));
  }

  window.TahoeState = {
    WALLPAPERS, ACCENTS,
    get: () => state,
    save: saveState,
    resetAll, hashPassword, verifyPassword, resolveEffectiveTheme, applyAppearance,
    formatInTimezone, getMenuBarClockText, addNotification, customWallpaper, setCustomWallpaper,
  };
})();
