import { describe, expect, it } from 'vitest'
import { ausschnitt, einrasten, GROESSTER, nachgeben } from '../src/notenzoom'

describe('Zoom der Noten', () => {
  it('bleibt in den Grenzen und rastet beim ganzen Blatt ein', () => {
    expect(einrasten(0.4)).toBe(1)
    expect(einrasten(1.04)).toBe(1)
    expect(einrasten(1.8)).toBe(1.8)
    expect(einrasten(9)).toBe(GROESSTER)
  })
  it('gibt über die Grenzen hinaus nur wenig nach', () => {
    expect(nachgeben(2)).toBe(2)
    expect(nachgeben(0.5)).toBeCloseTo(0.825)
    expect(nachgeben(5)).toBeCloseTo(4.2)
  })
})

describe('Ausschnitt zum scharfen Nachzeichnen', () => {
  const fenster = { links: 0, oben: 50, breite: 400, hoehe: 800 }
  it('enthält alles Sichtbare und bleibt auf der Seite', () => {
    const a = ausschnitt({ links: -300, oben: -200, breite: 1200, hoehe: 1700 }, fenster, 1e9)!
    expect(a.links).toBeLessThanOrEqual(300)
    expect(a.oben).toBeLessThanOrEqual(250)
    expect(a.links + a.breite).toBeGreaterThanOrEqual(700)
    expect(a.oben + a.hoehe).toBeGreaterThanOrEqual(1050)
    const ecke = ausschnitt({ links: 0, oben: 50, breite: 1200, hoehe: 1700 }, fenster, 1e9)!
    expect([ecke.links, ecke.oben]).toEqual([0, 0])
  })
  it('wird ohne freien Speicher nicht größer als das Sichtbare', () => {
    expect(ausschnitt({ links: -300, oben: -200, breite: 1200, hoehe: 1700 }, fenster, 1)).toEqual({ links: 300, oben: 250, breite: 400, hoehe: 800 })
  })
  it('gibt es nicht, wenn die Seite nicht zu sehen ist', () => {
    expect(ausschnitt({ links: 500, oben: 50, breite: 400, hoehe: 600 }, fenster, 1e9)).toBeNull()
  })
})
