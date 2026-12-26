import { Runter } from '../symbole'

/** Auswahlmenü als Wort; ein goldener Strich zeigt, dass gefiltert wird. `alle` heißt: kein Filter */
export default function Filterwahl({
  name,
  wert,
  optionen,
  gruppen,
  onWahl,
}: {
  name: string
  wert: string
  optionen?: [string, string][]
  /** Optionen in Gruppen; „alle“ steht dann davor */
  gruppen?: { name: string; optionen: [string, string][] }[]
  onWahl: (w: string) => void
}) {
  const aktiv = wert !== 'alle'
  const alle = [...(optionen ?? []), ...(gruppen ?? []).flatMap((g) => g.optionen)]
  const text = aktiv ? alle.find(([k]) => k === wert)?.[1] ?? name : name
  const option = ([k, t]: [string, string]) => (
    <option key={k} value={k}>
      {k === 'alle' ? `${name}: alle` : t}
    </option>
  )
  return (
    <label className={'wort' + (aktiv ? ' on' : '')}>
      <span>{text}</span>
      <Runter />
      <select aria-label={name} value={wert} onChange={(ev) => onWahl(ev.target.value)}>
        {gruppen && <option value="alle">{`${name}: alle`}</option>}
        {optionen?.map(option)}
        {gruppen?.map((g) => (
          <optgroup key={g.name} label={g.name}>
            {g.optionen.map(option)}
          </optgroup>
        ))}
      </select>
    </label>
  )
}

/** Wenige Möglichkeiten nebeneinander: ein Tipp genügt */
export function Woerter({ name, wert, optionen, onWahl }: { name: string; wert: string; optionen: [string, string][]; onWahl: (w: string) => void }) {
  return (
    <div className="woerter" role="group" aria-label={name}>
      {optionen.map(([k, t]) => (
        <button key={k} className="wort" type="button" aria-pressed={wert === k} onClick={() => onWahl(k)}>
          <span>{t}</span>
        </button>
      ))}
    </div>
  )
}
