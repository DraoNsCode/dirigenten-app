import { iso } from './kalender'

// Wie oft und wann ein Lied gesungen wurde – berechnet aus den Einträgen der Gottesdienste (Proben zählen nicht).
// - Gesungen ist ein Lied erst, wenn der Tag da ist. Was für einen späteren Gottesdienst eingetragen ist, ist geplant
//   und steht getrennt; sonst hieße es schon am Donnerstag „zuletzt gesungen am Sonntag“.
// - Gezählt werden die letzten zwölf Monate, nicht das Kalenderjahr. Sonst stünde jedes Lied am 1. Januar wieder bei 0,
//   und die Sortierung nach Häufigkeit wäre wochenlang ohne Aussage.

type Zeile = { datum: string; termin: string; lied_id: number }

export type Statistik = {
  /** wie oft in den letzten zwölf Monaten gesungen, heute eingeschlossen */
  anzahl: Map<number, number>
  /** letzter Tag (JJJJ-MM-TT), an dem das Lied gesungen wurde, heute eingeschlossen */
  zuletzt: Map<number, string>
  /** nächster Tag nach heute, für den das Lied eingetragen ist */
  geplant: Map<number, string>
}

export function statistikVon(eintraege: Zeile[], heute: Date): Statistik {
  const tag = iso(heute)
  const vorEinemJahr = iso(new Date(heute.getFullYear() - 1, heute.getMonth(), heute.getDate()))
  const anzahl = new Map<number, number>()
  const zuletzt = new Map<number, string>()
  const geplant = new Map<number, string>()
  for (const { datum, termin, lied_id } of eintraege) {
    if (termin === 'pr') continue
    if (datum > tag) {
      const g = geplant.get(lied_id)
      if (!g || datum < g) geplant.set(lied_id, datum)
      continue
    }
    if (datum > vorEinemJahr) anzahl.set(lied_id, (anzahl.get(lied_id) ?? 0) + 1)
    const z = zuletzt.get(lied_id)
    if (!z || datum > z) zuletzt.set(lied_id, datum)
  }
  return { anzahl, zuletzt, geplant }
}
