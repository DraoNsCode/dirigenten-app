import { createClient } from '@supabase/supabase-js'
import type { Database } from './datenbank.types'

/** Nur beim Entwickeln mit erfundenen Daten (`npm run demo`, siehe werkzeug/demo.mjs) */
const DEMO = import.meta.env.MODE === 'demo'

// Öffentliche Angaben: Projektadresse und öffentlicher Schlüssel (publishable key).
// Sie dürfen im Code stehen; geschützt werden die Daten durch Anmeldung und Zugriffsregeln.
// Der geheime Schlüssel (service_role / secret) gehört NIE in diesen Code.
const SUPABASE_URL = DEMO ? new URL('/demo/', window.location.origin).href : 'https://ogajbvuvehudedkdhadx.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = DEMO ? 'demo' : 'sb_publishable_HZd-uDrhZvZPNOAnP5ZuJA_DhYuCBNc'

/** Unter diesem Namen liegt die Anmeldung auf dem Gerät */
const ANMELDUNG = DEMO ? 'dirigenten-demo-anmeldung' : 'chorapp-anmeldung'

/** Bei sehr schlechtem Empfang hängt eine Anfrage sonst minutenlang. Dateien dürfen länger brauchen als Daten. */
const mitFrist: typeof fetch = (ziel, optionen = {}) => {
  if (optionen.signal || typeof AbortSignal.timeout !== 'function') return fetch(ziel, optionen)
  const adresse = ziel instanceof Request ? ziel.url : String(ziel)
  return fetch(ziel, { ...optionen, signal: AbortSignal.timeout(adresse.includes('/storage/') ? 90_000 : 20_000) })
}

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    // Einmal anmelden pro Gerät: Die Sitzung bleibt gespeichert und wird automatisch erneuert.
    persistSession: true,
    autoRefreshToken: true,
    storageKey: ANMELDUNG,
  },
  global: { fetch: mitFrist },
})

/**
 * E-Mail der auf diesem Gerät gespeicherten Anmeldung, auch wenn sie gerade nicht erneuert werden kann.
 * Ohne Verbindung meldet Supabase nach Ablauf (eine Stunde) „keine Sitzung“, obwohl das Gerät angemeldet ist;
 * die Anmeldung selbst bleibt aber gespeichert und gilt weiter, sobald wieder eine Verbindung besteht.
 */
export function gespeicherteAnmeldung(): string | null {
  const s = gespeichert()
  return s?.refresh_token ? (s.user?.email ?? '') : null
}

/** true, wenn die Anmeldung vor der nächsten Anfrage erst erneuert werden muss */
export const anmeldungAbgelaufen = () => (gespeichert()?.expires_at ?? 0) * 1000 < Date.now()

function gespeichert() {
  try {
    return JSON.parse(localStorage.getItem(ANMELDUNG) ?? 'null') as {
      refresh_token?: string
      expires_at?: number
      user?: { email?: string }
    } | null
  } catch {
    return null
  }
}
