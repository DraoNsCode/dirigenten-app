# Dirigenten-App

Web-App für die Dirigenten des Gemeindechors: Probenplanung, gesungene Lieder im Gottesdienst, Repertoire und Übungen.

- **Adresse:** https://draonscode.github.io/dirigenten-app/
- **Auf dem Handy:** Adresse in Safari öffnen → Teilen → „Zum Home-Bildschirm“. Einmal anmelden, danach bleibt das Gerät angemeldet.

## Aufbau

| Teil | Wo | Wozu |
|---|---|---|
| App (dieser Code) | GitHub Pages | Oberfläche; wird bei jeder Änderung auf `main` automatisch gebaut und veröffentlicht (`.github/workflows/veroeffentlichen.yml`) |
| Daten | Supabase (Projekt `ogajbvuvehudedkdhadx`, Frankfurt) | Lieder, Kategorien, Einträge, Hinweise; Zugriff nur für angemeldete Konten |
| Noten | Supabase Storage, privater Speicher `noten` | eine PDF pro Lied |
| Übungen | Supabase Storage, privater Speicher `uebungen` | `dirigenten-inhalt.json` (Themenseiten und Familien von Übungen) aus dem privaten Repo `dirigenten-app-uebungen`; dessen Ablauf „In die Dirigenten-App laden“ baut und lädt sie bei jeder Änderung auf `main` hoch. Der Reiter „Übungen“ zeigt sie zum Lesen (Liste, Themen- und Familienseite); im Reiter „Folien“ werden Grundübungen und Stufen ausgewählt und als Probenfolien (PDF) exportiert. Die Auswahl liegt nur auf dem Gerät. Die App liest nur. |
| Gemeindelogo | Supabase Storage, privater Speicher `uebungen` | `logo-gemeinde.png` für die Deckfolie der Probenfolien; liegt im privaten Repo `dirigenten-app-uebungen` (`bilder/`), dessen Ablauf es mit hochlädt – bewusst nicht in diesem öffentlichen Repo. |
| Bisherige Übungssammlung | Supabase Storage, privater Speicher `uebungen` | `uebungen.json` und `grafiken.json` aus dem privaten Repo `chor-uebungen`. Übergangsweise über das Menü erreichbar. |

Im Code stehen nur die Projektadresse und der **öffentliche** Schlüssel von Supabase. Der geheime Schlüssel gehört nie in dieses Repo.

## Konten

Neue Konten nur im Supabase-Dashboard anlegen: Authentication → Users → „Add user“ → „Create new user“, mit „Auto Confirm User“. Die freie Registrierung ist abgeschaltet.

## Ohne Verbindung

Die App startet und zeigt Wochenplan, Lieder und Hinweise auch ohne Verbindung. Ein Band oben nennt dann den Stand der Daten. Geändert werden kann nur mit Verbindung.

| Was | Wo auf dem Gerät | Code |
|---|---|---|
| Programmteile | Speicher des Service Workers; die Dateiliste entsteht beim Bauen | `werkzeug/sw.js`, `werkzeug/service-worker.mjs`, `src/fassung.ts` |
| Letzter Stand der Daten | IndexedDB | `src/daten.tsx`, `src/geraet.ts` |
| Noten dieser und der nächsten Woche, auf Wunsch alle (Menü → „Auf diesem Gerät“) | IndexedDB | `src/noten.tsx` |
| Übungen, Gemeindelogo | IndexedDB | `src/ablage.ts` |

Beim Abmelden werden die Daten und Noten vom Gerät gelöscht. Nach einer Veröffentlichung meldet die App „Neue Fassung der App · Aktualisieren“; erst beim Antippen oder beim nächsten Start gilt sie.

## Entwickeln

```sh
npm install
npm run dev          # lokal starten, mit den echten Daten
npm run demo         # lokal starten, mit erfundenen Daten im Arbeitsspeicher
npm run demo:fertig  # wie „demo“, aber fertig gebaut, mit Service Worker
npm test             # Prüfungen in test/
npm run build        # Typprüfung und Bauen nach dist/
```

**Demo:** Anmelden mit `demo@example.org` und `demo`. Der nachgebaute Server (`werkzeug/demo.mjs`) kommt nie in die veröffentlichte App. Änderungen gelten bis zum Beenden. Ohne Verbindung ausprobieren: `POST /demo/netz?aus=1`, zurück mit `?aus=0`.

**Prüfen:** Tests und Bauen laufen bei jedem Pull Request (`.github/workflows/pruefen.yml`) und vor jeder Veröffentlichung.

Technik: React, TypeScript, Vite, `@supabase/supabase-js`; Notenanzeige mit `pdfjs-dist`. Datentypen der Datenbank: `src/datenbank.types.ts`.
