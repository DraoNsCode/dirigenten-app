import { ausIso, ereignisseAm, iso, plusTage } from '../kalender'

// Einsingen je Probe: welche Übungen in welcher Reihenfolge, eine Liste je Probentag – als reine Funktionen.
// Gespeichert wird in der Datenbank (Tabelle „einsingen“), damit alle Dirigenten denselben Plan sehen.

/** einheiten: Schlüssel „familie/einheit“ in der Reihenfolge der Folien */
export type Plan = { datum: string; einheiten: string[] }

export type PlanStand = {
  einheiten: string[]
  /** Für diese Probe ist etwas gespeichert (auch: geleert) */
  gespeichert: boolean
  /** Noch nichts gespeichert: Die Übungen stammen aus dem Plan dieses Tages */
  vom: string | null
}

const istProbe = (d: Date) => ereignisseAm(d).some((e) => e.art === 'pr')

/** Nächster Probentag ab `ab` (richtung 1, einschließlich `ab`) oder davor (richtung -1, ohne `ab`) */
export function probeAb(ab: Date, richtung: 1 | -1 = 1): Date {
  for (let i = richtung === 1 ? 0 : 1; i < 90; i++) {
    const d = plusTage(ab, i * richtung)
    if (istProbe(d)) return d
  }
  return ab
}

/** Die Probe davor oder danach */
export const probeNeben = (datum: string, richtung: 1 | -1): string =>
  iso(probeAb(richtung === 1 ? plusTage(ausIso(datum), 1) : ausIso(datum), richtung))

/**
 * Was für eine Probe gilt. Ist noch nichts gespeichert, beginnt der Plan mit den Übungen vom letzten Mal; gespeichert wird er mit
 * der ersten Änderung oder beim Vorführen. Für vergangene Proben ohne Plan wird nichts vermutet.
 */
export function planFuer(plaene: Plan[], datum: string, heute: string): PlanStand {
  const da = plaene.find((p) => p.datum === datum)
  if (da) return { einheiten: da.einheiten, gespeichert: true, vom: null }
  if (datum < heute) return { einheiten: [], gespeichert: false, vom: null }
  let letzter: Plan | undefined
  for (const p of plaene) if (p.datum < datum && p.einheiten.length && (!letzter || p.datum > letzter.datum)) letzter = p
  return { einheiten: letzter?.einheiten ?? [], gespeichert: false, vom: letzter?.datum ?? null }
}

export type Zuletzt = { datum: string; einheiten: string[] }

/** Wann jede Familie vor der Probe `vor` zuletzt dran war und mit welchen Stufen. Kommende Proben zählen nicht. */
export function zuletztJe(plaene: Plan[], vor: string, heute: string): Map<string, Zuletzt> {
  const r = new Map<string, Zuletzt>()
  for (const p of plaene) {
    if (p.datum >= vor || p.datum > heute) continue
    for (const s of p.einheiten) {
      const i = s.indexOf('/')
      const familie = s.slice(0, i)
      const einheit = s.slice(i + 1)
      const da = r.get(familie)
      if (!da || da.datum < p.datum) r.set(familie, { datum: p.datum, einheiten: [einheit] })
      else if (da.datum === p.datum) da.einheiten.push(einheit)
    }
  }
  return r
}

/** Eine Übung an ihren Platz in der Liste setzen (Phase, Familie, Grundübung vor den Stufen) oder herausnehmen */
export function umgeschaltet(liste: string[], schluessel: string, rang: Map<string, number>): string[] {
  if (liste.includes(schluessel)) return liste.filter((x) => x !== schluessel)
  const r = rang.get(schluessel) ?? Infinity
  const platz = liste.findIndex((x) => (rang.get(x) ?? Infinity) > r)
  return platz < 0 ? [...liste, schluessel] : [...liste.slice(0, platz), schluessel, ...liste.slice(platz)]
}

/** Neue Reihenfolge; was darin fehlt, bleibt hinten stehen */
export function geordnet(liste: string[], reihenfolge: string[]): string[] {
  const neu = reihenfolge.filter((s) => liste.includes(s))
  return [...neu, ...liste.filter((s) => !neu.includes(s))]
}

export const mitPlan = (plaene: Plan[], neu: Plan): Plan[] => [...plaene.filter((p) => p.datum !== neu.datum), neu]
