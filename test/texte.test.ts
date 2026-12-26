import { describe, expect, it } from 'vitest'
import { fehlerText, istDoppelt, istNetzfehler, OhneSitzung } from '../src/fehler'
import { ereignisAusId } from '../src/kalender'
import type { Lied } from '../src/lied'
import { terminText } from '../src/teilen'

describe('Liederliste zum Weitergeben', () => {
  const lieder = [
    { kuerzel: 'D', nummer: 47, titel: 'Stille Nacht', dirigent_id: 1, klavierspieler_id: 1 },
    { kuerzel: 'R', nummer: 13, titel: 'Тихая ночь', dirigent_id: null, klavierspieler_id: null },
  ] as Lied[]
  const namen = { dirigent: (l: Lied) => (l.dirigent_id ? 'Anna' : undefined), klavier: (l: Lied) => (l.klavierspieler_id ? 'Ben' : undefined) }

  it('nennt beim Gottesdienst, wer dirigiert und spielt', () => {
    expect(terminText(ereignisAusId('2026-12-27|vm'), lieder, namen)).toBe(
      'So 27.12. · Gottesdienst vormittags\n1. D 47 Stille Nacht (Anna, Klavier: Ben)\n2. R 13 Тихая ночь',
    )
  })
  it('bei der Probe nur die Lieder', () => {
    expect(terminText(ereignisAusId('2026-12-17|pr'), lieder, namen)).toContain('1. D 47 Stille Nacht\n')
  })
})

describe('Fehler', () => {
  it('erkennt fehlende Verbindung in allen Browsern', () => {
    for (const message of ['TypeError: Failed to fetch', 'TypeError: Load failed', 'NetworkError when attempting to fetch resource.', 'signal timed out'])
      expect(fehlerText({ message, code: '' })).toBe('keine Verbindung')
    expect(istNetzfehler(new OhneSitzung())).toBe(true)
  })
  it('nennt andere Fehler beim Namen', () => {
    expect(fehlerText({ message: 'duplicate key', code: '23505' })).toBe('duplicate key')
    expect(istDoppelt({ code: '23505' })).toBe(true)
    expect(fehlerText({ message: 'x', code: '42501' })).toBe('nicht erlaubt')
    expect(fehlerText({ message: 'JWT expired', code: 'PGRST303' })).toMatch(/neu anmelden/)
  })
})
