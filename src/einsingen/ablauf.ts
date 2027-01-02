// Ablauf beim Vorführen: welche Übung gerade dran ist und wie es weitergeht – als reine Funktionen.
// Laptop (Leinwand) und Handy (Pult) halten denselben Stand und schicken ihn einander (verbindung.ts).

export type Stelle = {
  /** Schlüssel „familie/einheit“ in der Reihenfolge der Folien */
  plan: string[]
  /** Stelle im Plan; -1 = Deckfolie vor der ersten Übung, plan.length = Deckfolie nach der letzten */
  pos: number
  /** Was gezeigt wird. Meist plan[pos], nach „Schwerer“ oder „Leichter“ eine andere Stufe derselben Familie. null = Deckfolie */
  einheit: string | null
}

const familieVon = (s: string) => s.slice(0, s.indexOf('/'))

export const anfang = (plan: string[]): Stelle => ({ plan, pos: -1, einheit: null })

export function springe(s: Stelle, pos: number): Stelle {
  const p = Math.max(-1, Math.min(s.plan.length, pos))
  return { plan: s.plan, pos: p, einheit: s.plan[p] ?? null }
}
export const weiter = (s: Stelle) => springe(s, s.pos + 1)
export const zurueck = (s: Stelle) => springe(s, s.pos - 1)

/**
 * Eine Stufe schwerer (1) oder leichter (-1). `stufen` = alle Einheiten der Familie, die Grundübung zuerst.
 * Steht die neue Stufe im Plan direkt daneben, rückt auch die Stelle im Plan dorthin. „Weiter“ zeigt dann nicht noch einmal dasselbe.
 */
export function andereStufe(s: Stelle, stufen: string[], schritt: 1 | -1): Stelle {
  const i = s.einheit === null ? -1 : stufen.indexOf(s.einheit)
  const neu = i < 0 ? undefined : stufen[i + schritt]
  if (neu === undefined) return s
  const familie = familieVon(neu)
  let von = s.pos
  let bis = s.pos
  while (von > 0 && familieVon(s.plan[von - 1]) === familie) von--
  while (bis < s.plan.length - 1 && familieVon(s.plan[bis + 1]) === familie) bis++
  const stelle = s.plan.indexOf(neu)
  return { plan: s.plan, pos: stelle >= von && stelle <= bis ? stelle : s.pos, einheit: neu }
}

// ---------- Abgleich ----------

/** Stand mit Zählnummer. Jede Bedienung erhöht die Nummer; die höhere gilt, bei gleicher entscheidet die Kennung des Geräts. */
export type Fassung = { nr: number; von: string; stelle: Stelle }

export const istNeuer = (a: Fassung, b: Fassung) => a.nr > b.nr || (a.nr === b.nr && a.von > b.von)
