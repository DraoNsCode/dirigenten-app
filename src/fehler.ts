// Fehler beim Laden und Speichern in Worte fassen. Früher hieß es immer „keine Verbindung?“, auch wenn die
// Verbindung stand und etwas anderes nicht stimmte.

type Fehler = { message?: string; code?: string; status?: number } | null | undefined

/** Keine Sitzung greifbar, obwohl das Gerät angemeldet ist: Sie ließ sich ohne Verbindung nicht erneuern */
export class OhneSitzung extends Error {
  constructor() {
    super('Die Anmeldung ließ sich ohne Verbindung nicht erneuern.')
  }
}

export function istNetzfehler(e: unknown): boolean {
  if (e instanceof OhneSitzung) return true
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const f = e as Fehler
  if (f?.code && f.code !== '20') return false
  // Chrome: „Failed to fetch“, Safari: „Load failed“, Firefox: „NetworkError …“; dazu Abbruch nach Zeitüberschreitung
  return /failed to fetch|load failed|networkerror|network request|timed? ?out|abort/i.test(f?.message ?? '')
}

export const istDoppelt = (e: unknown) => (e as Fehler)?.code === '23505'
/** Der Eintrag oder das Lied ist inzwischen nicht mehr da */
export const istWeg = (e: unknown) => (e as Fehler)?.code === 'P0002'

export function fehlerText(e: unknown): string {
  if (istNetzfehler(e)) return 'keine Verbindung'
  const f = e as Fehler
  if (f?.code === 'PGRST301' || f?.code === 'PGRST303' || f?.status === 401) return 'Anmeldung abgelaufen, bitte neu anmelden'
  if (f?.code === '42501') return 'nicht erlaubt'
  return f?.message || String(e)
}
