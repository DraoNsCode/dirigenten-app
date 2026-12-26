import { useSyncExternalStore } from 'react'

// Neue Fassungen der App übernehmen (Gegenstück: werkzeug/sw.js).
// - Liegt beim Start schon eine neue Fassung bereit, wird sie sofort übernommen: Da ist noch nichts offen.
// - Kommt sie, während die App läuft, erscheint ein Hinweis; geladen wird erst auf Knopfdruck.

let bereit: ServiceWorker | null = null
const hoerer = new Set<() => void>()
let uebernimmt = false

const NACHSEHEN_MS = 30 * 60_000

function melde(sw: ServiceWorker | null) {
  bereit = sw
  hoerer.forEach((h) => h())
}

export function aktualisieren() {
  if (!bereit) return
  uebernimmt = true
  bereit.postMessage('uebernehmen')
}

export async function fassungVerwalten() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Beim allerersten Mal übernimmt der Service Worker die offene Seite; dafür muss nichts neu geladen werden
    if (uebernimmt) window.location.reload()
  })
  try {
    const r = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
    if (r.waiting && navigator.serviceWorker.controller) {
      bereit = r.waiting
      aktualisieren()
      return
    }
    r.addEventListener('updatefound', () => {
      const neu = r.installing
      neu?.addEventListener('statechange', () => {
        if (neu.state === 'installed' && navigator.serviceWorker.controller) melde(neu)
      })
    })
    let zuletzt = Date.now()
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now() - zuletzt < NACHSEHEN_MS) return
      zuletzt = Date.now()
      r.update().catch(() => {})
    })
  } catch {
    // Ohne Service Worker läuft die App wie bisher, nur nicht ohne Verbindung
  }
}

/** true, sobald eine neue Fassung vollständig geladen ist */
export const useNeueFassung = () =>
  useSyncExternalStore(
    (h) => {
      hoerer.add(h)
      return () => hoerer.delete(h)
    },
    () => bereit !== null,
  )
