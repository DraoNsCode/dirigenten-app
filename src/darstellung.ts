import { useState } from 'react'

// Hell oder dunkel. Im Menü wählt man „Wie das Gerät“ (Vorgabe), „Hell“ oder „Dunkel“. Die Wahl gilt je Gerät und bleibt auch
// nach dem Abmelden. Am Wurzelelement steht immer, was gerade gilt (data-theme); die Farben dazu stehen in styles.css.

export type Darstellung = 'geraet' | 'hell' | 'dunkel'

const SPEICHER_SCHLUESSEL = 'dirigenten-darstellung'
const geraetDunkel = window.matchMedia('(prefers-color-scheme: dark)')

function gemerkt(): Darstellung {
  try {
    const w = localStorage.getItem(SPEICHER_SCHLUESSEL)
    return w === 'hell' || w === 'dunkel' ? w : 'geraet'
  } catch {
    return 'geraet'
  }
}

let wahl = gemerkt()

function anwenden() {
  const dunkel = wahl === 'geraet' ? geraetDunkel.matches : wahl === 'dunkel'
  document.documentElement.dataset.theme = dunkel ? 'dark' : 'light'
}

/** Vor dem ersten Zeichnen aufrufen, damit nicht erst die falschen Farben aufblitzen */
export function darstellungVerwalten() {
  anwenden()
  // Das Gerät wechselt, etwa abends von selbst. Lag die App dabei im Hintergrund, zieht sie beim Öffnen nach.
  geraetDunkel.addEventListener('change', anwenden)
  document.addEventListener('visibilitychange', anwenden)
}

export function useDarstellung(): [Darstellung, (w: Darstellung) => void] {
  const [an, setAn] = useState(wahl)
  return [
    an,
    (neu) => {
      wahl = neu
      setAn(neu)
      anwenden()
      try {
        if (neu === 'geraet') localStorage.removeItem(SPEICHER_SCHLUESSEL)
        else localStorage.setItem(SPEICHER_SCHLUESSEL, neu)
      } catch {
        // Ohne Speicher gilt die Wahl bis zum Schließen der App
      }
    },
  ]
}
