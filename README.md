# macOS Tahoe – Web-Edition

Eine Nachbildung von **macOS Tahoe 26** im Browser, gestartet über einen lokalen Server.
Liquid-Glass-Oberfläche, echte Apple-App-Icons, echte Ersteinrichtung mit Passwort und
maßstabsgetreuer Zeitzonenkarte, App Store mit echten Daten und **echte Web-Apps wie WhatsApp**,
die in isolierten Containern laufen und direkt im macOS-Fenster erscheinen.

> Kein Apple-Produkt. Ersetzt kein macOS. Apple, macOS, Safari und die App-Icons sind Marken bzw.
> Werke von Apple Inc. Die Icons werden zur Laufzeit von Apples eigenem App-Store-Server geladen
> und nicht mit diesem Projekt verteilt.

## Schnellstart

Voraussetzungen: **Python 3.8+**. Für echte Apps (WhatsApp, Safari-Browser, Mail) zusätzlich
**Google Chrome oder Chromium** auf demselben Rechner.

```bash
./start.sh
```

Der Server läuft auf `http://127.0.0.1:3456`. Wenn Chrome/Chromium installiert ist, öffnet
`start.sh` die Oberfläche automatisch als Vollbild-App-Fenster ohne Browserleisten
(**F11** beendet den Vollbildmodus).

Auf Werkseinstellungen zurücksetzen (Ersteinrichtung beginnt neu):

```bash
./start.sh --reset
```

Optionen per Umgebungsvariable: `TAHOE_PORT=4000` (anderer Port), `TAHOE_NO_BROWSER=1`
(nur Server), `TAHOE_CHROME=/pfad/zu/chrome` (bestimmten Browser für die App-Runtime nutzen).

## Was drin ist

**Ersteinrichtung (wie am echten Mac)**
- Startbildschirm mit Apple-Logo, „hello“-Animation
- Land oder Region (alle Länder, deutsche Namen)
- Computeraccount: vollständiger Name, Accountname, Passwort, Merkhilfe – ohne Profilbild
- Zeitzone auf einer echten Weltkarte (Natural Earth, plattkarten-/maßstabsgetreu):
  Klick setzt die exakte IANA-Zeitzone des Ortes (tz-lookup, über 400 Zonen),
  markiert das Zeitzonenband und wählt die nächstgelegene Stadt (≈ 2.900 Städte, Suchfeld mit Vorschlägen).
  Optional automatisch aus der Zeitzone dieses Computers.
- Erscheinungsbild: Hell, Dunkel, Automatisch
- Danach ist der Mac mit dem Passwort geschützt (PBKDF2, nur der Hash wird gespeichert).
  Nach drei Fehlversuchen erscheint die Merkhilfe.

**Oberfläche**
- Menüleiste mit Apple-Menü (Über diesen Mac, Sofort beenden, Ruhezustand, Neustart,
  Ausschalten, Bildschirm sperren, Abmelden) und funktionierenden App-Menüs
- Dock mit echten Icons, Laufanzeige, Kontextmenü, Downloads-Stapel, Papierkorb, Minimieren ins Dock
- Fenster: verschieben, Größe ändern, Zoomen, Minimieren, Ampel-Tasten, Liquid-Glass-Seitenleisten
- Kontrollzentrum (WLAN, Bluetooth, AirDrop, Fokus, Dunkelmodus, Helligkeit, Ton, Musiksteuerung)
- Mitteilungszentrale mit Live-Wetter (Open-Meteo) und Kalender-Widget, Mitteilungs-Banner
- Spotlight (Apps, Dateien, Einstellungen, Rechner, Websuche), Apps-Übersicht (F4)
- Echte Werte, wo möglich: Batterie, Online-Status, Bildschirmauflösung, CPU-Kerne, Speicherplatz

**Apps** – alle funktionsfähig

| App | Funktion |
| --- | --- |
| Finder | Symbol-/Listenansicht, Drag & Drop, Import vom Host, Umbenennen, Papierkorb, Suche |
| Safari | Echter Chromium-Browser in Tabs (jede Website, auch solche, die iFrames blockieren) |
| Mail | Echtes Webmail (iCloud, Google, Outlook, Yahoo, GMX, WEB.DE) im Container |
| App Store | Echte Daten und Icons von Apple, Suche, Detailseiten mit Screenshots, Laden/Öffnen |
| Systemeinstellungen | WLAN, Netzwerk, Batterie, Allgemein (Info, Update, Speicher, Datum & Uhrzeit mit Karte, Region, Zurücksetzen), Erscheinungsbild, Akzentfarbe, Dock, Displays, Night Shift, Hintergrundbild (auch eigenes Foto), Ton, Fokus, Passwort ändern, Benutzer |
| Karten | OpenStreetMap mit Ortssuche |
| Wetter | Live-Wetter und 7-Tage-Vorhersage (Open-Meteo), Stadtsuche |
| Musik | Eigene Musikdateien und echtes Internetradio |
| Fotos, Vorschau | Bilder, PDFs, Mach-O-Analyse |
| Notizen, Erinnerungen, Kalender, Kontakte | Lokal gespeichert |
| Terminal | zsh-ähnlich: `ls`, `cd`, `cat`, `echo > datei`, `open -a`, `say`, `mkapp`, `neofetch` … |
| TextEdit, Rechner, Aktivitätsanzeige | wie erwartet |

## Echte Apps (WhatsApp & Co.)

Native Mac-Programme laufen nicht im Browser. Darum gibt es zwei echte Wege:

1. **Web-App-Container (Standard).** Für Apps mit echter Web-Version (WhatsApp, Telegram, Slack,
   Discord, Notion, Microsoft 365, Outlook, Pages/Numbers/Keynote über iCloud, ChatGPT, Figma …)
   startet der Server pro App ein unsichtbares Chromium mit **eigenem, isoliertem Profil**
   (`data/containers/<app>`). Das Bild wird live ins macOS-Fenster gestreamt, Maus, Tastatur,
   Scrollen und Einfügen werden weitergeleitet. Logins bleiben gespeichert – WhatsApp einmal per
   QR-Code koppeln, fertig.
   Ablauf: App Store → WhatsApp → **Laden** → **Öffnen**.
2. **macOS-VM (optional, für native Apps).** Auf Linux-Hosts mit Docker und `/dev/kvm` startet
   App Store → Einstellungen → **macOS-VM** einen [dockur/macos](https://github.com/dockur/macos)-Container
   und zeigt ihn im Fenster. Beachte Apples Lizenzbedingungen für macOS.

Grenzen des Containers: kein Ton und keine Anrufe, keine Datei-Uploads, Kopieren nur aus Text-Auswahl.

## App-Store-API und API-Key

Standard ist Apples öffentliche iTunes Search API (ohne Key). Unter App Store → Einstellungen
lässt sich ein **eigener API-Proxy mit API-Key** eintragen; der Server schickt dieselben Anfragen
dorthin mit dem Header `X-API-Key`. Der Key liegt nur lokal in `data/appstore_config.json`
(Dateirechte 600) und wird nie an die Oberfläche zurückgegeben.

## Tastenkürzel

| Kürzel | Aktion |
| --- | --- |
| Alt + Leertaste oder Strg + Leertaste | Spotlight |
| F4 | Apps-Übersicht |
| Alt + W / Alt + M | Fenster schließen / ins Dock |
| Strg + Alt + Q | Bildschirm sperren |
| Esc | Menüs und Overlays schließen |

## Sicherheit und Daten

- Der Server lauscht nur auf `127.0.0.1`. Fremde Websites und DNS-Rebinding werden über
  `Host`- und `Origin`-Prüfung abgewiesen.
- Es werden nur `index.html`, `css/`, `js/`, `assets/` und `vendor/` ausgeliefert – nie `data/` oder `server.py`.
- Account, Dateien und Einstellungen liegen im Browser-Speicher, App-Logins, Icon-Cache und
  App-Store-Konfiguration in `data/` (nicht im Git).

## Projektaufbau

```
start.sh            Start, --reset
server.py           Server (nur Python-Standardbibliothek): API, Icon-Cache, App-Runtime, VM
index.html          Gerüst
css/tahoe.css       Liquid-Glass-Design (hell/dunkel)
js/                 state, icons, worldmap, vfs, windowManager, runtime, apps*, systemUI, setup
assets/map/         Landkarte und Städte (erzeugt mit tools/build-map.mjs)
assets/wallpapers/  eigene Tahoe-artige Hintergründe (SVG)
assets/fonts/       Inter (Ersatz für SF Pro, wenn nicht vorhanden)
vendor/             tz-lookup
```

## Quellen und Lizenzen

- Weltkarte: [Natural Earth](https://www.naturalearthdata.com/) 1:50m (Public Domain) über `world-atlas`
- Zeitzonen-Lookup: [@photostructure/tz-lookup](https://github.com/photostructure/tz-lookup) (CC0)
- Städte: [simplemaps World Cities Basic](https://simplemaps.com/data/world-cities) (CC BY 4.0) über `city-timezones`
- Schrift: [Inter](https://rsms.me/inter/) (SIL Open Font License, `assets/fonts/Inter-OFL.txt`)
- Wetter: [Open-Meteo](https://open-meteo.com/) · Karten: © OpenStreetMap-Mitwirkende
- App-Icons und App-Store-Daten: Apple Inc., zur Laufzeit von Apple geladen
