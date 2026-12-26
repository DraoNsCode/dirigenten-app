import type { HinweisArt } from '../daten'

/** Arten der Hinweise zu einem Lied, in der Reihenfolge der Auswahl */
export const ARTEN: [HinweisArt, string][] = [
  ['notiz', 'Notiz'],
  ['problem', 'Problem'],
  ['uebeansatz', 'Übeansatz'],
]
export const ART_TEXT: Record<string, string> = Object.fromEntries(ARTEN)
export const ART_KLASSE: Record<string, string> = { notiz: 'notiz', problem: 'problem', uebeansatz: 'uebe' }
