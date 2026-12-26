import { describe, expect, it } from 'vitest'
import {
  findeEintrag, mitEintraegen, naechstePosition, ohneEintraege, proTermin, termineZurueck, verschoben, type Eintrag,
} from '../src/eintraege'

const VM = { iso: '2026-12-27', termin: 'vm' }
const NM = { iso: '2026-12-27', termin: 'nm' }
const e = (s: typeof VM, lied_id: number, reihenfolge: number): Eintrag => ({
  datum: s.iso, termin: s.termin, lied_id, reihenfolge, erstellt_am: `2026-12-26T10:00:0${reihenfolge}Z`,
})
const start = [e(VM, 1, 0), e(VM, 2, 1), e(VM, 3, 2), e(NM, 4, 0)]
const lieder = (l: Eintrag[], s: typeof VM) => proTermin(l).get(`${s.iso}|${s.termin}`) ?? []

describe('Einträge', () => {
  it('ergänzt nur, was fehlt, und hängt hinten an', () => {
    const p = naechstePosition(start, VM)
    expect(p).toBe(3)
    expect(naechstePosition([], VM)).toBe(0)
    expect(lieder(mitEintraegen(start, [e(VM, 1, 9), e(VM, 9, p)]), VM)).toEqual([1, 2, 3, 9])
  })

  it('entfernt und stellt an der alten Stelle wieder her', () => {
    const alt = findeEintrag(start, VM, 2)!
    const ohne = ohneEintraege(start, VM, [2])
    expect(lieder(ohne, VM)).toEqual([1, 3])
    expect(lieder(mitEintraegen(ohne, [alt]), VM)).toEqual([1, 2, 3])
  })

  it('sortiert innerhalb eines Termins um', () => {
    expect(lieder(verschoben(start, 3, VM, VM, [3, 1, 2]), VM)).toEqual([3, 1, 2])
  })

  it('verschiebt in einen anderen Termin und nimmt genau das zurück', () => {
    const neu = verschoben(start, 2, VM, NM, [2, 4])
    expect(lieder(neu, VM)).toEqual([1, 3])
    expect(lieder(neu, NM)).toEqual([2, 4])
    // inzwischen kam an anderer Stelle etwas dazu: Das bleibt beim Zurücknehmen stehen
    const FT = { iso: '2026-12-31', termin: 'ft' }
    const zurueck = termineZurueck([...neu, e(FT, 7, 0)], start, [VM, NM])
    expect(lieder(zurueck, VM)).toEqual([1, 2, 3])
    expect(lieder(zurueck, NM)).toEqual([4])
    expect(lieder(zurueck, FT)).toEqual([7])
  })
})
