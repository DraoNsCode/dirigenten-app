import { gespeicherteAnmeldung } from './supabase'

// Speicher auf dem Gerät (IndexedDB): der letzte Stand der Daten und die Noten, damit die App ohne Verbindung läuft.
// Alle Zugriffe sind gutmütig: Geht etwas nicht (privates Fenster, Speicher voll), arbeitet die App ohne diesen Speicher weiter.
// Der Name trägt die App, weil sich alle Seiten unter draonscode.github.io einen Speicher teilen.

const NAME = import.meta.env.MODE === 'demo' ? 'dirigenten-demo' : 'dirigenten-app'
const BEREICHE = ['daten', 'noten'] as const
type Bereich = (typeof BEREICHE)[number]

let offen: Promise<IDBDatabase> | null = null
function oeffnen(): Promise<IDBDatabase> {
  offen ??= new Promise<IDBDatabase>((gut, schlecht) => {
    const a = indexedDB.open(NAME, 1)
    a.onupgradeneeded = () => BEREICHE.forEach((b) => a.result.createObjectStore(b))
    a.onsuccess = () => {
      // iOS trennt die Verbindung manchmal, während die App im Hintergrund ist: beim nächsten Zugriff neu öffnen
      a.result.onclose = () => (offen = null)
      a.result.onversionchange = () => {
        a.result.close()
        offen = null
      }
      gut(a.result)
    }
    a.onerror = () => schlecht(a.error)
  }).catch((e) => {
    offen = null
    throw e
  })
  return offen
}

async function zugriff<T>(bereich: Bereich, modus: IDBTransactionMode, tun: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  // Zweiter Versuch, falls die gemerkte Verbindung inzwischen getrennt wurde
  for (let versuch = 0; versuch < 2; versuch++) {
    try {
      const db = await oeffnen()
      return await new Promise<T>((gut, schlecht) => {
        const t = db.transaction(bereich, modus)
        const a = tun(t.objectStore(bereich))
        t.oncomplete = () => gut(a.result)
        t.onerror = t.onabort = () => schlecht(t.error)
      })
    } catch (e) {
      if (!(e instanceof DOMException) || e.name !== 'InvalidStateError') return undefined
      offen = null
    }
  }
  return undefined
}

export const lies = <T>(bereich: Bereich, schluessel: string) => zugriff<T>(bereich, 'readonly', (s) => s.get(schluessel))
export const alleSchluessel = async (bereich: Bereich) =>
  ((await zugriff(bereich, 'readonly', (s) => s.getAllKeys())) ?? []).filter((k): k is string => typeof k === 'string')
/** true, wenn es wirklich gespeichert ist. Nach dem Abmelden wird nichts mehr abgelegt, auch wenn noch etwas unterwegs war */
export const schreib = async (bereich: Bereich, schluessel: string, wert: unknown) =>
  gespeicherteAnmeldung() !== null && (await zugriff(bereich, 'readwrite', (s) => s.put(wert, schluessel))) !== undefined
export const loesche = (bereich: Bereich, schluessel: string) => zugriff(bereich, 'readwrite', (s) => s.delete(schluessel))

/** Alles vergessen – beim Abmelden, damit weder Daten noch Noten auf dem Gerät bleiben */
export async function geraetLeeren() {
  for (const b of BEREICHE) await zugriff(b, 'readwrite', (s) => s.clear())
}
