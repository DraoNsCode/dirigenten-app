import { describe, expect, it } from 'vitest'
import { iso } from '../src/kalender'
import { geordnet, mitPlan, planFuer, probeAb, probeNeben, umgeschaltet, zuletztJe, type Plan } from '../src/themen/plan'

const HEUTE = '2027-01-05'
const plaene: Plan[] = [
  { datum: '2026-12-10', einheiten: ['atem/grund', 'klang/lang'] },
  { datum: '2026-12-17', einheiten: ['atem/grund', 'atem/zwoelf', 'takt/grund'] },
]

describe('Einsingen je Probe', () => {
  it('kennt die Probentage, auch über Feiertage hinweg', () => {
    expect(iso(probeAb(new Date(2027, 0, 2)))).toBe('2027-01-07')
    expect(iso(probeAb(new Date(2027, 0, 7)))).toBe('2027-01-07')
    // 24. und 31.12.2026 sind Donnerstage ohne Probe
    expect(probeNeben('2026-12-17', 1)).toBe('2027-01-07')
    expect(probeNeben('2027-01-07', -1)).toBe('2026-12-17')
  })

  it('beginnt mit den Übungen vom letzten Mal', () => {
    expect(planFuer(plaene, '2027-01-07', HEUTE)).toEqual({ einheiten: plaene[1].einheiten, gespeichert: false, vom: '2026-12-17' })
  })

  it('zeigt Gespeichertes, auch wenn es geleert wurde', () => {
    const mit = mitPlan(plaene, { datum: '2027-01-07', einheiten: [] })
    expect(planFuer(mit, '2027-01-07', HEUTE)).toEqual({ einheiten: [], gespeichert: true, vom: null })
    // Ein geleerter Plan ist kein „letztes Mal“
    expect(planFuer(mit, '2027-01-14', HEUTE).vom).toBe('2026-12-17')
  })

  it('vermutet für vergangene Proben nichts', () => {
    expect(planFuer(plaene, '2026-12-03', HEUTE).einheiten).toEqual([])
    expect(planFuer([plaene[0]], '2026-12-17', HEUTE)).toEqual({ einheiten: [], gespeichert: false, vom: null })
  })

  it('weiß, wann eine Familie zuletzt dran war und mit welchen Stufen', () => {
    const mit = mitPlan(plaene, { datum: '2027-01-07', einheiten: ['klang/grund'] })
    const z = zuletztJe(mit, '2027-01-14', HEUTE)
    expect(z.get('atem')).toEqual({ datum: '2026-12-17', einheiten: ['grund', 'zwoelf'] })
    // Die Probe am 7.1. kommt erst noch
    expect(z.get('klang')).toEqual({ datum: '2026-12-10', einheiten: ['lang'] })
    expect(zuletztJe(mit, '2026-12-17', HEUTE).get('takt')).toBeUndefined()
  })

  it('setzt Neues an seinen Platz in der Liste', () => {
    const rang = new Map(['atem/grund', 'atem/zwoelf', 'klang/grund', 'klang/lang', 'takt/grund'].map((s, i) => [s, i]))
    expect(umgeschaltet(['atem/grund', 'takt/grund'], 'klang/grund', rang)).toEqual(['atem/grund', 'klang/grund', 'takt/grund'])
    expect(umgeschaltet(['atem/grund', 'takt/grund'], 'atem/grund', rang)).toEqual(['takt/grund'])
    expect(geordnet(['a/1', 'b/1', 'c/1'], ['c/1', 'a/1', 'x/1'])).toEqual(['c/1', 'a/1', 'b/1'])
  })
})
