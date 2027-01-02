import { heute, iso } from '../kalender'
import { probeAb } from '../themen/plan'

// Eine Probenfolie: der Folientitel, darüber die Phase als Dachzeile, darunter die Noten, eine Textzeile,
// Stichpunkte oder nichts. Was auf der Folie einer Übung steht, legt themen/folie.ts fest.

export type Folie = {
  titel: string
  /** Phase der Übung (für die Dachzeile über dem Titel) */
  phase: string
  inhalt:
    | { art: 'noten'; abc: string }
    | { art: 'text'; text: string }
    | { art: 'liste'; punkte: string[] }
    | { art: 'leer' }
}

/** Datum der nächsten Probe (heute, wenn heute Probe ist) */
export const naechsteProbe = (): Date => probeAb(heute())

/** „Chorprobe 2026-11-19.pdf“ – nach der Probe benannt, wie Deckfolie und Fußzeile (Daniel, 17.11.2026) */
export const folienDateiname = (probe: Date) => `Chorprobe ${iso(probe)}.pdf`
