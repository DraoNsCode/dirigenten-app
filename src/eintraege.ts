import type { Zeile } from './datenbank.types'
import { ereignisId } from './kalender'

// Einträge (Lied in einem Termin) hinzufügen, entfernen und umsortieren – als reine Funktionen auf der Liste.
// Die App zeigt jede Änderung sofort und speichert sie danach. Scheitert das Speichern, wird genau diese eine Änderung
// zurückgenommen; was inzwischen sonst geändert wurde, bleibt stehen.

export type Eintrag = Pick<Zeile<'eintraege'>, 'datum' | 'termin' | 'lied_id' | 'erstellt_am' | 'reihenfolge'>
export type Stelle = { iso: string; termin: string }

const an = (e: Eintrag, s: Stelle) => e.datum === s.iso && e.termin === s.termin
const istEintrag = (e: Eintrag, s: Stelle, lied: number) => an(e, s) && e.lied_id === lied

export const findeEintrag = (liste: Eintrag[], s: Stelle, lied: number) => liste.find((e) => istEintrag(e, s, lied))

/** Einträge ergänzen; was es schon gibt, bleibt unverändert */
export const mitEintraegen = (liste: Eintrag[], neu: Eintrag[]) => [
  ...liste,
  ...neu.filter((n) => !findeEintrag(liste, { iso: n.datum, termin: n.termin }, n.lied_id)),
]

export const ohneEintraege = (liste: Eintrag[], s: Stelle, lieder: number[]) =>
  liste.filter((e) => !(an(e, s) && lieder.includes(e.lied_id)))

/** Nächste freie Position in einem Termin */
export const naechstePosition = (liste: Eintrag[], s: Stelle) =>
  liste.reduce((max, e) => (an(e, s) ? Math.max(max, e.reihenfolge + 1) : max), 0)

/** Lied an seine neue Stelle setzen; `reihenfolge` = alle Lieder des Zieltermins in der neuen Reihenfolge */
export function verschoben(liste: Eintrag[], lied: number, von: Stelle, nach: Stelle, reihenfolge: number[]): Eintrag[] {
  const position = new Map(reihenfolge.map((id, i) => [id, i]))
  return liste.map((e) => {
    const x = istEintrag(e, von, lied) ? { ...e, datum: nach.iso, termin: nach.termin } : e
    return an(x, nach) ? { ...x, reihenfolge: position.get(x.lied_id) ?? reihenfolge.length + x.reihenfolge } : x
  })
}

/** Zwei Termine auf ihren früheren Inhalt zurücksetzen (nach einem gescheiterten Verschieben) */
export const termineZurueck = (liste: Eintrag[], vorher: Eintrag[], termine: Stelle[]) => [
  ...liste.filter((e) => !termine.some((s) => an(e, s))),
  ...vorher.filter((e) => termine.some((s) => an(e, s))),
]

/** Lied-IDs je Termin („JJJJ-MM-TT|termin“) in der gespeicherten Reihenfolge */
export function proTermin(liste: Eintrag[]): Map<string, number[]> {
  const gruppen = new Map<string, Eintrag[]>()
  for (const e of liste) {
    const id = ereignisId(e.datum, e.termin)
    const g = gruppen.get(id)
    if (g) g.push(e)
    else gruppen.set(id, [e])
  }
  return new Map(
    [...gruppen].map(([id, g]) => [
      id,
      g.sort((a, b) => a.reihenfolge - b.reihenfolge || a.erstellt_am.localeCompare(b.erstellt_am)).map((e) => e.lied_id),
    ]),
  )
}
