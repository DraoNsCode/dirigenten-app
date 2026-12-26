import { describe, expect, it } from 'vitest'
import { gottesdienstRang, nachPause, normal, sucheLieder, type Lied } from '../src/lied'

let id = 0
const l = (kuerzel: string, nummer: number, titel: string) => ({ id: ++id, kuerzel, nummer, titel }) as Lied
const liste = [
  l('D', 7, 'Großer Gott, wir loben dich'),
  l('D', 70, 'Lobe den Herren'),
  l('D', 74, 'Wie groß ist Gott'),
  l('R', 7, 'Великий Бог'),
  l('R', 74, 'Тихая ночь'),
  l('ZD', 1, 'Der Herr ist mein Hirte'),
]
const suche = (q: string) => sucheLieder(liste, q).map((x) => `${x.kuerzel}${x.nummer}`)

describe('Suche', () => {
  it('nach Nummer: die genaue zuerst, dann die beginnenden', () => {
    expect(suche('7')).toEqual(['D7', 'R7', 'D70', 'D74', 'R74'])
    expect(suche('74')).toEqual(['D74', 'R74'])
  })
  it('nach Kennung, egal wie geschrieben', () => {
    for (const q of ['D 74', 'd74', ' D  74 ']) expect(suche(q)).toEqual(['D74'])
    expect(suche('zd')).toEqual(['ZD1'])
    expect(suche('X 7')).toEqual([])
  })
  it('nach Wörtern in beliebiger Reihenfolge, ohne Umlaute, ß und Satzzeichen', () => {
    expect(suche('gott gross')).toEqual(['D7', 'D74'])
    expect(suche('großer gott wir')).toEqual(['D7'])
    expect(suche('herr')).toEqual(['D70', 'ZD1'])
  })
  it('auf Russisch', () => {
    expect(suche('ночь')).toEqual(['R74'])
    expect(suche('великий бог')).toEqual(['R7'])
  })
  it('ohne Eingabe nichts', () => {
    expect(suche('  ')).toEqual([])
  })
  it('vereinheitlicht Text', () => {
    expect(normal('  Süße, „Ruh’“ – é! ')).toBe('susse ruh e')
  })
})

describe('Reihenfolge', () => {
  it('nie gesungen vor lange her vor kürzlich', () => {
    const [a, b, c] = liste
    const zuletzt = new Map([[a.id, '2026-12-20'], [b.id, '2026-11-08']])
    expect([a, b, c].sort(nachPause(zuletzt))).toEqual([c, b, a])
  })
  it('Rang im Gottesdienst', () => {
    const r = (status: string, hier = false, woche = false) => gottesdienstRang({ status } as Lied, hier, woche)
    expect([r('erlernt'), r('erlernt', true), r('erlernt', false, true), r('in_arbeit'), r('unbekannt')]).toEqual([0, 1, 2, 3, 4])
  })
})
