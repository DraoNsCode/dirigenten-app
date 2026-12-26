import { useState } from 'react'
import { useDaten } from './daten'
import { aktualisieren, useNeueFassung } from './fassung'
import { zeitpunkt } from './kalender'

/** Schmales Band über der App: ohne Verbindung (mit dem Stand der gezeigten Daten) oder neue Fassung der App */
export default function Zustand() {
  const { stand, offline, geladenUm, neuLaden } = useDaten()
  const neueFassung = useNeueFassung()
  const [versucht, setVersucht] = useState(false)

  if (offline && stand.art === 'bereit') {
    return (
      <div className="band" role="status">
        <span>Ohne Verbindung{geladenUm ? ` · Stand ${zeitpunkt(geladenUm)}` : ''}</span>
        <button
          type="button"
          disabled={versucht}
          onClick={async () => {
            setVersucht(true)
            await neuLaden()
            setVersucht(false)
          }}
        >
          {versucht ? 'Versucht …' : 'Erneut versuchen'}
        </button>
      </div>
    )
  }
  if (neueFassung) {
    return (
      <div className="band" role="status">
        <span>Neue Fassung der App</span>
        <button type="button" onClick={aktualisieren}>
          Aktualisieren
        </button>
      </div>
    )
  }
  return null
}
