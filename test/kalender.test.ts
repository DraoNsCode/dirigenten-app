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
  tagWort,
  terminKurz,
  terminName,
  wochenAbstand,
  wochenMonat,
  wochenplan,
  wochenTitel,
  wochenWort,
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

  it('nennt Termine so, wie man sie ausspricht', () => {
    expect(ereignisseAm(ausIso('2026-11-29')).map(terminName)).toEqual(['Sonntag vormittags', 'Sonntag nachmittags'])
    expect(ereignisseAm(ausIso('2026-12-24')).map(terminName)).toEqual(['Heiligabend'])
    const bezug = ausIso('2026-12-26')
    expect(['2026-12-26', '2026-12-27', '2026-12-31'].map((t) => tagWort(ausIso(t), bezug))).toEqual(['Heute', 'Morgen', 'Donnerstag'])
    expect([0, 1, -1, 3, -2].map(wochenWort)).toEqual(['Diese Woche', 'Nächste Woche', 'Letzte Woche', 'In 3 Wochen', 'Vor 2 Wochen'])
  })

  it('stellt auf die Bühne, was als Nächstes dran ist', () => {
    const montag = ausIso('2026-11-23')
    const plan = (jetzt: string) => {
      const { dran, kommt, war } = wochenplan(montag, new Date(jetzt))
      return [dran?.id ?? null, kommt.map((e) => e.id), war.map((e) => e.id)]
    }
    const [probe, vm, nm] = ereignisseDerWoche(montag).map((e) => e.id)
    expect(plan('2026-11-24T10:00')).toEqual([probe, [vm, nm], []])
    expect(plan('2026-11-26T23:00')).toEqual([probe, [vm, nm], []])
    expect(plan('2026-11-28T10:00')).toEqual([vm, [nm], [probe]])
    expect(plan('2026-11-29T09:00')).toEqual([vm, [nm], [probe]])
    // Nachmittags ist der zweite Gottesdienst dran; der vom Vormittag bleibt offen auf dem Blatt
    expect(plan('2026-11-29T14:00')).toEqual([nm, [vm], [probe]])
    // Eine andere Woche steht vollständig da
    expect(plan('2026-12-02T10:00')).toEqual([null, [probe, vm, nm], []])
  })
})
