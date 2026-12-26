import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useDaten } from './daten'
import { fehlerText } from './fehler'
import { alleSchluessel, lies, loesche, schreib } from './geraet'
import { ereignisseDerWoche, heute, montagVon, plusTage } from './kalender'
import { supabase } from './supabase'

// Noten auf dem Gerät: Jede geöffnete PDF bleibt gespeichert. Die Noten dieser und der nächsten Woche lädt die App von selbst,
// auf Wunsch (Menü) alle. So lassen sie sich ohne Verbindung öffnen, und mit Verbindung sofort.
// Wird eine PDF im Speicher ersetzt, erkennt das der Abgleich an ihrem Änderungsdatum und lädt sie neu.

type Ablage = { um: number; daten: ArrayBuffer }

const EIMER = 'noten'
const ALLE = 'dirigenten-alle-noten'
const GLEICHZEITIG = 4
const PRUEFEN_MS = 6 * 60 * 60_000
const PROGRAMMSTART = Date.now()

async function herunterladen(pfad: string): Promise<ArrayBuffer> {
  const um = Date.now()
  const { data, error } = await supabase.storage.from(EIMER).download(pfad)
  if (error) throw error
  const daten = await data.arrayBuffer()
  await schreib('noten', pfad, { um, daten } satisfies Ablage)
  return daten
}

/** Welche der gespeicherten PDFs wurden seither im Speicher ersetzt? */
async function veraltete(pfade: string[]): Promise<string[]> {
  const ordner = new Set(pfade.map((p) => p.slice(0, p.lastIndexOf('/'))))
  const geaendert = new Map<string, number>()
  for (const o of ordner) {
    const { data, error } = await supabase.storage.from(EIMER).list(o, { limit: 1000 })
    if (error) throw error
    for (const d of data) geaendert.set(o ? `${o}/${d.name}` : d.name, Date.parse(d.updated_at ?? '') || 0)
  }
  const r: string[] = []
  for (const p of pfade) if ((geaendert.get(p) ?? 0) > ((await lies<Ablage>('noten', p))?.um ?? 0)) r.push(p)
  return r
}

type Kontext = {
  /** Pfade der Noten, die auf dem Gerät liegen */
  aufGeraet: Set<string>
  /** PDF vom Gerät, sonst aus dem Speicher (und dann gemerkt) */
  laden: (pfad: string) => Promise<ArrayBuffer>
  /** Sollen alle Noten auf dem Gerät liegen? */
  alle: boolean
  setAlle: (an: boolean) => void
  /** läuft gerade ein Herunterladen? */
  laeuft: boolean
  fehler: string | null
}

const NotenKontext = createContext<Kontext | null>(null)

export function useNoten() {
  const k = useContext(NotenKontext)
  if (!k) throw new Error('useNoten außerhalb von NotenProvider')
  return k
}

const gemerktAlle = () => {
  try {
    return localStorage.getItem(ALLE) === 'ja'
  } catch {
    return false
  }
}

export function NotenProvider({ children }: { children: ReactNode }) {
  const daten = useDaten()
  const [aufGeraet, setAufGeraet] = useState<Set<string>>(new Set())
  const [alle, setAlleState] = useState(gemerktAlle)
  const [laeuft, setLaeuft] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)
  const geprueft = useRef(0)

  const ergaenze = useCallback((pfad: string) => setAufGeraet((alt) => (alt.has(pfad) ? alt : new Set(alt).add(pfad))), [])

  const laden = useCallback(
    async (pfad: string) => {
      const da = await lies<Ablage>('noten', pfad)
      if (da) return da.daten
      const neu = await herunterladen(pfad)
      ergaenze(pfad)
      return neu
    },
    [ergaenze],
  )

  const setAlle = useCallback((an: boolean) => {
    setAlleState(an)
    setFehler(null)
    try {
      localStorage.setItem(ALLE, an ? 'ja' : 'nein')
    } catch {
      // gilt dann nur, solange die App offen ist
    }
    // Den Browser bitten, diesen Speicher nicht von selbst zu leeren
    if (an) void navigator.storage?.persist?.().catch(() => false)
  }, [])

  const vorhanden = useMemo(() => new Set(daten.liederListe.flatMap((l) => l.noten_pfad ?? [])), [daten.liederListe])
  const gewuenscht = useMemo(() => {
    if (alle) return [...vorhanden]
    const montag = montagVon(heute())
    const ids = [montag, plusTage(montag, 7)].flatMap(ereignisseDerWoche).flatMap((e) => daten.proEreignis.get(e.id) ?? [])
    return [...new Set(ids.flatMap((id) => daten.lieder.get(id)?.noten_pfad ?? []))]
  }, [alle, vorhanden, daten.proEreignis, daten.lieder])
  const wunsch = gewuenscht.join('|')

  // Erst abgleichen, wenn die Liederliste in dieser Sitzung wirklich aus der Datenbank kam
  const frisch = !daten.offline && (daten.geladenUm ?? 0) >= PROGRAMMSTART

  useEffect(() => {
    alleSchluessel('noten').then((k) => setAufGeraet(new Set(k)))
  }, [])

  useEffect(() => {
    if (!frisch) return
    let aktiv = true
    ;(async () => {
      const da = await alleSchluessel('noten')
      // Noten gelöschter oder ersetzter Lieder nicht aufheben; ohne „alle“ bleiben auch früher geöffnete liegen
      for (const p of da) if (!vorhanden.has(p)) await loesche('noten', p)
      const behalten = da.filter((p) => vorhanden.has(p))
      let alt: string[] = []
      if (behalten.length && Date.now() - geprueft.current > PRUEFEN_MS) {
        alt = await veraltete(behalten)
        geprueft.current = Date.now()
      }
      if (!aktiv) return
      setAufGeraet(new Set(behalten))
      const offen = [...gewuenscht.filter((p) => !behalten.includes(p)), ...alt]
      if (!offen.length) return
      setLaeuft(true)
      setFehler(null)
      await Promise.all(
        Array.from({ length: GLEICHZEITIG }, async () => {
          for (let p = offen.shift(); p && aktiv; p = offen.shift()) {
            await herunterladen(p)
            if (aktiv) ergaenze(p)
          }
        }),
      )
    })()
      .catch((e) => aktiv && setFehler(fehlerText(e)))
      .finally(() => aktiv && setLaeuft(false))
    return () => {
      aktiv = false
    }
  }, [frisch, wunsch])

  const wert = useMemo(() => ({ aufGeraet, laden, alle, setAlle, laeuft, fehler }), [aufGeraet, laden, alle, setAlle, laeuft, fehler])
  return <NotenKontext.Provider value={wert}>{children}</NotenKontext.Provider>
}
