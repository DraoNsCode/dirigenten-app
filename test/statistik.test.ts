import { describe, expect, it } from 'vitest'
import { ausIso } from '../src/kalender'
import { statistikVon } from '../src/statistik'

const z = (datum: string, lied_id: number, termin = 'vm') => ({ datum, lied_id, termin })
const heute = ausIso('2026-12-26')

describe('Statistik', () => {
  it('zählt nur Gottesdienste, keine Proben', () => {
    const s = statistikVon([z('2026-12-17', 1, 'pr'), z('2026-12-20', 1), z('2026-12-20', 1, 'nm')], heute)
    expect(s.anzahl.get(1)).toBe(2)
    expect(s.zuletzt.get(1)).toBe('2026-12-20')
  })

  it('Geplantes ist noch nicht gesungen', () => {
    const s = statistikVon([z('2027-01-03', 1), z('2026-12-27', 1), z('2026-12-26', 2, 'ft')], heute)
    expect(s.anzahl.has(1)).toBe(false)
    expect(s.zuletzt.has(1)).toBe(false)
    expect(s.geplant.get(1)).toBe('2026-12-27')
    // heute zählt als gesungen
    expect(s.zuletzt.get(2)).toBe('2026-12-26')
  })

  it('zählt das laufende Quartal und die beiden davor', () => {
    const s = statistikVon([z('2026-03-31', 1), z('2026-04-01', 1), z('2026-09-30', 1), z('2026-10-01', 1), z('2026-12-26', 1)], heute)
    expect(s.quartale.map((q) => q.name)).toEqual(['Apr–Juni', 'Juli–Sept', 'Okt–Dez'])
    expect(s.anzahl.get(1)).toBe(4) // der 31.3. liegt vor dem ältesten Quartal
    expect(s.jeQuartal.get(1)).toEqual([1, 1, 2])
  })

  it('wirft zum neuen Quartal nur das älteste heraus', () => {
    const eintraege = [z('2026-05-03', 1), z('2026-08-02', 1), z('2026-11-01', 1), z('2026-12-27', 1)]
    expect(statistikVon(eintraege, ausIso('2026-12-31')).anzahl.get(1)).toBe(4)
    const neu = statistikVon(eintraege, ausIso('2027-01-01'))
    expect(neu.quartale.map((q) => `${q.von}/${q.bis}`)).toEqual(['2026-07-01/2026-09-30', '2026-10-01/2026-12-31', '2027-01-01/2027-03-31'])
    expect(neu.anzahl.get(1)).toBe(3)
    expect(neu.jeQuartal.get(1)).toEqual([1, 2, 0])
  })

  it('„zuletzt“ reicht weiter zurück als die Zählung', () => {
    const s = statistikVon([z('2024-05-05', 1)], heute)
    expect(s.anzahl.has(1)).toBe(false)
    expect(s.zuletzt.get(1)).toBe('2024-05-05')
  })
})
