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

  it('springt am Jahreswechsel nicht auf null', () => {
    const s = statistikVon([z('2026-12-20', 1), z('2026-01-02', 1), z('2026-01-01', 1)], ausIso('2027-01-01'))
    expect(s.anzahl.get(1)).toBe(2) // 1.1.2026 liegt genau ein Jahr zurück und fällt heraus
  })

  it('„zuletzt“ reicht weiter zurück als die Zählung', () => {
    const s = statistikVon([z('2024-05-05', 1)], heute)
    expect(s.anzahl.has(1)).toBe(false)
    expect(s.zuletzt.get(1)).toBe('2024-05-05')
  })
})
