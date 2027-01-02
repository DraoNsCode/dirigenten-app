import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useDaten } from '../daten'
import { ausIso, heute, iso, tagKurz } from '../kalender'
import { useTag } from '../tag'
import { InhaltKontext } from './daten'
import { wahlSchluessel, type Wahl } from './folie'
import { geordnet, planFuer, probeAb, umgeschaltet, zuletztJe, type PlanStand, type Zuletzt } from './plan'

// Plan fürs Einsingen: welche Grundübungen und Stufen in welcher Reihenfolge, je Probe einer.
// Er liegt in der Datenbank, alle Dirigenten sehen und ändern denselben. Das löst die Auswahl je Gerät ab, die nur dem Export
// der Folien diente (Daniel, 02.01.2027: zum Ausprobieren live).
// Weiter gilt: Von einer Familie lassen sich mehrere Stufen zugleich auswählen (Daniel, 14.11.2026). Neu Ausgewähltes kommt an
// seinen Platz in der Reihenfolge der Liste (Phase, Familie, Grundübung vor den Stufen); danach lässt sich die Reihenfolge per
// Ziehen ändern (Daniel, 16.11.2026: wie im Wochenplan, ohne Pfeile).

/** Hier lag die Auswahl je Gerät. Solange es noch gar keinen Plan gibt, beginnt der erste damit. */
const FRUEHERE_AUSWAHL = 'dirigenten-themen-auswahl'

type Kontext = PlanStand & {
  /** Probe, um die es geht (JJJJ-MM-TT); ohne weiteres Zutun die nächste */
  datum: string
  setDatum: (datum: string) => void
  /** Die nächste Probe (heute, wenn heute Probe ist) */
  naechste: string
  /** „Do 7.1.“ */
  tag: string
  /** Schlüssel „familie/einheit“ in der Reihenfolge der Folien */
  schluessel: string[]
  /** Plan einer beliebigen Probe (Wochenplan) */
  planAm: (datum: string) => PlanStand
  /** Wann jede Familie vor dieser Probe zuletzt dran war */
  zuletzt: Map<string, Zuletzt>
  enthaelt: (w: Wahl) => boolean
  /** Ausgewählte Einheiten einer Familie */
  vonFamilie: (familie: string) => string[]
  /** Fügt hinzu oder entfernt; gibt zurück, ob die Einheit danach im Plan ist */
  umschalten: (w: Wahl) => boolean
  entfernen: (schluessel: string) => void
  /** Neue Reihenfolge setzen (nach dem Ziehen); nur vorhandene Schlüssel, fehlende bleiben hinten */
  ordnen: (reihenfolge: string[]) => void
  leeren: () => void
  /** Einen früheren Stand wiederherstellen (für „Rückgängig“) */
  setzen: (schluessel: string[], datum?: string) => void
  /** Den vom letzten Mal übernommenen Plan als Plan dieser Probe speichern, etwa beim Vorführen */
  sichern: () => void
}

const AuswahlKontext = createContext<Kontext | null>(null)

function fruehereAuswahl(): string[] {
  try {
    const d = JSON.parse(localStorage.getItem(FRUEHERE_AUSWAHL) ?? '[]')
    return Array.isArray(d) ? d.filter((x) => typeof x === 'string' && x.includes('/')) : []
  } catch {
    return []
  }
}

export function ThemenAuswahlProvider({ children }: { children: ReactNode }) {
  const { einsingen, einsingenSetzen } = useDaten()
  const inhalt = useContext(InhaltKontext)
  const d = inhalt?.stand.art === 'bereit' ? inhalt.stand.d : null
  const tag = useTag()
  const naechste = useMemo(() => iso(probeAb(heute())), [tag])
  // null = die nächste Probe. An einem neuen Tag gilt wieder die nächste, auch wenn zuletzt eine andere offen war.
  const [gewaehlt, setGewaehlt] = useState<string | null>(null)
  useEffect(() => setGewaehlt(null), [naechste])
  const datum = gewaehlt ?? naechste
  const [frueher] = useState(fruehereAuswahl)

  // Platz jeder Einheit in der Liste: Familie für Familie, die Grundübung vor ihren Stufen
  const rang = useMemo(() => {
    const r = new Map<string, number>()
    for (const f of d?.familien ?? []) for (const einheit of ['grund', ...f.stufen.map((s) => s.id)]) r.set(wahlSchluessel({ familie: f.id, einheit }), r.size)
    return r
  }, [d])

  const planAm = useCallback(
    (am: string): PlanStand => {
      const p = planFuer(einsingen, am, tag)
      return !einsingen.length && am === naechste && frueher.length ? { ...p, einheiten: frueher } : p
    },
    [einsingen, tag, naechste, frueher],
  )
  const plan = useMemo(() => planAm(datum), [planAm, datum])
  const schluessel = plan.einheiten
  const zuletzt = useMemo(() => zuletztJe(einsingen, datum, tag), [einsingen, datum, tag])

  // Schnelle Tipps hintereinander bauen aufeinander auf, auch wenn die Anzeige noch nicht nachgekommen ist
  const aktuell = useRef({ datum, schluessel, gespeichert: plan.gespeichert })
  aktuell.current = { datum, schluessel, gespeichert: plan.gespeichert }
  const setzen = useCallback(
    (neu: string[], am = aktuell.current.datum) => {
      if (am === aktuell.current.datum) aktuell.current = { datum: am, schluessel: neu, gespeichert: true }
      void einsingenSetzen(am, neu)
    },
    [einsingenSetzen],
  )

  const umschalten = useCallback(
    (w: Wahl) => {
      const s = wahlSchluessel(w)
      const neu = umgeschaltet(aktuell.current.schluessel, s, rang)
      setzen(neu)
      return neu.includes(s)
    },
    [setzen, rang],
  )
  const entfernen = useCallback((s: string) => setzen(aktuell.current.schluessel.filter((x) => x !== s)), [setzen])
  const ordnen = useCallback((reihenfolge: string[]) => setzen(geordnet(aktuell.current.schluessel, reihenfolge)), [setzen])
  const leeren = useCallback(() => setzen([]), [setzen])
  const sichern = useCallback(() => {
    const { schluessel: s, gespeichert } = aktuell.current
    if (!gespeichert && s.length) setzen(s)
  }, [setzen])

  const enthaelt = useCallback((w: Wahl) => schluessel.includes(wahlSchluessel(w)), [schluessel])
  const vonFamilie = useCallback(
    (familie: string) => schluessel.filter((s) => s.startsWith(familie + '/')).map((s) => s.slice(familie.length + 1)),
    [schluessel],
  )

  const wert = useMemo<Kontext>(
    () => ({
      ...plan, datum, setDatum: setGewaehlt, naechste, tag: tagKurz(ausIso(datum)), schluessel, planAm, zuletzt,
      enthaelt, vonFamilie, umschalten, entfernen, ordnen, leeren, setzen, sichern,
    }),
    [plan, datum, naechste, schluessel, planAm, zuletzt, enthaelt, vonFamilie, umschalten, entfernen, ordnen, leeren, setzen, sichern],
  )
  return <AuswahlKontext.Provider value={wert}>{children}</AuswahlKontext.Provider>
}

export function useThemenAuswahl() {
  const k = useContext(AuswahlKontext)
  if (!k) throw new Error('useThemenAuswahl außerhalb von ThemenAuswahlProvider')
  return k
}
