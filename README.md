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
| Übungen | Supabase Storage, privater Speicher `uebungen` | `dirigenten-inhalt.json` (Themenseiten und Familien von Übungen) aus dem privaten Repo `dirigenten-app-uebungen`; dessen Ablauf „In die Dirigenten-App laden“ baut und lädt sie bei jeder Änderung auf `main` hoch. Der Reiter „Übungen“ zeigt sie zum Lesen (Liste, Themen- und Familienseite); im Reiter „Einsingen“ werden daraus die Übungen einer Probe geplant und vorgeführt (siehe „Einsingen“). Die App liest nur. |
| Gemeindelogo | Supabase Storage, privater Speicher `uebungen` | `logo-gemeinde.png` für die Deckfolie der Probenfolien; liegt im privaten Repo `dirigenten-app-uebungen` (`bilder/`), dessen Ablauf es mit hochlädt – bewusst nicht in diesem öffentlichen Repo. |
| Bisherige Übungssammlung | Supabase Storage, privater Speicher `uebungen` | `uebungen.json` und `grafiken.json` aus dem privaten Repo `chor-uebungen`. Übergangsweise über das Menü erreichbar. |

Im Code stehen nur die Projektadresse und der **öffentliche** Schlüssel von Supabase. Der geheime Schlüssel gehört nie in dieses Repo.

## Konten

Neue Konten nur im Supabase-Dashboard anlegen: Authentication → Users → „Add user“ → „Create new user“, mit „Auto Confirm User“. Die freie Registrierung ist abgeschaltet.

## Einsingen

> Live seit 02.01.2027, damit Daniel es mit echtem Handy und Laptop ausprobieren kann. Name des Reiters, Aufbau und Bedienung sind Claudes Vorschlag. Die Tabelle `einsingen` und die Regeln für den Abgleich legt `supabase/einsingen.sql` an (in der Datenbank ausgeführt am 02.01.2027 als Migration `einsingen_je_probe`).

- **Plan je Probe** (`src/themen/plan.ts`, `src/themen/auswahl.tsx`, `src/ansichten/Einsingen.tsx`): eine Zeile je Probentag in der Tabelle `einsingen`, für alle Dirigenten dieselbe. Ist eine Probe noch nicht geplant, steht dort der Plan der vorigen Probe als Vorschlag; gespeichert wird er mit der ersten Änderung oder beim Vorführen. Ändern zwei gleichzeitig, gilt die letzte Änderung. Die Übungsliste zeigt, wann eine Übung zuletzt im Plan stand. Im Wochenplan steht das Einsingen beim Probetermin.
- **Vorführen** (`src/ansichten/Leinwand.tsx`): zeigt die Folien bildschirmfüllend, gezeichnet aus demselben PDF wie beim Export. Pfeile rechts und links wechseln die Übung, hoch und runter die Stufe, Esc beendet.
- **Einsingen leiten** (`src/ansichten/Pult.tsx`): am Handy Ansage, Ausgangston, „Gelingt, wenn“ und typischer Fehler, mit „Weiter“, „Leichter“ und „Schwerer“.
- **Abgleich** (`src/einsingen/verbindung.ts`): Handy und Laptop schicken einander über Supabase Realtime, welche Übung dran ist. Gespeichert wird davon nichts. Ohne Verbindung läuft jedes Gerät für sich weiter; danach gilt die jüngste Stelle. Nach einer Pause von einigen Tagen lehnt der Server den ersten Beitritt ab (`MissingPartition`), die Bibliothek versucht es nach wenigen Sekunden von selbst wieder; die Demo macht das nach.
- Das PDF bleibt als Reserve.

## Zählung

Wie oft ein Lied gesungen wurde, zählt die App über drei Quartale: das laufende und die beiden davor (`src/statistik.ts`). Beginnt ein neues Quartal, fällt nur das älteste heraus; die Liste fängt nie bei null an. Gezählt werden Gottesdienste, keine Proben. In den Listen steht die Zahl mit einem Balken je Quartal.

## Gestaltung

Dieselbe Formensprache wie die Sänger-App („Bühne und Blatt“), hier im Blau des App-Bilds. Alles liegt in `src/styles.css`, die Schriften in `src/schriften.css`.

- **Bühne** (dunkel): worum es gerade geht und die häufigsten Handgriffe. **Blatt** (hell, gewölbte Kante): lesen und auswählen. Jede Ansicht benutzt dafür `Seite` aus `src/bausteine.tsx`.
- Am PC liegt die Liste links auf der Bühne, das Einzelne rechts auf dem Blatt. Dort steht auch ohne Auswahl etwas Nützliches: Wochenübersicht, Repertoire im Überblick, erstes Thema oder der Plan fürs Einsingen.
- Farben heißen nach ihrer Aufgabe (`--text`, `--leise`, `--akzent`, `--haupt` …) und werden je Fläche gesetzt. Dadurch passt jeder Baustein auf Bühne und Blatt, hell und dunkel.
- Hell oder dunkel: Im Menü wählt man je Gerät „Wie das Gerät“ (Vorgabe), „Hell“ oder „Dunkel“ (`src/darstellung.ts`).
- Damit alle Listen gleich aussehen: `›` öffnet eine Seite, `⌄` klappt an Ort und Stelle auf. Eine Linie steht unter einer Zeile, nie über der ersten. Nummer und Titel stehen auf derselben Schriftlinie, Zeichen am Zeilenende schließen mit dem rechten Rand ab.
- Wiederkehrende Maße (`--klein`, `--neben`, `--gross`, `--zeile`, `--knopf`, `--ecke`) stehen oben in `src/styles.css`. Symbole haben in jeder Größe dieselbe Strichstärke (`src/symbole.tsx`).
- Bilder: fünf gemalte Gegenstände (`werkzeug/bilder/`), je Hauptansicht einer, klein neben dem Titel. Die Hand vom App-Bild steht nur auf der Anmeldung; im Wochenplan lenkte sie ab (Daniel, 02.01.2027). `werkzeug/bilder.py` stellt sie frei und legt sie in `src/bilder/` ab.
- Oberer Rand auf dem iPhone: Der unsichtbare Streifen `.oberkante` (`index.html`, `src/styles.css`) verhindert, dass iOS dort eine Unschärfe über die oberste Zeile legt. Nicht entfernen.
- Barlow bleibt nur für die Silben unter den Noten. Die Folien-PDFs haben eigene Schriften und sind unverändert.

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

**Demo:** Anmelden mit `demo@example.org` und `demo`. Der nachgebaute Server (`werkzeug/demo.mjs`) kommt nie in die veröffentlichte App. Änderungen gelten bis zum Beenden. Ohne Verbindung ausprobieren: `POST /demo/netz?aus=1`, zurück mit `?aus=0`. Mit Handy und Laptop zugleich: `npm run demo -- --host`, dann am Handy im selben WLAN die angezeigte „Network“-Adresse öffnen. Liegen `dirigenten-inhalt.json` und `logo-gemeinde.png` im Ordner `uebungen.local/`, zeigt die Demo die echten Übungen; der Ordner ist von Git ausgeschlossen und gehört nicht in dieses öffentliche Repo.

**Prüfen:** Tests und Bauen laufen bei jedem Pull Request (`.github/workflows/pruefen.yml`) und vor jeder Veröffentlichung.

Technik: React, TypeScript, Vite, `@supabase/supabase-js`; Notenanzeige mit `pdfjs-dist`. Datentypen der Datenbank: `src/datenbank.types.ts`.
