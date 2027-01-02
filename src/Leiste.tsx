import { Folien, Kalender, MenueSymbol, Noten, Stimmgabel } from './symbole'

// 'sammlung' ist die bisherige Übungssammlung: kein eigener Reiter in der Leiste, erreichbar über das Menü (übergangsweise)
export type Reiter = 'woche' | 'lieder' | 'uebungen' | 'folien' | 'menue' | 'sammlung'

// Reiter „Übungen“ zum Lesen, Reiter „Folien“ zum schnellen Auswählen und Exportieren (Daniel, 18.11.2026;
// löst den einen Reiter „Übungen“ für Lesen und Auswählen vom selben Tag ab). Symbol „Übungen“: Stimmgabel (Daniel).
// Seit 02.01.2027 heißt der zweite „Einsingen“, weil dort der Plan der Probe steht (Name und Symbol: Claudes Vorschlag).
const REITER: { id: Reiter; text: string; Symbol: typeof Kalender }[] = [
  { id: 'woche', text: 'Wochenplan', Symbol: Kalender },
  { id: 'lieder', text: 'Lieder', Symbol: Noten },
  { id: 'uebungen', text: 'Übungen', Symbol: Stimmgabel },
  { id: 'folien', text: 'Einsingen', Symbol: Folien },
  { id: 'menue', text: 'Menü', Symbol: MenueSymbol },
]

export default function Leiste({
  aktiv,
  onWechsel,
  seitlich,
}: {
  aktiv: Reiter
  onWechsel: (r: Reiter) => void
  seitlich?: boolean
}) {
  return (
    <nav className={seitlich ? 'tabs seite' : 'tabs'} aria-label="Hauptnavigation">
      {seitlich && (
        <div className="tabs-marke" aria-hidden="true">
          Dirigenten-App
        </div>
      )}
      {REITER.map(({ id, text, Symbol }) => (
        <button
          key={id}
          type="button"
          className="tab"
          aria-current={aktiv === id || (aktiv === 'sammlung' && id === 'menue') ? 'page' : undefined}
          onClick={() => onWechsel(id)}
        >
          <Symbol />
          <span>{text}</span>
        </button>
      ))}
    </nav>
  )
}
