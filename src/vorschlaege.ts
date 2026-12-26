import { ausIso, plusTage, type Ereignis } from './kalender'
import { nachKennung, nachPause, STATUS_RANG, type Lied } from './lied'
import type { Statistik } from './statistik'

// Vorschläge beim Eintragen und Vormerken, solange noch nichts gesucht wird. Reine Rechnung auf den geladenen Daten.

export type Gruppe = { titel: string; lieder: Lied[] }

type Daten = {
  liederListe: Lied[]
  proEreignis: Map<string, number[]>
  statistik: Statistik
}

/** So weit reicht „nächste Gottesdienste“: von der Probe am Donnerstag bis zum übernächsten Sonntag */
const VORAUS_TAGE = 10

export function vorschlaege(ev: Ereignis, { liederListe, proEreignis, statistik }: Daten): Gruppe[] {
  const hier = new Set(proEreignis.get(ev.id) ?? [])
  const frei = liederListe.filter((l) => !hier.has(l.id))
  const laenger: Gruppe = {
    titel: 'Länger nicht gesungen',
    // Was schon für einen kommenden Gottesdienst eingetragen ist, braucht keinen Vorschlag mehr
    lieder: frei.filter((l) => l.status === 'erlernt' && !statistik.geplant.has(l.id)).sort(nachPause(statistik.zuletzt)),
  }
  if (ev.art === 'gd') return [laenger].filter((g) => g.lieder.length)

  const bis = plusTage(ev.datum, VORAUS_TAGE)
  const reihenfolge = [...proEreignis.keys()]
    .filter((id) => {
      const [tag, termin] = id.split('|')
      return termin !== 'pr' && tag >= ev.iso && ausIso(tag) <= bis
    })
    .sort()
    .flatMap((id) => proEreignis.get(id) ?? [])
  const nachId = new Map(frei.map((l) => [l.id, l]))
  return [
    { titel: 'Für die nächsten Gottesdienste', lieder: [...new Set(reihenfolge)].flatMap((id) => nachId.get(id) ?? []) },
    { titel: 'In Arbeit', lieder: frei.filter((l) => l.status === 'in_arbeit').sort(nachKennung) },
    laenger,
  ].filter((g) => g.lieder.length)
}

/** Lieder eines Themas: erlernt vor in Arbeit vor unbekannt, innerhalb davon am längsten nicht gesungen zuerst */
export const zumThema = (thema: number, { liederListe, statistik }: Pick<Daten, 'liederListe' | 'statistik'>) => {
  const pause = nachPause(statistik.zuletzt)
  const rang = (l: Lied) => STATUS_RANG[l.status] ?? 9
  return liederListe.filter((l) => l.kategorie_id === thema).sort((a, b) => rang(a) - rang(b) || pause(a, b))
}
