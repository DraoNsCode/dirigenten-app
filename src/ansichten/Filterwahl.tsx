import { Runter } from '../symbole'

/** Auswahlmenü als Chip; `alle` heißt: kein Filter */
export default function Filterwahl({
  name,
  wert,
  optionen,
  onWahl,
}: {
  name: string
  wert: string
  optionen: [string, string][]
  onWahl: (w: string) => void
}) {
  const aktiv = wert !== 'alle'
  const text = aktiv ? optionen.find(([k]) => k === wert)?.[1] ?? name : name
  return (
    <label className={'chip' + (aktiv ? ' on' : '')}>
      <span className="chiptext">{text}</span>
      <Runter />
      <select aria-label={name} value={wert} onChange={(ev) => onWahl(ev.target.value)}>
        {optionen.map(([k, t]) => (
          <option key={k} value={k}>
            {k === 'alle' ? `${name}: alle` : t}
          </option>
        ))}
      </select>
    </label>
  )
}
