import { describe, expect, it } from 'vitest'
import { fuersPult, stufenVon } from '../src/themen/folie'
import type { Familie } from '../src/themen/typen'

const f: Familie = {
  id: 'atem',
  name: 'Atem',
  phase: 'Atem',
  grund: {
    id: 'grund', name: 'Lang aus', ziel: 'z', ansage: 'Grundansage', gelingt: ['ruhig'], fehler: 'hastig', korrektur: 'langsamer',
    folie: { titel: 'Lang aus' }, noten: 'X:1\nK:C\nC4|]', notenHinweis: 'auf s', lage: 'ab c',
  },
  stufen: [
    { id: 'zwoelf', name: 'Zwölf Schläge', aenderung: 'Länger.' },
    { id: 'eigen', name: 'Eigenes', aenderung: 'Anders.', ansage: 'Eigene Ansage', gelingt: ['leise'], fehler: 'laut', korrektur: 'leiser', noten: 'X:1\nK:C\nE4|]' },
    { id: 'text', name: 'Nur Text', aenderung: 'Ohne Noten.', folie: { titel: 'Nur Text', text: 's' } },
  ],
}

describe('Angaben beim Leiten', () => {
  it('reiht die Stufen nach der Grundübung', () => {
    expect(stufenVon(f)).toEqual(['atem/grund', 'atem/zwoelf', 'atem/eigen', 'atem/text'])
  })

  it('nimmt aus der Grundübung, was die Stufe nicht nennt, und sagt das bei der Ansage', () => {
    expect(fuersPult(f, 'zwoelf')).toMatchObject({
      aenderung: 'Länger.', ansage: 'Grundansage', ansageVonGrund: true, gelingt: ['ruhig'], fehler: 'hastig', noten: f.grund.noten, notenHinweis: 'auf s', lage: 'ab c',
    })
    expect(fuersPult(f, 'grund')).toMatchObject({ aenderung: undefined, ansage: 'Grundansage', ansageVonGrund: false })
  })

  it('mischt Eigenes nicht mit der Grundübung', () => {
    // Fehler und Korrektur gehören zusammen, Hinweis und Lage zu den Noten
    expect(fuersPult(f, 'eigen')).toMatchObject({ ansage: 'Eigene Ansage', ansageVonGrund: false, fehler: 'laut', korrektur: 'leiser', notenHinweis: undefined, lage: undefined })
    expect(fuersPult(f, 'text')?.noten).toBeUndefined()
    expect(fuersPult(f, 'gibtsnicht')).toBeUndefined()
  })
})
