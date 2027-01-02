import { describe, expect, it } from 'vitest'
import { anfang, andereStufe, istNeuer, springe, weiter, zurueck, type Stelle } from '../src/einsingen/ablauf'

const ATEM = ['atem/grund', 'atem/1', 'atem/2', 'atem/3']
const plan = ['atem/grund', 'atem/2', 'takt/grund']
const ort = (s: Stelle) => [s.pos, s.einheit]

describe('Ablauf beim Vorführen', () => {
  it('beginnt und endet mit der Deckfolie', () => {
    let s = anfang(plan)
    expect(ort(s)).toEqual([-1, null])
    expect(ort(zurueck(s))).toEqual([-1, null])
    s = weiter(s)
    expect(ort(s)).toEqual([0, 'atem/grund'])
    s = weiter(weiter(s))
    expect(ort(s)).toEqual([2, 'takt/grund'])
    s = weiter(weiter(s))
    expect(ort(s)).toEqual([3, null])
    expect(ort(zurueck(s))).toEqual([2, 'takt/grund'])
  })

  it('wechselt die Stufe, auch zu einer, die nicht im Plan steht', () => {
    let s = springe(anfang(plan), 0)
    s = andereStufe(s, ATEM, 1)
    expect(ort(s)).toEqual([0, 'atem/1'])
    expect(ort(weiter(s))).toEqual([1, 'atem/2'])
    // Stufe 2 steht als Nächstes im Plan: Die Stelle rückt mit, „Weiter“ wiederholt sie nicht
    s = andereStufe(s, ATEM, 1)
    expect(ort(s)).toEqual([1, 'atem/2'])
    s = andereStufe(s, ATEM, 1)
    expect(ort(s)).toEqual([1, 'atem/3'])
    expect(andereStufe(s, ATEM, 1)).toBe(s)
    expect(ort(weiter(s))).toEqual([2, 'takt/grund'])
  })

  it('springt beim Stufenwechsel nicht zu einer späteren Stelle derselben Familie', () => {
    const s = andereStufe(springe(anfang(['atem/grund', 'takt/grund', 'atem/1']), 0), ATEM, 1)
    expect(ort(s)).toEqual([0, 'atem/1'])
    expect(ort(weiter(s))).toEqual([1, 'takt/grund'])
  })

  it('lässt auf der Deckfolie keine Stufe wechseln', () => {
    const s = anfang(plan)
    expect(andereStufe(s, ATEM, 1)).toBe(s)
  })

  it('beide Geräte einigen sich auf denselben Stand', () => {
    const a = { nr: 3, von: 'a', stelle: anfang(plan) }
    const b = { nr: 3, von: 'b', stelle: weiter(anfang(plan)) }
    expect(istNeuer(b, a)).toBe(true)
    expect(istNeuer(a, b)).toBe(false)
    expect(istNeuer(a, a)).toBe(false)
    expect(istNeuer({ ...a, nr: 4 }, b)).toBe(true)
  })
})
