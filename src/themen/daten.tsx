import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { istNetzfehler } from '../fehler'
import { alsJson, ausGeraet, ausNetz } from '../ablage'
import { FORMATE, type Familie, type InhaltDatei, type Thema } from './typen'

// Themen und Familien des Reiters „Übungen“: Der GitHub-Ablauf im privaten Repo dirigenten-app-uebungen lädt bei jeder
// Änderung dirigenten-inhalt.json in den privaten Supabase-Speicher „uebungen“ (nur angemeldete Konten).
// Geladen wird erst, wenn die Ansicht sie braucht: sofort die letzte Fassung vom Gerät, dann die aktuelle.

const DATEI = 'dirigenten-inhalt.json'
/** Nach so langer Abwesenheit wird beim Zurückkehren in die App neu geladen */
const NEU_NACH_MS = 10 * 60_000

export type Inhalt = {
  /** alle Familien in der Reihenfolge der Liste (Phase, Thema, Stelle im Thema) */
  familien: Familie[]
  themen: Thema[]
  thema: Map<string, Thema>
  familie: Map<string, Familie>
  /** Familien, die auf keiner Themenseite stehen */
  ohneThema: Familie[]
}

export type InhaltStand = { art: 'leer' } | { art: 'laedt' } | { art: 'bereit'; d: Inhalt } | { art: 'fehler'; text: string; fehlt?: boolean }

type Kontext = { stand: InhaltStand; anfordern: () => void; neuLaden: () => void }

export const InhaltKontext = createContext<Kontext | null>(null)

export function aufbereiten(datei: InhaltDatei): Inhalt {
  return {
    familien: datei.familien,
    themen: datei.themen,
    thema: new Map(datei.themen.map((t) => [t.id, t])),
    familie: new Map(datei.familien.map((f) => [f.id, f])),
    ohneThema: datei.familien.filter((f) => !f.thema),
  }
}

function pruefen(bytes: ArrayBuffer): Inhalt {
  const datei = alsJson<InhaltDatei>(bytes)
  if (!FORMATE.includes(datei.format)) {
    throw new Error(`Die Themen haben das Format ${datei.format}, die App kennt ${FORMATE.join(' und ')}. Die App muss angepasst werden.`)
  }
  return aufbereiten(datei)
}

function fehlerText(err: unknown): { text: string; fehlt?: boolean } {
  if (istNetzfehler(err)) return { text: 'keine Verbindung' }
  const text = err instanceof Error ? err.message : ((err as { message?: string })?.message ?? String(err))
  return /not.?found|nicht gefunden/i.test(text) ? { text, fehlt: true } : { text }
}

export function InhaltProvider({ children }: { children: ReactNode }) {
  const [stand, setStand] = useState<InhaltStand>({ art: 'leer' })
  const laeuft = useRef(false)
  const geladenUm = useRef(0)

  const neuLaden = useCallback(async () => {
    if (laeuft.current) return
    laeuft.current = true
    setStand((s) => (s.art === 'bereit' ? s : { art: 'laedt' }))
    try {
      if (!geladenUm.current) {
        const da = await ausGeraet(DATEI)
        // Passt die gespeicherte Fassung nicht mehr zur App, zählt nur die aus dem Netz
        if (da) try { setStand({ art: 'bereit', d: pruefen(da) }) } catch { /* weiter mit dem Netz */ }
      }
      setStand({ art: 'bereit', d: pruefen(await ausNetz(DATEI)) })
      geladenUm.current = Date.now()
    } catch (err) {
      // Schon Geladenes bleibt stehen, wenn das Aktualisieren scheitert
      setStand((s) => (s.art === 'bereit' ? s : { art: 'fehler', ...fehlerText(err) }))
    } finally {
      laeuft.current = false
    }
  }, [])

  const anfordern = useCallback(() => {
    if (!geladenUm.current && !laeuft.current) neuLaden()
  }, [neuLaden])

  useEffect(() => {
    const sichtbar = () => {
      if (document.visibilityState === 'visible' && geladenUm.current && Date.now() - geladenUm.current > NEU_NACH_MS) neuLaden()
    }
    document.addEventListener('visibilitychange', sichtbar)
    return () => document.removeEventListener('visibilitychange', sichtbar)
  }, [neuLaden])

  const wert = useMemo(() => ({ stand, anfordern, neuLaden }), [stand, anfordern, neuLaden])
  return <InhaltKontext.Provider value={wert}>{children}</InhaltKontext.Provider>
}

/** Zugriff auf Themen und Familien; lädt sie beim ersten Gebrauch */
export function useInhalt() {
  const k = useContext(InhaltKontext)
  if (!k) throw new Error('useInhalt außerhalb von InhaltProvider')
  const { anfordern } = k
  useEffect(() => anfordern(), [anfordern])
  return k
}
