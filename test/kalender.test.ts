import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ausIso,
  ereignisAusId,
  ereignisseAm,
  ereignisseDerWoche,
  ereignisTitel,
  iso,
  kalenderwoche,
  montagVon,
  ostersonntag,
  terminKurz,
  wochenAbstand,
  wochenMonat,
  wochenTitel,
  zeitpunkt,
} from '../src/kalender'

const namen = (s: string) => ereignisseAm(ausIso(s)).map((e) => e.name)

afterEach(() => vi.useRealTimers())

describe('Kalender', () => {
  it('kennt Ostern', () => {
    expect([2024, 2025, 2026, 2027, 2038].map((j) => iso(ostersonntag(j)))).toEqual([
      '2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2038-04-25',
    ])
  })

  it('Probe am Donnerstag, zwei Gottesdienste am Sonntag', () => {
    expect(ereignisseDerWoche(ausIso('2026-11-09')).map((e) => e.id)).toEqual(['2026-11-12|pr', '2026-11-15|vm', '2026-11-15|nm'])
  })

  it('Feiertag ersetzt Probe und Sonntag', () => {
    expect(namen('2026-12-24')).toEqual(['Heiligabend']) // Donnerstag
    expect(namen('2027-05-06')).toEqual(['Christi Himmelfahrt']) // immer Donnerstag
    expect(namen('2027-12-26')).toEqual(['2. Weihnachtstag']) // Sonntag
  })

  it('besondere Sonntage behalten ihre zwei Gottesdienste', () => {
    expect(namen('2027-03-28')).toEqual(['Ostersonntag vormittags', 'Ostersonntag nachmittags'])
  })

  it('liest auch Einträge, die nicht mehr zum Kalender passen', () => {
    expect(ereignisAusId('2026-11-11|pr')).toMatchObject({ art: 'pr', name: 'Probe', iso: '2026-11-11' })
  })

  it('beschriftet Termine und Wochen', () => {
    const [probe, vm] = ereignisseDerWoche(ausIso('2026-11-09'))
    expect(ereignisTitel(probe)).toBe('Do 12.11. · Probe')
    expect(terminKurz(vm)).toBe('So vormittags')
    expect(wochenTitel(ausIso('2026-12-28'))).toBe('Woche 28. Dezember – 3. Januar')
  })

  it('zählt Kalenderwochen über den Jahreswechsel und die Zeitumstellung', () => {
    expect(kalenderwoche(ausIso('2026-12-31'))).toBe(53)
    expect(kalenderwoche(ausIso('2027-01-04'))).toBe(1)
    expect(wochenAbstand(ausIso('2027-01-03'), ausIso('2026-12-26'))).toBe(1)
    expect(wochenAbstand(ausIso('2026-10-26'), ausIso('2026-10-25'))).toBe(1)
    expect(wochenAbstand(ausIso('2026-03-22'), ausIso('2026-03-30'))).toBe(-2)
    expect(iso(montagVon(ausIso('2026-12-27')))).toBe('2026-12-21')
    expect(wochenMonat(ausIso('2026-12-28'))).toMatchObject({ monat: 11, jahr: 2026 })
  })

  it('nennt Zeitpunkte kurz', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 26, 18, 0) })
    expect(zeitpunkt(new Date(2026, 11, 26, 9, 5).getTime())).toBe('heute, 9:05')
    expect(zeitpunkt(new Date(2025, 11, 24, 17, 30).getTime())).toBe('24.12.2025, 17:30')
  })
})
