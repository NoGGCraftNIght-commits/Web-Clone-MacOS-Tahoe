(function () {
  "use strict";

  const VFS_KEY = "tahoe_os_vfs_v2";

  // Built-in apps: id = launcher id in apps.js, icon = key in icons.js
  const BUILTIN_APPS = [
    { id: "appstore", name: "App Store", icon: "appstore", bundleId: "com.apple.AppStore" },
    { id: "books", name: "Bücher", icon: "books", bundleId: "com.apple.iBooksX", web: "https://www.apple.com/de/apple-books/" },
    { id: "calendar", name: "Kalender", icon: "calendar", bundleId: "com.apple.iCal" },
    { id: "contacts", name: "Kontakte", icon: "contacts", bundleId: "com.apple.AddressBook" },
    { id: "mail", name: "Mail", icon: "mail", bundleId: "com.apple.mail" },
    { id: "maps", name: "Karten", icon: "maps", bundleId: "com.apple.Maps" },
    { id: "music", name: "Musik", icon: "music", bundleId: "com.apple.Music" },
    { id: "notes", name: "Notizen", icon: "notes", bundleId: "com.apple.Notes" },
    { id: "photos", name: "Fotos", icon: "photos", bundleId: "com.apple.Photos" },
    { id: "preview", name: "Vorschau", icon: "preview", bundleId: "com.apple.Preview" },
    { id: "calculator", name: "Rechner", icon: "calculator", bundleId: "com.apple.calculator" },
    { id: "reminders", name: "Erinnerungen", icon: "reminders", bundleId: "com.apple.reminders" },
    { id: "safari", name: "Safari", icon: "safari", bundleId: "com.apple.Safari" },
    { id: "settings", name: "Systemeinstellungen", icon: "settings", bundleId: "com.apple.systempreferences" },
    { id: "textedit", name: "TextEdit", icon: "textedit", bundleId: "com.apple.TextEdit" },
    { id: "weather", name: "Wetter", icon: "weather", bundleId: "com.apple.weather" },
    { id: "activity", name: "Aktivitätsanzeige", icon: "activity", bundleId: "com.apple.ActivityMonitor", utility: true },
    { id: "terminal", name: "Terminal", icon: "terminal", bundleId: "com.apple.Terminal", utility: true },
  ];

  function makeDir(children) {
    return { type: "dir", createdAt: Date.now(), modifiedAt: Date.now(), children: children || {} };
  }

  function makeFile(content, mime, extra) {
    return { type: "file", mime: mime || "text/plain", content: content ?? "", createdAt: Date.now(), modifiedAt: Date.now(), ...(extra || {}) };
  }

  function escapeXml(str) {
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function buildPlistXml(info) {
    const entries = { CFBundleName: info.name, CFBundleIdentifier: info.bundleId || "local.tahoe." + info.id, CFBundleShortVersionString: info.version || "1.0",
      CFBundleExecutable: info.name, CFBundlePackageType: "APPL", LSMinimumSystemVersion: "26.0" };
    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
${Object.entries(entries).map(([k, v]) => `\t<key>${k}</key>\n\t<string>${escapeXml(v)}</string>`).join("\n")}
</dict>
</plist>`;
  }

  function makeAppBundleNode(info) {
    const bundle = makeDir({
      Contents: makeDir({
        "Info.plist": makeFile(buildPlistXml(info), "application/xml"),
        MacOS: makeDir({ [info.name]: makeFile("", info.html ? "text/html" : "application/x-mach-binary", { htmlPayload: info.html || null }) }),
        Resources: makeDir({ "AppIcon.icns": makeFile("", "image/x-icns") }),
      }),
    });
    bundle.isAppBundle = true;
    bundle.appMeta = {
      id: info.id, name: info.name, icon: info.icon || "generic", iconUrl: info.iconUrl || "", shaped: !!info.shaped,
      bundleId: info.bundleId || "local.tahoe." + info.id, version: info.version || "1.0", sellerName: info.sellerName || "",
      webUrl: info.webUrl || "", trackId: info.trackId || null, trackViewUrl: info.trackViewUrl || "", html: info.html || null,
    };
    return bundle;
  }

  function createInitialRoot(username) {
    const apps = {}, utils = {};
    BUILTIN_APPS.forEach((def) => { (def.utility ? utils : apps)[def.name + ".app"] = makeAppBundleNode(def); });
    apps.Dienstprogramme = makeDir(utils);
    return makeDir({
      Applications: makeDir(apps),
      Users: makeDir({
        [username || "user"]: makeDir({
          Desktop: makeDir({}),
          Documents: makeDir({}),
          Downloads: makeDir({}),
          Pictures: makeDir({}),
          Music: makeDir({}),
          Movies: makeDir({}),
          ".Trash": makeDir({}),
        }),
      }),
      System: makeDir({ Library: makeDir({ CoreServices: makeDir({ "SystemVersion.plist": makeFile(buildPlistXml({ id: "system", name: "macOS", version: "26.1", bundleId: "com.apple.SystemVersion" }), "application/xml") }) }) }),
    });
  }

  let root = loadVfs();

  function loadVfs() {
    try {
      const raw = localStorage.getItem(VFS_KEY);
      if (raw) return JSON.parse(raw);
    } catch { /* fall through */ }
    return createInitialRoot((window.TahoeState && window.TahoeState.get().user.username) || "user");
  }

  function saveVfs() {
    try {
      localStorage.setItem(VFS_KEY, JSON.stringify(root));
    } catch {
      // Change stays in memory for this session; tell the user it will not survive a reload.
      window.TahoeState && window.TahoeState.addNotification("Speicher voll", "Der Browser-Speicher ist voll – die letzte Änderung wird nicht dauerhaft gesichert. Lösche große Dateien.", "finder");
    } finally {
      window.dispatchEvent(new CustomEvent("tahoe:vfs-changed"));
    }
  }

  function reinitForUser(username) {
    root = createInitialRoot(username || "user");
    saveVfs();
  }

  function homeDir() {
    const u = (window.TahoeState && window.TahoeState.get().user.username) || "user";
    const users = root.children.Users ? root.children.Users.children : {};
    return "/Users/" + (users[u] ? u : Object.keys(users)[0] || "user");
  }

  function normalizePath(p, cwd) {
    let raw = String(p || "/").trim();
    if (raw === "~" || raw.startsWith("~/")) raw = homeDir() + raw.slice(1);
    else if (!raw.startsWith("/")) raw = (cwd || homeDir()).replace(/\/+$/, "") + "/" + raw;
    const parts = [];
    for (const seg of raw.split("/")) {
      if (!seg || seg === ".") continue;
      if (seg === "..") parts.pop();
      else parts.push(seg);
    }
    return "/" + parts.join("/");
  }

  const getParts = (path) => { const n = normalizePath(path); return n === "/" ? [] : n.slice(1).split("/"); };

  function getNode(path) {
    let curr = root;
    for (const part of getParts(path)) {
      if (!curr || curr.type !== "dir" || !Object.prototype.hasOwnProperty.call(curr.children, part)) return null;
      curr = curr.children[part];
    }
    return curr;
  }

  function getParentAndName(path) {
    const parts = getParts(path);
    if (!parts.length) return { parent: null, name: "/" };
    const name = parts.pop();
    return { parent: getNode("/" + parts.join("/")), name, parentPath: "/" + parts.join("/") };
  }

  function listDir(path, showHidden) {
    const node = getNode(path);
    if (!node || node.type !== "dir") return null;
    return Object.keys(node.children)
      .filter((n) => showHidden || !n.startsWith("."))
      .sort((a, b) => a.localeCompare(b, "de", { numeric: true }))
      .map((name) => ({ name, path: normalizePath(path + "/" + name), node: node.children[name] }));
  }

  function uniqueName(dir, name) {
    if (!dir.children[name]) return name;
    const dot = name.lastIndexOf(".");
    const base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
    for (let i = 2; ; i++) if (!dir.children[`${base} ${i}${ext}`]) return `${base} ${i}${ext}`;
  }

  function mkdir(path) {
    const { parent, name } = getParentAndName(path);
    if (!parent || parent.type !== "dir" || parent.children[name]) return false;
    parent.children[name] = makeDir({});
    saveVfs();
    return true;
  }

  function newFolder(dirPath) {
    const dir = getNode(dirPath);
    if (!dir || dir.type !== "dir") return null;
    const name = uniqueName(dir, "Neuer Ordner");
    dir.children[name] = makeDir({});
    saveVfs();
    return normalizePath(dirPath + "/" + name);
  }

  function writeFile(path, content, mime, extra) {
    const { parent, name } = getParentAndName(path);
    if (!parent || parent.type !== "dir") return false;
    const old = parent.children[name];
    parent.children[name] = makeFile(content, mime || (old && old.mime), extra);
    if (old && old.createdAt) parent.children[name].createdAt = old.createdAt;
    saveVfs();
    return true;
  }

  function readFile(path) {
    const node = getNode(path);
    return node && node.type === "file" ? node.content : null;
  }

  function deleteNode(path) {
    const { parent, name } = getParentAndName(path);
    if (!parent || !parent.children[name]) return false;
    delete parent.children[name];
    saveVfs();
    return true;
  }

  function moveNode(path, destDir) {
    const from = getParentAndName(path), dest = getNode(destDir);
    if (!from.parent || !from.parent.children[from.name] || !dest || dest.type !== "dir") return null;
    if (normalizePath(destDir + "/").startsWith(normalizePath(path) + "/")) return null; // no move into itself
    const name = uniqueName(dest, from.name);
    dest.children[name] = from.parent.children[from.name];
    delete from.parent.children[from.name];
    saveVfs();
    return normalizePath(destDir + "/" + name);
  }

  function moveToTrash(path) {
    const trash = homeDir() + "/.Trash";
    return normalizePath(path).startsWith(trash + "/") ? deleteNode(path) : !!moveNode(path, trash);
  }

  function emptyTrash() {
    const trash = getNode(homeDir() + "/.Trash");
    if (trash) { trash.children = {}; saveVfs(); }
  }

  function renameNode(path, newName) {
    const clean = String(newName || "").trim();
    const { parent, name } = getParentAndName(path);
    if (!clean || clean.includes("/") || !parent || !parent.children[name] || parent.children[clean]) return false;
    parent.children[clean] = parent.children[name];
    delete parent.children[name];
    saveVfs();
    return true;
  }

  function createAppBundle(targetDir, info) {
    const dir = getNode(targetDir);
    if (!dir || dir.type !== "dir") return null;
    const name = String(info.name).replace(/\.app$/i, "").replace(/\//g, "-");
    dir.children[name + ".app"] = makeAppBundleNode({ ...info, name });
    saveVfs();
    return normalizePath(targetDir + "/" + name + ".app");
  }

  function parsePlist(xmlText) {
    const result = {};
    try {
      const dict = new DOMParser().parseFromString(xmlText, "application/xml").querySelector("dict");
      const kids = dict ? Array.from(dict.children) : [];
      for (let i = 0; i < kids.length - 1; i++) {
        if (kids[i].tagName !== "key") continue;
        const v = kids[i + 1];
        result[kids[i].textContent.trim()] = v.tagName === "true" ? true : v.tagName === "false" ? false : v.textContent.trim();
        i++;
      }
    } catch { /* invalid plist */ }
    return result;
  }

  function inspectBinary(bytes) {
    if (!bytes || bytes.length < 4) return { format: "Leer", isMachO: false, archs: [] };
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const be = view.getUint32(0, false), le = view.getUint32(0, true);
    if (le === 0xfeedfacf || be === 0xfeedfacf) {
      const cpu = view.getUint32(4, le === 0xfeedfacf);
      return { format: "Mach-O 64-Bit-Programm", isMachO: true, archs: [cpu === 0x0100000c ? "arm64 (Apple Silicon)" : cpu === 0x01000007 ? "x86_64 (Intel)" : "64 Bit"] };
    }
    if (le === 0xfeedface || be === 0xfeedface) return { format: "Mach-O 32-Bit-Programm", isMachO: true, archs: ["32 Bit"] };
    if (be === 0xcafebabe) return { format: "Universal-Programm (Mach-O)", isMachO: true, archs: ["arm64", "x86_64"] };
    if (bytes[0] === 0x23 && bytes[1] === 0x21) return { format: "Skript (#!)", isMachO: false, archs: [] };
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) return { format: "ZIP-Archiv", isMachO: false, archs: [] };
    return { format: "Daten", isMachO: false, archs: [] };
  }

  // Minimal ZIP reader (stored + deflate via DecompressionStream)
  async function extractZipEntries(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer), view = new DataView(arrayBuffer);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("Kein gültiges ZIP-Archiv.");
    const count = view.getUint16(eocd + 10, true);
    let cd = view.getUint32(eocd + 16, true);
    const entries = [], dec = new TextDecoder("utf-8");
    for (let i = 0; i < count && view.getUint32(cd, true) === 0x02014b50; i++) {
      const method = view.getUint16(cd + 10, true), size = view.getUint32(cd + 20, true);
      const nl = view.getUint16(cd + 28, true), el = view.getUint16(cd + 30, true), cl = view.getUint16(cd + 32, true);
      const lho = view.getUint32(cd + 42, true);
      const name = dec.decode(bytes.subarray(cd + 46, cd + 46 + nl));
      cd += 46 + nl + el + cl;
      if (name.endsWith("/") || name.startsWith("__MACOSX/")) continue;
      const start = lho + 30 + view.getUint16(lho + 26, true) + view.getUint16(lho + 28, true);
      const data = bytes.subarray(start, start + size);
      if (method === 0) entries.push({ name, bytes: data });
      else if (method === 8 && typeof DecompressionStream !== "undefined") {
        const out = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
        entries.push({ name, bytes: new Uint8Array(out) });
      }
    }
    return entries;
  }

  function search(query) {
    const q = String(query || "").trim().toLowerCase();
    const matches = [];
    (function walk(node, path) {
      if (!q || matches.length > 40 || node.type !== "dir") return;
      for (const [name, child] of Object.entries(node.children)) {
        if (name.startsWith(".")) continue;
        const p = path === "/" ? "/" + name : path + "/" + name;
        if (name.toLowerCase().includes(q)) matches.push({ name, path: p, node: child });
        if (!child.isAppBundle) walk(child, p);
      }
    })(root, "/");
    return matches;
  }

  function getInstalledApps() {
    const out = [];
    const scan = (dirPath) => (listDir(dirPath) || []).forEach((e) => {
      if (e.node.isAppBundle && e.node.appMeta) out.push({ ...e.node.appMeta, path: e.path });
      else if (e.node.type === "dir" && dirPath === "/Applications") scan(e.path);
    });
    scan("/Applications");
    return out.sort((a, b) => a.name.localeCompare(b.name, "de"));
  }

  function usage() {
    try { return (localStorage.getItem(VFS_KEY) || "").length * 2; } catch { return 0; }
  }

  window.TahoeVFS = {
    BUILTIN_APPS, homeDir, normalizePath, getNode, listDir, mkdir, newFolder, writeFile, readFile, deleteNode, moveNode,
    moveToTrash, emptyTrash, renameNode, createAppBundle, parsePlist, inspectBinary, extractZipEntries, search,
    getInstalledApps, reinitForUser, usage, save: saveVfs,
  };
})();
