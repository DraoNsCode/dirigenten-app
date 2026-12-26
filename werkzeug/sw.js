// Service Worker: hält die App auf dem Gerät, damit sie ohne Verbindung startet.
// Die Liste der Dateien und die Fassung setzt der Bau ein (werkzeug/service-worker.mjs). Um Daten und Noten kümmert sich
// die App selbst (src/daten.tsx, src/noten.tsx); Anfragen an Supabase gehen hier unverändert vorbei.
//
// Eine neue Fassung wird vollständig geladen, während die alte weiterläuft, und erst übernommen, wenn die App es sagt
// (src/fassung.ts). So passen Startseite und Programmteile immer zusammen.

const FASSUNG = '__FASSUNG__'
const HAUPT = '__HAUPT__' // Hauptdatei, auf die die Startseite dieser Fassung verweist
const DATEIEN = __DATEIEN__

// Alle Seiten unter derselben Adresse (z. B. die Sänger-App) teilen sich diesen Speicher: nur eigene Namen anfassen
const EIGENE = 'dirigenten-app/'
const NAME = EIGENE + FASSUNG
const START = new URL('./', self.registration.scope).href
const BEREICH = new URL(START).pathname
// Ohne ignoreVary fände der Browser Programmteile nicht wieder: Er lädt sie mit anderen Kopfzeilen, als sie gespeichert wurden
const SUCHE = { ignoreVary: true, ignoreSearch: true }

async function laden() {
  const speicher = await caches.open(NAME)
  const seite = await fetch(START, { cache: 'reload' })
  if (!seite.ok) throw new Error(`Startseite: ${seite.status}`)
  // Kurz nach einer Veröffentlichung kann noch die alte Startseite kommen; dann später noch einmal versuchen
  if (!(await seite.clone().text()).includes(HAUPT)) throw new Error('Startseite und Fassung passen nicht zusammen')
  await speicher.put(START, seite)
  const offen = DATEIEN.map((d) => new URL(d, START).href)
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let url = offen.pop(); url; url = offen.pop()) {
        if (await speicher.match(url, SUCHE)) continue
        // Dateien mit Prüfsumme im Namen ändern sich nie: aus der alten Fassung übernehmen
        const da = url.includes('/assets/') ? await caches.match(url, SUCHE) : undefined
        const antwort = da ?? (await fetch(url))
        if (!antwort.ok) throw new Error(`${url}: ${antwort.status}`)
        await speicher.put(url, antwort)
      }
    }),
  )
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    laden().catch(async (fehler) => {
      await caches.delete(NAME)
      throw fehler
    }),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const n of await caches.keys()) if (n.startsWith(EIGENE) && n !== NAME) await caches.delete(n)
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (e) => {
  if (e.data === 'uebernehmen') self.skipWaiting()
})

self.addEventListener('fetch', (e) => {
  const { request } = e
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BEREICH)) return
  if (url.pathname === BEREICH + 'sw.js') return
  const schluessel = request.mode === 'navigate' ? START : request
  e.respondWith(
    (async () => {
      const da = await (await caches.open(NAME)).match(schluessel, SUCHE)
      return da ?? fetch(request)
    })(),
  )
})
