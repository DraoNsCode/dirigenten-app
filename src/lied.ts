import type { Zeile } from './datenbank.types'

// Reine Hilfen rund um Lieder: Kennung, Status, Reihenfolge und Suche. Ohne React und ohne Datenbank, damit sie sich testen lassen.

export type Lied = Zeile<'lieder'>

export const kennung = (l: Pick<Lied, 'kuerzel' | 'nummer'>) => `${l.kuerzel} ${l.nummer}`

export const STATUS_TEXT: Record<string, string> = {
  unbekannt: 'unbekannt',
  in_arbeit: 'in Arbeit',
  erlernt: 'erlernt',
}

/** Reihenfolge für Sortierungen: erlernt vor in Arbeit vor unbekannt */
export const STATUS_RANG: Record<string, number> = { erlernt: 0, in_arbeit: 1, unbekannt: 2 }

/** Rang bei der Auswahl für einen Gottesdienst: eintragbar (erlernt, diese Woche noch in keinem Gottesdienst)
 *  → schon in diesem Gottesdienst → in einem anderen Gottesdienst dieser Woche → in Arbeit → unbekannt */
export function gottesdienstRang(l: Pick<Lied, 'status'>, imTermin: boolean, inDerWoche: boolean) {
  if (imTermin) return 1
  if (inDerWoche) return 2
  if (l.status === 'erlernt') return 0
  return 2 + (STATUS_RANG[l.status] ?? 8)
}

/** Nach Kennung sortieren: D, R, dann ZD, ZR (außerhalb des Liederbuchs), jeweils nach Nummer */
export const nachKennung = (a: Pick<Lied, 'kuerzel' | 'nummer'>, b: Pick<Lied, 'kuerzel' | 'nummer'>) =>
  a.kuerzel.localeCompare(b.kuerzel) || a.nummer - b.nummer

/** Suchtext vereinheitlichen: Kleinbuchstaben, ohne Akzente und Umlautpunkte, ß wie ss, Satzzeichen wie Leerzeichen */
export const normal = (s: string) =>
  s
    .toLocaleLowerCase('de')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[’'`´]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Wie gut ein Titel passt: 0 = beginnt mit der Eingabe, 1 = jedes Wort beginnt so, 2 = kommt darin vor, -1 = gar nicht */
function titelRang(titel: string, eingabe: string, woerter: string[]): number {
  if (titel.startsWith(eingabe)) return 0
  if (!woerter.every((w) => titel.includes(w))) return -1
  const anfaenge = titel.split(' ')
  return woerter.every((w) => anfaenge.some((a) => a.startsWith(w))) ? 1 : 2
}

/** Lieder nach Kennung („D 74“, „74“, „r13“, „R“) oder nach Wörtern des Titels in beliebiger Reihenfolge suchen */
export function sucheLieder<T extends Pick<Lied, 'kuerzel' | 'nummer' | 'titel'>>(liste: T[], eingabe: string, max = Infinity): T[] {
  const q = normal(eingabe)
  if (!q) return []
  const kuerzel = new Set(liste.map((l) => normal(l.kuerzel)))
  const m = q.match(/^([^\d\s]*)\s*(\d*)$/)
  const istKennung = m && (m[2] !== '' || kuerzel.has(m[1])) && (m[1] === '' || kuerzel.has(m[1]))
  if (istKennung) {
    const [, k, n] = m
    return liste
      .filter((l) => (!k || normal(l.kuerzel) === k) && (!n || String(l.nummer).startsWith(n)))
      .sort((a, b) => Number(String(b.nummer) === n) - Number(String(a.nummer) === n) || nachKennung(a, b))
      .slice(0, max)
  }
  const woerter = q.split(' ')
  return liste
    .map((l) => ({ l, rang: titelRang(normal(l.titel), q, woerter) }))
    .filter((x) => x.rang >= 0)
    .sort((a, b) => a.rang - b.rang)
    .slice(0, max)
    .map((x) => x.l)
}

/** Am längsten nicht gesungen zuerst; nie gesungene ganz vorn, bei Gleichstand nach Kennung */
export const nachPause = (zuletzt: Map<number, string>) => (a: Lied, b: Lied) =>
  (zuletzt.get(a.id) ?? '').localeCompare(zuletzt.get(b.id) ?? '') || nachKennung(a, b)
