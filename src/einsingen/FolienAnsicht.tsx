import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useNotenzoom } from '../notenzoom'
import { pdfOeffnen } from '../pdf'
import { Kreuz } from '../symbole'

// Folienansicht fürs Handy: zeigt das exportierte PDF in der App, eine Folie unter der anderen.
// iPhone-Web-Apps auf dem Home-Bildschirm öffnen erzeugte Dateien über Links oft nicht; deshalb zeichnet
// pdf.js die Seiten hier selbst (siehe pdf.ts).
// Daniel, 11.11.2026: Weg A, keine Ablage in Supabase.

type Stand = { art: 'laedt' } | { art: 'bereit'; n: number } | { art: 'fehler'; text: string }

export default function FolienAnsicht({ datei, titel, onSchliessen }: { datei: Blob; titel: string; onSchliessen: () => void }) {
  const [stand, setStand] = useState<Stand>({ art: 'laedt' })
  const rolle = useRef<HTMLDivElement>(null)
  const seiten = useRef<HTMLDivElement>(null)
  const { zoom, zweiterTipp, nachGeste } = useNotenzoom(rolle, () => rolle.current && seiten.current && { rolle: rolle.current, inhalt: seiten.current })

  // Seiten zeichnen: so breit, dass sie auch quer gehalten scharf bleiben
  useEffect(() => {
    let aktiv = true
    let schliessen = () => {}
    ;(async () => {
      try {
        const offen = await pdfOeffnen(await datei.arrayBuffer())
        if (!aktiv) return offen.schliessen()
        schliessen = offen.schliessen
        const { pdf } = offen
        setStand({ art: 'bereit', n: pdf.numPages })
        const ziel = seiten.current
        if (!ziel) return
        ziel.replaceChildren()
        const pixel = Math.min(2400, Math.round(Math.max(window.innerWidth, window.innerHeight) * (window.devicePixelRatio || 1)))
        for (let i = 1; i <= pdf.numPages && aktiv; i++) {
          const seite = await pdf.getPage(i)
          const viewport = seite.getViewport({ scale: pixel / seite.getViewport({ scale: 1 }).width })
          const canvas = document.createElement('canvas')
          canvas.width = Math.round(viewport.width)
          canvas.height = Math.round(viewport.height)
          canvas.className = 'folie-seite'
          canvas.setAttribute('role', 'img')
          canvas.setAttribute('aria-label', `Folie ${i} von ${pdf.numPages}`)
          ziel.append(canvas)
          await seite.render({ canvas, viewport }).promise
        }
      } catch (err) {
        if (aktiv) setStand({ art: 'fehler', text: err instanceof Error ? err.message : String(err) })
      }
    })()
    return () => {
      aktiv = false
      schliessen()
    }
  }, [datei])

  // Escape schließt (Tastatur am Tablet oder PC)
  useEffect(() => {
    const taste = (e: KeyboardEvent) => e.key === 'Escape' && onSchliessen()
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [onSchliessen])

  return createPortal(
    <div className="folien-ansicht" role="dialog" aria-modal="true" aria-label={titel}>
      <div className="folien-kopf">
        <span className="folien-titel">
          {titel}
          {stand.art === 'bereit' && <span className="folien-zahl">{stand.n === 1 ? '1 Folie' : `${stand.n} Folien`}</span>}
        </span>
        <button type="button" className="folien-schliessen" onClick={onSchliessen}>
          <Kreuz size={18} />
          Schließen
        </button>
      </div>
      {stand.art === 'laedt' && <p className="folien-hinweis">Folien werden geöffnet …</p>}
      {stand.art === 'fehler' && <p className="folien-hinweis">Die Folien konnten nicht angezeigt werden: {stand.text}</p>}
      <div
        className={'folien-seiten' + (zoom > 1 ? ' gross' : '')}
        ref={rolle}
        style={{ '--zoom': zoom } as CSSProperties}
        onClick={(e) => !nachGeste() && zweiterTipp({ x: e.clientX, y: e.clientY })}
      >
        <div className="folien-blaetter" ref={seiten} />
      </div>
    </div>,
    document.body,
  )
}
