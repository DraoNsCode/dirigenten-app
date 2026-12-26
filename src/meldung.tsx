import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

// Kurze Rückmeldung unten über der Leiste („D 47 eingetragen“), auf Wunsch mit einem Knopf („Rückgängig“).

type Optionen = {
  /** Fehler bleiben länger stehen und werden von Vorleseprogrammen sofort gemeldet */
  fehler?: boolean
  aktion?: { text: string; tun: () => void }
  /** Anzeigedauer in ms, wenn die übliche nicht passt */
  dauer?: number
}
type Zeige = (text: string, optionen?: Optionen) => void

const DAUER = { kurz: 2200, fehler: 6000, aktion: 7000 }

const Kontext = createContext<Zeige>(() => {})

export const useMeldung = () => useContext(Kontext)

export function MeldungProvider({ children }: { children: ReactNode }) {
  const [inhalt, setInhalt] = useState<{ text: string; optionen: Optionen }>({ text: '', optionen: {} })
  const [sichtbar, setSichtbar] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const zeige = useCallback<Zeige>((text, optionen = {}) => {
    setInhalt({ text, optionen })
    setSichtbar(true)
    window.clearTimeout(timer.current)
    const dauer = optionen.dauer ?? (optionen.aktion ? DAUER.aktion : optionen.fehler ? DAUER.fehler : DAUER.kurz)
    timer.current = window.setTimeout(() => setSichtbar(false), dauer)
  }, [])

  const { text, optionen } = inhalt
  return (
    <Kontext.Provider value={zeige}>
      {children}
      <div
        className={'toast' + (sichtbar ? ' show' : '') + (optionen.aktion ? ' mit-aktion' : '')}
        role={optionen.fehler ? 'alert' : 'status'}
        aria-live={optionen.fehler ? 'assertive' : 'polite'}
      >
        <span>{text}</span>
        {optionen.aktion && sichtbar && (
          <button
            type="button"
            onClick={() => {
              setSichtbar(false)
              optionen.aktion?.tun()
            }}
          >
            {optionen.aktion.text}
          </button>
        )}
      </div>
    </Kontext.Provider>
  )
}
