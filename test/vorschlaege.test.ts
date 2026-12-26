import { describe, expect, it } from 'vitest'
import { ausIso, ereignisAusId } from '../src/kalender'
import type { Lied } from '../src/lied'
import { statistikVon } from '../src/statistik'
import { vorschlaege, zumThema } from '../src/vorschlaege'

const l = (id: number, status: string, kategorie_id = 1) => ({ id, kuerzel: 'D', nummer: id, titel: `Lied ${id}`, status, kategorie_id }) as Lied
const liederListe = [l(1, 'erlernt'), l(2, 'erlernt'), l(3, 'in_arbeit', 2), l(4, 'unbekannt'), l(5, 'erlernt', 2), l(6, 'erlernt')]
const proEreignis = new Map([
  ['2026-12-20|vm', [1]],
  ['2027-01-07|pr', [6]],
  ['2027-01-10|vm', [5, 6]],
  ['2027-02-07|vm', [2]],
])
const zeilen = [...proEreignis].flatMap(([id, ids]) => ids.map((lied_id) => ({ datum: id.split('|')[0], termin: id.split('|')[1], lied_id })))
const daten = { liederListe, proEreignis, statistik: statistikVon(zeilen, ausIso('2027-01-06')) }
const gruppen = (ev: string) => vorschlaege(ereignisAusId(ev), daten).map((g) => [g.titel, g.lieder.map((x) => x.id)])

describe('Vorschläge', () => {
  it('Probe: kommende Gottesdienste, in Arbeit, länger nicht gesungen', () => {
    expect(gruppen('2027-01-07|pr')).toEqual([
      ['Für die nächsten Gottesdienste', [5]], // 6 ist schon vorgemerkt, der 7.2. ist zu weit weg
      ['In Arbeit', [3]],
      ['Länger nicht gesungen', [1]], // was schon geplant ist, fehlt
    ])
  })
  it('Gottesdienst: nur erlernte, nicht schon geplante', () => {
    expect(gruppen('2027-01-17|vm')).toEqual([['Länger nicht gesungen', [1]]])
  })
  it('Thema: erlernte zuerst', () => {
    expect(zumThema(2, daten).map((x) => x.id)).toEqual([5, 3])
  })
})
