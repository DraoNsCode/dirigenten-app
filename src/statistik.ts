import { iso } from './kalender'

// Wie oft und wann ein Lied gesungen wurde – berechnet aus den Einträgen der Gottesdienste (Proben zählen nicht).
// - Gesungen ist ein Lied erst, wenn der Tag da ist. Was für einen späteren Gottesdienst eingetragen ist, ist geplant
//   und steht getrennt; sonst hieße es schon am Donnerstag „zuletzt gesungen am Sonntag“.
// - Gezählt werden immer drei Quartale: das laufende und die beiden davor. Beginnt ein neues Quartal, fällt das älteste
//   heraus (Daniel, 26.12.2026). So fängt die Zählung nie wieder bei null an.

type Zeile = { datum: string; termin: string; lied_id: number }

/** So viele Quartale zählen, das laufende eingeschlossen */
export const QUARTALE = 3

export type Quartal = {
  /** erster und letzter Tag, JJJJ-MM-TT */
  von: string
  bis: string
  /** „Okt–Dez“ */
  name: string
  jahr: number
}

const KURZ = ['Jan–März', 'Apr–Juni', 'Juli–Sept', 'Okt–Dez']

/** Die gezählten Quartale, das älteste zuerst, das laufende zuletzt */
export function gezaehlteQuartale(heute: Date): Quartal[] {
  const laufend = Math.floor(heute.getMonth() / 3)
  return Array.from({ length: QUARTALE }, (_, i) => {
    const erster = new Date(heute.getFullYear(), (laufend - (QUARTALE - 1) + i) * 3, 1)
    return {
      von: iso(erster),
      bis: iso(new Date(erster.getFullYear(), erster.getMonth() + 3, 0)),
      name: KURZ[erster.getMonth() / 3],
      jahr: erster.getFullYear(),
    }
  })
}

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

/** „April bis Dezember 2026“, „Juli 2026 bis März 2027“ */
export function zeitraum(quartale: Quartal[]): string {
  const [a, b] = [quartale[0], quartale[quartale.length - 1]]
  const monat = (tag: string) => MONATE[Number(tag.slice(5, 7)) - 1]
  return `${monat(a.von)}${a.jahr === b.jahr ? '' : ` ${a.jahr}`} bis ${monat(b.bis)} ${b.jahr}`
}

export type Statistik = {
  /** die gezählten Quartale, das älteste zuerst */
  quartale: Quartal[]
  /** wie oft in den gezählten Quartalen gesungen, heute eingeschlossen */
  anzahl: Map<number, number>
  /** dasselbe je Quartal, in der Reihenfolge von `quartale` */
  jeQuartal: Map<number, number[]>
  /** letzter Tag (JJJJ-MM-TT), an dem das Lied gesungen wurde, heute eingeschlossen */
  zuletzt: Map<number, string>
  /** nächster Tag nach heute, für den das Lied eingetragen ist */
  geplant: Map<number, string>
}

export function statistikVon(eintraege: Zeile[], heute: Date): Statistik {
  const tag = iso(heute)
  const quartale = gezaehlteQuartale(heute)
  const anzahl = new Map<number, number>()
  const jeQuartal = new Map<number, number[]>()
  const zuletzt = new Map<number, string>()
  const geplant = new Map<number, string>()
  for (const { datum, termin, lied_id } of eintraege) {
    if (termin === 'pr') continue
    if (datum > tag) {
      const g = geplant.get(lied_id)
      if (!g || datum < g) geplant.set(lied_id, datum)
      continue
    }
    const q = quartale.findIndex((x) => datum >= x.von && datum <= x.bis)
    if (q >= 0) {
      anzahl.set(lied_id, (anzahl.get(lied_id) ?? 0) + 1)
      const je = jeQuartal.get(lied_id) ?? quartale.map(() => 0)
      je[q] += 1
      jeQuartal.set(lied_id, je)
    }
    const z = zuletzt.get(lied_id)
    if (!z || datum > z) zuletzt.set(lied_id, datum)
  }
  return { quartale, anzahl, jeQuartal, zuletzt, geplant }
}
