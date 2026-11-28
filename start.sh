#!/usr/bin/env bash
# macOS Tahoe Web starten.
#   ./start.sh            Server starten und im Vollbild-App-Fenster öffnen
#   ./start.sh --reset    Auf Werkseinstellungen zurücksetzen (Ersteinrichtung beginnt neu)
#   TAHOE_PORT=4000 ./start.sh   anderer Port · TAHOE_NO_BROWSER=1 nur Server
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${TAHOE_PORT:-3456}"
DATA_DIR="${TAHOE_DATA_DIR:-$DIR/data}"
URL="http://127.0.0.1:${PORT}"

command -v python3 >/dev/null 2>&1 || { echo "Fehler: python3 wurde nicht gefunden."; exit 1; }

if [[ "${1:-}" == "--reset" ]]; then
  echo "Setze macOS Tahoe auf Werkseinstellungen zurück …"
  # Benutzerdaten, App-Logins (z. B. WhatsApp) und App-Store-Schlüssel löschen; der Icon-Cache bleibt.
  rm -rf "$DATA_DIR/containers" "$DATA_DIR/appstore_config.json"
  mkdir -p "$DATA_DIR"
  touch "$DATA_DIR/.reset_once"
fi

if [[ -z "${TAHOE_NO_BROWSER:-}" ]]; then
  (
    for _ in $(seq 1 50); do
      python3 -c "import urllib.request;urllib.request.urlopen('$URL',timeout=1)" 2>/dev/null && break
      sleep 0.2
    done
    if [[ "$(uname -s)" == "Darwin" ]]; then
      open "$URL"
    else
      for b in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge brave-browser; do
        if command -v "$b" >/dev/null 2>&1; then
          # Eigenes Profil + App-Modus im Vollbild: keine Browser-Leisten, wirkt wie ein echter Mac (F11 beendet Vollbild).
          exec "$b" --app="$URL" --start-fullscreen --user-data-dir="$DATA_DIR/browser-window" --no-first-run \
            --no-default-browser-check >/dev/null 2>&1
        fi
      done
      command -v xdg-open >/dev/null 2>&1 && xdg-open "$URL" >/dev/null 2>&1 || echo "Im Browser öffnen: $URL"
    fi
  ) &
fi

TAHOE_PORT="$PORT" TAHOE_DATA_DIR="$DATA_DIR" exec python3 "$DIR/server.py"
