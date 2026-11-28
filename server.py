#!/usr/bin/env python3
"""macOS Tahoe Web — local server (Python 3 standard library only).

- Serves the web OS (index.html, css/, js/, assets/, vendor/) and nothing else from disk.
- Real Apple app icons and Mac App Store search via Apple's public iTunes Search API (cached in data/cache).
- App runtime: real web apps (WhatsApp Web, Telegram, any website in Safari) run in an isolated
  headless Chromium per app (own profile folder = container) and are streamed into the macOS window
  via the Chrome DevTools Protocol (screencast + input forwarding).
- Optional macOS VM (dockur/macos on Linux + KVM) for native macOS apps.
"""

import atexit
import base64
import hashlib
import json
import os
import shutil
import signal
import socket
import struct
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("TAHOE_DATA_DIR", str(BASE_DIR / "data"))).expanduser()
CACHE_DIR = DATA_DIR / "cache"
CONTAINERS_DIR = DATA_DIR / "containers"
VM_DIR = DATA_DIR / "vm"
RESET_MARKER = DATA_DIR / ".reset_once"
CONFIG_FILE = DATA_DIR / "appstore_config.json"
PORT = int(os.environ.get("TAHOE_PORT", "3456"))
STATIC_PREFIXES = ("/css/", "/js/", "/assets/", "/vendor/")
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/{v} Safari/537.36"

# Real icons: Apple ships its built-in apps in the App Store, so Apple's CDN has the original artwork.
ICON_BUNDLES = {
    "safari": "com.apple.mobilesafari", "mail": "com.apple.mobilemail", "maps": "com.apple.Maps",
    "photos": "com.apple.mobileslideshow", "messages": "com.apple.MobileSMS", "facetime": "com.apple.facetime",
    "phone": "com.apple.mobilephone", "contacts": "com.apple.MobileAddressBook", "reminders": "com.apple.reminders",
    "notes": "com.apple.mobilenotes", "freeform": "com.apple.freeform", "tv": "com.apple.tv", "music": "com.apple.Music",
    "podcasts": "com.apple.podcasts", "books": "com.apple.iBooks", "calculator": "com.apple.calculator",
    "weather": "com.apple.weather", "clock": "com.apple.mobiletimer", "preview": "com.apple.Preview",
    "passwords": "com.apple.Passwords", "stocks": "com.apple.stocks", "home": "com.apple.Home",
    "findmy": "com.apple.findmy", "voicememos": "com.apple.VoiceMemos", "translate": "com.apple.Translate",
    "shortcuts": "com.apple.shortcuts", "journal": "com.apple.journal", "files": "com.apple.DocumentsApp",
    "xcode": "com.apple.dt.Xcode", "imovie": "com.apple.iMovieApp", "garageband": "com.apple.garageband10",
}

# Curated "Entdecken" page: one batched lookup instead of many searches (the API allows ~20 calls/min).
FEATURED_IDS = [310633997, 747648890, 803453959, 985746746, 1232780281, 462054704, 462058435, 462062816,
                985367838, 497799835, 361309726, 361304891, 361285480, 408981434, 682658836, 424389933,
                634148309, 1289583905, 937984704, 441258766, 425424353, 1176895641, 1091189122, 904280696,
                571213070, 1295203466, 324684580, 1475387142]

# Apps whose real product is a web app run for real in the app runtime.
WEB_TARGETS = {
    "whatsapp": "https://web.whatsapp.com", "telegram": "https://web.telegram.org/a/",
    "slack": "https://app.slack.com/client", "discord": "https://discord.com/app",
    "notion": "https://www.notion.so", "spotify": "https://open.spotify.com",
    "microsoft word": "https://www.microsoft365.com/launch/word", "microsoft excel": "https://www.microsoft365.com/launch/excel",
    "microsoft powerpoint": "https://www.microsoft365.com/launch/powerpoint", "microsoft outlook": "https://outlook.live.com/mail/",
    "pages": "https://www.icloud.com/pages", "numbers": "https://www.icloud.com/numbers", "keynote": "https://www.icloud.com/keynote",
    "windows app": "https://windows.cloud.microsoft", "chatgpt": "https://chatgpt.com", "figma": "https://www.figma.com/files",
    "zoom": "https://app.zoom.us/wc", "microsoft teams": "https://teams.microsoft.com", "youtube": "https://www.youtube.com",
    "gmail": "https://mail.google.com", "visual studio code": "https://vscode.dev", "canva": "https://www.canva.com",
}


def ensure_dirs():
    for d in (DATA_DIR, CACHE_DIR / "icons", CACHE_DIR / "artwork", CONTAINERS_DIR):
        d.mkdir(parents=True, exist_ok=True)


def load_config():
    try:
        return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {"provider": "itunes_public", "apiKey": "", "proxyUrl": "", "country": "de"}


def save_config(cfg):
    ensure_dirs()
    CONFIG_FILE.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    os.chmod(CONFIG_FILE, 0o600)


def web_target(name):
    low = (name or "").lower()
    for key, url in WEB_TARGETS.items():
        if low.startswith(key):
            return url
    return None


# ---------------------------------------------------------------------------------------------
# Apple iTunes Search API
# ---------------------------------------------------------------------------------------------
_api_cache = {}


def itunes(endpoint, params):
    """GET itunes.apple.com/<endpoint>; with a configured proxy + API key the same query goes there."""
    cfg = load_config()
    base = "https://itunes.apple.com/"
    headers = {"User-Agent": "TahoeAppStore/2.0"}
    if cfg.get("provider") == "custom_proxy" and cfg.get("proxyUrl", "").startswith("https://"):
        base = cfg["proxyUrl"].rstrip("/") + "/"
        if cfg.get("apiKey"):
            headers["X-API-Key"] = cfg["apiKey"]
    url = base + endpoint + "?" + urllib.parse.urlencode(params)
    hit = _api_cache.get(url)
    if hit and time.time() - hit[0] < 600:
        return hit[1]
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=10) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    _api_cache[url] = (time.time(), data)
    return data


def store_item(item):
    name = item.get("trackName") or "App"
    art = item.get("artworkUrl512") or item.get("artworkUrl100") or ""
    return {
        "trackId": item.get("trackId"),
        "trackName": name,
        "bundleId": item.get("bundleId") or "",
        "sellerName": item.get("sellerName") or item.get("artistName") or "",
        "formattedPrice": item.get("formattedPrice") or "Gratis",
        "price": item.get("price") or 0,
        "averageUserRating": round(float(item.get("averageUserRating") or 0), 1),
        "userRatingCount": item.get("userRatingCount") or 0,
        "version": item.get("version") or "",
        "genre": item.get("primaryGenreName") or "",
        "description": (item.get("description") or "")[:1200],
        "artwork": art.replace("512x512bb.jpg", "512x512bb.png"),
        "shaped": item.get("kind") == "mac-software",  # Mac artwork already has the rounded icon shape
        "screenshots": (item.get("screenshotUrls") or item.get("ipadScreenshotUrls") or [])[:4],
        "trackViewUrl": item.get("trackViewUrl") or "",
        "fileSizeBytes": item.get("fileSizeBytes") or "",
        "webUrl": web_target(name),
    }


def fetch(url, timeout=15):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "TahoeAppStore/2.0"}), timeout=timeout) as resp:
        return resp.read()


_icon_lock = threading.Lock()


def icon_png(key):
    """Original Apple artwork for a built-in app, downloaded once and cached on disk."""
    path = CACHE_DIR / "icons" / (key + ".png")
    if path.exists():
        return path.read_bytes()
    with _icon_lock:
        if path.exists():
            return path.read_bytes()
        index_file = CACHE_DIR / "icons" / "index.json"
        try:
            index = json.loads(index_file.read_text(encoding="utf-8"))
        except Exception:
            data = itunes("lookup", {"bundleId": ",".join(ICON_BUNDLES.values()), "country": "us", "entity": "software,macSoftware"})
            by_bundle = {r.get("bundleId"): r.get("artworkUrl512", "") for r in data.get("results", [])}
            index = {k: by_bundle.get(b, "") for k, b in ICON_BUNDLES.items()}
            index_file.write_text(json.dumps(index), encoding="utf-8")
        url = index.get(key) or ""
        if not url:
            raise FileNotFoundError(key)
        img = fetch(url.replace("512x512bb.jpg", "512x512bb.png"))
        path.write_bytes(img)
        return img


def artwork(url):
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname or not parsed.hostname.endswith(".mzstatic.com"):
        raise ValueError("Nur Apple-Artwork (mzstatic.com) erlaubt")
    path = CACHE_DIR / "artwork" / (hashlib.sha1(url.encode()).hexdigest() + ".img")
    if path.exists():
        return path.read_bytes()
    img = fetch(url)
    path.write_bytes(img)
    return img


# ---------------------------------------------------------------------------------------------
# App runtime: headless Chromium per app, streamed via the Chrome DevTools Protocol
# ---------------------------------------------------------------------------------------------
def find_chrome():
    env = os.environ.get("TAHOE_CHROME")
    if env and Path(env).exists():
        return env
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"):
        found = shutil.which(name)
        if found:
            return found
    for mac in ("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium",
                "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"):
        if Path(mac).exists():
            return mac
    return None


def _xor(data, mask):
    n = len(data)
    return (int.from_bytes(data, "big") ^ int.from_bytes((mask * (n // 4 + 1))[:n], "big")).to_bytes(n, "big")


class CDP:
    """Minimal DevTools client over a raw WebSocket (RFC 6455) — keeps the server dependency-free."""

    def __init__(self, ws_url):
        u = urllib.parse.urlparse(ws_url)
        self.sock = socket.create_connection((u.hostname, u.port), timeout=10)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((f"GET {u.path} HTTP/1.1\r\nHost: {u.hostname}:{u.port}\r\nUpgrade: websocket\r\n"
                           f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        self.buf = bytearray()
        while b"\r\n\r\n" not in self.buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise ConnectionError("DevTools-Handshake fehlgeschlagen")
            self.buf += chunk
        head, _, rest = bytes(self.buf).partition(b"\r\n\r\n")
        if b" 101 " not in head.split(b"\r\n", 1)[0] + b" ":
            raise ConnectionError("DevTools-Handshake abgelehnt")
        self.buf = bytearray(rest)
        self.sock.settimeout(None)
        self.send_lock = threading.Lock()
        self.ids = iter(range(1, 1 << 62))
        self.pending = {}
        self.handlers = {}
        self.closed = False
        threading.Thread(target=self._reader, daemon=True).start()

    def _exact(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(1 << 20)
            if not chunk:
                raise ConnectionError("DevTools-Verbindung geschlossen")
            self.buf += chunk
        out = bytes(self.buf[:n])
        del self.buf[:n]
        return out

    def _frame(self, op, payload):
        n = len(payload)
        head = bytearray([0x80 | op])
        if n < 126:
            head.append(0x80 | n)
        elif n < 65536:
            head += bytes([0x80 | 126]) + struct.pack(">H", n)
        else:
            head += bytes([0x80 | 127]) + struct.pack(">Q", n)
        mask = os.urandom(4)
        with self.send_lock:
            self.sock.sendall(bytes(head) + mask + _xor(payload, mask))

    def _reader(self):
        msg = b""
        try:
            while True:
                b1, b2 = self._exact(2)
                n = b2 & 0x7F
                if n == 126:
                    n = struct.unpack(">H", self._exact(2))[0]
                elif n == 127:
                    n = struct.unpack(">Q", self._exact(8))[0]
                mask = self._exact(4) if b2 & 0x80 else None
                data = self._exact(n)
                if mask:
                    data = _xor(data, mask)
                op = b1 & 0x0F
                if op == 8:
                    break
                if op == 9:
                    self._frame(10, data)
                    continue
                if op in (0, 1, 2):
                    msg += data
                if not b1 & 0x80:
                    continue
                obj, msg = json.loads(msg), b""
                if "id" in obj:
                    slot = self.pending.get(obj["id"])
                    if slot:
                        slot[1] = obj
                        slot[0].set()
                elif obj.get("method"):
                    handler = self.handlers.get(obj.get("sessionId"))
                    if handler:
                        try:
                            handler(obj["method"], obj.get("params") or {})
                        except Exception as exc:  # a bad event must not kill the connection
                            print("[runtime] event error:", exc)
        except Exception:
            pass
        finally:
            self.closed = True
            for slot in list(self.pending.values()):
                slot[0].set()

    def send(self, method, params=None, session=None):
        """Fire-and-forget (used from the reader thread and for input events)."""
        msg = {"id": next(self.ids), "method": method, "params": params or {}}
        if session:
            msg["sessionId"] = session
        self._frame(1, json.dumps(msg).encode())

    def call(self, method, params=None, session=None, timeout=20):
        if self.closed:
            raise ConnectionError("Chromium läuft nicht mehr")
        slot = [threading.Event(), None]
        mid = next(self.ids)
        self.pending[mid] = slot
        msg = {"id": mid, "method": method, "params": params or {}}
        if session:
            msg["sessionId"] = session
        try:
            self._frame(1, json.dumps(msg).encode())
            if not slot[0].wait(timeout) or slot[1] is None:
                raise TimeoutError(method)
        finally:
            self.pending.pop(mid, None)
        if "error" in slot[1]:
            raise RuntimeError(slot[1]["error"].get("message", method))
        return slot[1].get("result") or {}


class Browser:
    """One headless Chromium per app profile: data/containers/<profile> keeps logins (e.g. WhatsApp)."""

    def __init__(self, profile):
        chrome = find_chrome()
        if not chrome:
            raise RuntimeError("Kein Chrome/Chromium gefunden (TAHOE_CHROME setzen).")
        self.profile = CONTAINERS_DIR / profile
        self.profile.mkdir(parents=True, exist_ok=True)
        port_file = self.profile / "DevToolsActivePort"
        port_file.unlink(missing_ok=True)
        version = subprocess.run([chrome, "--version"], capture_output=True, text=True, timeout=15).stdout.split()
        ver = next((p for p in reversed(version) if p[:1].isdigit()), "140.0.0.0")
        self.views = {}
        self.proc = subprocess.Popen(
            [chrome, "--headless=new", "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1",
             f"--user-data-dir={self.profile}", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
             "--disable-features=Translate,MediaRouter", "--password-store=basic", "--lang=de-DE",
             f"--user-agent={UA.format(v=ver)}", "about:blank"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        for _ in range(150):
            if port_file.exists() and len(port_file.read_text().splitlines()) >= 2:
                break
            if self.proc.poll() is not None:
                raise RuntimeError("Chromium konnte nicht gestartet werden.")
            time.sleep(0.1)
        else:
            self.kill()
            raise RuntimeError("Chromium antwortet nicht.")
        port, path = port_file.read_text().splitlines()[:2]
        self.cdp = CDP(f"ws://127.0.0.1:{port}{path}")
        self.cdp.handlers[None] = self._browser_event
        self.cdp.call("Target.setDiscoverTargets", {"discover": True})

    def _browser_event(self, method, params):
        # Links with target=_blank open a new tab in Chromium: show them in the opener's window instead.
        if method == "Target.targetCreated":
            info = params.get("targetInfo") or {}
            for view in list(self.views.values()):
                if info.get("openerId") and view.target == info["openerId"]:
                    threading.Thread(target=view.adopt_popup, args=(info["targetId"],), daemon=True).start()

    def alive(self):
        return self.proc.poll() is None and not self.cdp.closed

    def kill(self):
        try:
            os.killpg(self.proc.pid, signal.SIGTERM)
        except Exception:
            try:
                self.proc.terminate()
            except Exception:
                pass


class View:
    """One page (= one window or Safari tab) inside a Browser, streamed as MJPEG."""

    def __init__(self, browser, url, width, height, scale):
        self.browser, self.cdp = browser, browser.cdp
        self.id = uuid.uuid4().hex
        self.target = self.cdp.call("Target.createTarget", {"url": "about:blank"})["targetId"]
        self.session = self.cdp.call("Target.attachToTarget", {"targetId": self.target, "flatten": True})["sessionId"]
        self.frame, self.seq, self.closed = None, 0, False
        self.cond = threading.Condition()
        self.cdp.handlers[self.session] = self._event
        self.cdp.call("Page.enable", session=self.session)
        self.resize(width, height, scale)
        self.cdp.call("Page.startScreencast", {"format": "jpeg", "quality": 82, "everyNthFrame": 1}, session=self.session)
        if url:
            self.navigate(url)
        browser.views[self.id] = self

    def _event(self, method, params):
        if method == "Page.screencastFrame":
            self.cdp.send("Page.screencastFrameAck", {"sessionId": params["sessionId"]}, self.session)
            with self.cond:
                self.frame = base64.b64decode(params["data"])
                self.seq += 1
                self.cond.notify_all()
        elif method == "Page.javascriptDialogOpening":
            self.cdp.send("Page.handleJavaScriptDialog", {"accept": True}, self.session)

    def adopt_popup(self, target_id):
        try:
            url = ""
            for _ in range(20):
                infos = self.cdp.call("Target.getTargets").get("targetInfos", [])
                url = next((t["url"] for t in infos if t["targetId"] == target_id), "")
                if url and url != "about:blank":
                    break
                time.sleep(0.15)
            self.cdp.call("Target.closeTarget", {"targetId": target_id})
            if url.startswith(("http://", "https://")):
                self.navigate(url)
        except Exception:
            pass

    def resize(self, width, height, scale):
        width, height = max(200, min(int(width), 3840)), max(150, min(int(height), 2400))
        scale = max(1.0, min(float(scale or 1), 2.0))
        self.cdp.call("Emulation.setDeviceMetricsOverride",
                      {"width": width, "height": height, "deviceScaleFactor": scale, "mobile": False}, session=self.session)

    def navigate(self, url):
        self.cdp.call("Page.navigate", {"url": url}, session=self.session)

    def info(self):
        hist = self.cdp.call("Page.getNavigationHistory", session=self.session)
        entry = hist["entries"][hist["currentIndex"]]
        return {"url": entry.get("url", ""), "title": entry.get("title", ""),
                "canBack": hist["currentIndex"] > 0, "canForward": hist["currentIndex"] < len(hist["entries"]) - 1}

    def history(self, step):
        hist = self.cdp.call("Page.getNavigationHistory", session=self.session)
        idx = hist["currentIndex"] + step
        if 0 <= idx < len(hist["entries"]):
            self.cdp.call("Page.navigateToHistoryEntry", {"entryId": hist["entries"][idx]["id"]}, session=self.session)

    def input(self, ev):
        kind, s = ev.get("t"), self.session
        mods = int(ev.get("mods") or 0)
        if kind == "m":
            self.cdp.send("Input.dispatchMouseEvent", {
                "type": ev["type"], "x": ev["x"], "y": ev["y"], "button": ev.get("button", "none"),
                "buttons": ev.get("buttons", 0), "clickCount": ev.get("clicks", 0), "modifiers": mods}, s)
        elif kind == "w":
            self.cdp.send("Input.dispatchMouseEvent", {
                "type": "mouseWheel", "x": ev["x"], "y": ev["y"], "deltaX": ev.get("dx", 0), "deltaY": ev.get("dy", 0),
                "modifiers": mods}, s)
        elif kind == "k":
            params = {"type": ev["type"], "key": ev.get("key", ""), "code": ev.get("code", ""),
                      "windowsVirtualKeyCode": ev.get("keyCode", 0), "modifiers": mods}
            if ev.get("text"):
                params["text"] = params["unmodifiedText"] = ev["text"]
            if ev.get("commands"):
                params["commands"] = ev["commands"]
            self.cdp.send("Input.dispatchKeyEvent", params, s)
        elif kind == "txt":
            self.cdp.send("Input.insertText", {"text": str(ev.get("text", ""))[:100000]}, s)

    def selection(self):
        expr = ("(()=>{const a=document.activeElement;if(a&&a.value!=null&&a.selectionStart!=null)"
                "{return a.value.slice(a.selectionStart,a.selectionEnd)}return String(getSelection())})()")
        res = self.cdp.call("Runtime.evaluate", {"expression": expr, "returnByValue": True}, session=self.session)
        return (res.get("result") or {}).get("value") or ""

    def close(self):
        self.closed = True
        with self.cond:
            self.cond.notify_all()
        self.browser.views.pop(self.id, None)
        self.cdp.handlers.pop(self.session, None)
        try:
            self.cdp.call("Target.closeTarget", {"targetId": self.target}, timeout=5)
        except Exception:
            pass


class Runtime:
    def __init__(self):
        self.lock = threading.Lock()
        self.browsers = {}

    def browser(self, profile):
        profile = "".join(c for c in profile.lower() if c.isalnum() or c in "-_")[:48] or "app"
        with self.lock:
            b = self.browsers.get(profile)
            if b and not b.alive():
                b.kill()
                b = None
            if not b:
                b = self.browsers[profile] = Browser(profile)
            return b

    def view(self, vid):
        for b in list(self.browsers.values()):
            v = b.views.get(vid)
            if v:
                return v
        return None

    def close_all_views(self):
        for b in list(self.browsers.values()):
            for v in list(b.views.values()):
                v.close()

    def shutdown(self):
        for b in list(self.browsers.values()):
            b.kill()
        self.browsers.clear()


RUNTIME = Runtime()
atexit.register(RUNTIME.shutdown)


# ---------------------------------------------------------------------------------------------
# macOS VM (dockur/macos) — needs Linux, Docker and /dev/kvm
# ---------------------------------------------------------------------------------------------
VM_COMPOSE = """services:
  macos:
    image: dockurr/macos
    container_name: tahoe-macos-vm
    environment:
      VERSION: "15"
      RAM_SIZE: "4G"
      CPU_CORES: "2"
      DISK_SIZE: "64G"
    devices:
      - /dev/kvm
      - /dev/net/tun
    cap_add:
      - NET_ADMIN
    ports:
      - "127.0.0.1:8006:8006"
    volumes:
      - ./storage:/storage
    stop_grace_period: 2m
"""


def capabilities():
    docker = shutil.which("docker")
    daemon = running = False
    if docker:
        try:
            daemon = subprocess.run([docker, "info"], capture_output=True, timeout=3).returncode == 0
            if daemon:
                out = subprocess.run([docker, "ps", "--filter", "name=tahoe-macos-vm", "--format", "{{.Names}}"],
                                     capture_output=True, text=True, timeout=3).stdout
                running = "tahoe-macos-vm" in out
        except Exception:
            pass
    return {
        "hostOS": {"darwin": "macOS", "win32": "Windows"}.get(sys.platform, "Linux"),
        "runtimeAvailable": bool(find_chrome()),
        "dockerInstalled": bool(docker),
        "dockerDaemonRunning": daemon,
        "kvmAvailable": os.path.exists("/dev/kvm"),
        "macosVmRunning": running,
        "macosVmUrl": "http://127.0.0.1:8006",
    }


def vm_action(action):
    docker = shutil.which("docker")
    caps = capabilities()
    if sys.platform != "linux" or not docker or not caps["dockerDaemonRunning"] or not caps["kvmAvailable"]:
        raise RuntimeError("Die macOS-VM braucht Linux mit Docker (laufender Daemon) und /dev/kvm.")
    VM_DIR.mkdir(parents=True, exist_ok=True)
    compose = VM_DIR / "docker-compose.yml"
    compose.write_text(VM_COMPOSE, encoding="utf-8")
    args = ["up", "-d"] if action == "start" else ["down"]
    proc = subprocess.run([docker, "compose", "-f", str(compose)] + args, capture_output=True, text=True, timeout=600)
    if proc.returncode != 0:
        raise RuntimeError((proc.stderr or proc.stdout or "docker compose fehlgeschlagen").strip()[-400:])


# ---------------------------------------------------------------------------------------------
# HTTP
# ---------------------------------------------------------------------------------------------
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def log_message(self, fmt, *args):
        if os.environ.get("TAHOE_VERBOSE"):
            super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        if self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_bytes(self, data, ctype):
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def trusted(self):
        # Blocks DNS rebinding (Host) and other websites calling the local API (Origin).
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        if host not in ("127.0.0.1", "localhost"):
            return False
        origin = self.headers.get("Origin")
        return not origin or urllib.parse.urlparse(origin).hostname in ("127.0.0.1", "localhost")

    def body(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length > 2_000_000:
            raise ValueError("Anfrage zu groß")
        return json.loads(self.rfile.read(length) or b"{}") if length else {}

    def do_HEAD(self):
        self.send_error(405)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path, qs = parsed.path, urllib.parse.parse_qs(parsed.query)

        def q(k, d=""):
            return (qs.get(k) or [d])[0]

        if not path.startswith("/api/"):
            if path in ("/", "/index.html") or (path.startswith(STATIC_PREFIXES) and ".." not in path):
                return super().do_GET()
            return self.send_error(404)
        if not self.trusted():
            return self.send_error(403)
        try:
            if path == "/api/bootstrap":
                reset = RESET_MARKER.exists()
                RESET_MARKER.unlink(missing_ok=True)
                RUNTIME.close_all_views()  # a page reload orphans the old windows' views
                return self.send_json(200, {"resetLocalStorage": reset, "capabilities": capabilities()})
            if path.startswith("/api/icon/"):
                key = path.rsplit("/", 1)[1].split(".")[0]
                try:
                    return self.send_bytes(icon_png(key), "image/png") if key in ICON_BUNDLES else self.send_error(404)
                except Exception:
                    return self.send_error(404)
            if path == "/api/appstore/artwork":
                return self.send_bytes(artwork(q("url")), "image/png")
            country = q("country", load_config().get("country", "de"))
            if path == "/api/appstore/search":
                data = itunes("search", {"term": q("q").strip()[:100] or "whatsapp", "entity": "macSoftware", "country": country, "limit": 24})
                return self.send_json(200, {"results": [store_item(i) for i in data.get("results", [])]})
            if path == "/api/appstore/featured":
                data = itunes("lookup", {"id": ",".join(map(str, FEATURED_IDS)), "country": country, "entity": "macSoftware"})
                return self.send_json(200, {"results": [store_item(i) for i in data.get("results", [])]})
            if path == "/api/appstore/config":
                cfg = load_config()
                key = cfg.get("apiKey", "")
                return self.send_json(200, {"provider": cfg.get("provider", "itunes_public"), "proxyUrl": cfg.get("proxyUrl", ""),
                                            "country": cfg.get("country", "de"), "hasApiKey": bool(key),
                                            "apiKeyMasked": (key[:4] + "••••" + key[-2:]) if len(key) > 8 else ("••••" if key else "")})
            if path == "/api/system":
                return self.send_json(200, capabilities())
            if path.startswith("/api/rt/"):
                parts = path.split("/")
                view = RUNTIME.view(parts[3]) if len(parts) > 4 else None
                if not view:
                    return self.send_error(404)
                if parts[4] == "stream":
                    return self.stream(view)
                if parts[4] == "info":
                    return self.send_json(200, view.info())
                if parts[4] == "selection":
                    return self.send_json(200, {"text": view.selection()})
            return self.send_json(404, {"error": "Unbekannter API-Endpunkt"})
        except Exception as exc:
            return self.send_json(502, {"error": str(exc)})

    def stream(self, view):
        self.send_response(200)
        self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=tahoeframe")
        self.end_headers()
        last = -1
        try:
            self.wfile.write(b"--tahoeframe\r\n")
            while not view.closed:
                with view.cond:
                    view.cond.wait_for(lambda: view.seq != last or view.closed, timeout=20)
                frame, seq = view.frame, view.seq
                if view.closed or frame is None or seq == last:
                    continue
                last = seq
                # Each part ends with the next boundary so the browser paints it immediately.
                self.wfile.write(b"Content-Type: image/jpeg\r\nContent-Length: %d\r\n\r\n" % len(frame) + frame + b"\r\n--tahoeframe\r\n")
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if not self.trusted() or "application/json" not in (self.headers.get("Content-Type") or ""):
            return self.send_error(403)
        try:
            body = self.body()
            if path == "/api/reset":
                RESET_MARKER.write_text("reset\n", encoding="utf-8")
                RUNTIME.shutdown()
                shutil.rmtree(CONTAINERS_DIR, ignore_errors=True)
                ensure_dirs()
                return self.send_json(200, {"ok": True})
            if path == "/api/appstore/config":
                cfg = load_config()
                for k in ("provider", "proxyUrl", "country"):
                    if k in body:
                        cfg[k] = str(body[k]).strip()[:300]
                if body.get("apiKey"):
                    cfg["apiKey"] = str(body["apiKey"]).strip()[:500]
                if body.get("clearKey"):
                    cfg["apiKey"] = ""
                save_config(cfg)
                return self.send_json(200, {"ok": True})
            if path == "/api/rt/open":
                url = str(body.get("url") or "")
                if not url.startswith(("https://", "http://")):
                    return self.send_json(400, {"error": "Ungültige URL"})
                view = View(RUNTIME.browser(str(body.get("profile") or "safari")), url, body.get("w", 1024), body.get("h", 700), body.get("scale", 1))
                return self.send_json(200, {"id": view.id})
            if path.startswith("/api/rt/"):
                parts = path.split("/")
                view = RUNTIME.view(parts[3]) if len(parts) > 4 else None
                if not view:
                    return self.send_json(404, {"error": "Fenster existiert nicht mehr"})
                action = parts[4]
                if action == "input":
                    for ev in body.get("events", [])[:200]:
                        view.input(ev)
                elif action == "resize":
                    view.resize(body.get("w", 1024), body.get("h", 700), body.get("scale", 1))
                elif action == "navigate":
                    url = str(body.get("url") or "")
                    if not url.startswith(("https://", "http://")):
                        return self.send_json(400, {"error": "Ungültige URL"})
                    view.navigate(url)
                elif action in ("back", "forward"):
                    view.history(-1 if action == "back" else 1)
                elif action == "reload":
                    view.cdp.call("Page.reload", session=view.session)
                elif action == "close":
                    view.close()
                return self.send_json(200, {"ok": True})
            if path == "/api/vm":
                vm_action(body.get("action"))
                return self.send_json(200, {"ok": True, "url": "http://127.0.0.1:8006"})
            return self.send_json(404, {"error": "Unbekannter API-Endpunkt"})
        except Exception as exc:
            return self.send_json(500, {"error": str(exc)})


def main():
    ensure_dirs()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    server.daemon_threads = True
    signal.signal(signal.SIGTERM, lambda *_: (RUNTIME.shutdown(), os._exit(0)))
    print(f"macOS Tahoe läuft auf http://127.0.0.1:{PORT}  (Beenden: Strg+C)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        RUNTIME.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
