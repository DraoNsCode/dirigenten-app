import { useEffect } from 'react'

// Zoom gibt es nur, wo Noten den Bildschirm füllen (Notenmappe, Folienansicht). Überall sonst vergrößern weder zwei Finger
// noch Doppeltippen die App (Daniel, 29.12.2026). Dafür greifen drei Dinge ineinander: der Viewport (index.html), „touch-action“
// (styles.css, dort über data-zoom) und „gesturestart“ für Safari, das das Verbot im Viewport übergeht.

const wurzel = document.documentElement
const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
const GESPERRT = viewport?.content ?? ''
const FREI = GESPERRT.replace(/\s*(maximum-scale|user-scalable)=[^,]*,/g, '')

const vergroessert = () => (window.visualViewport?.scale ?? 1) > 1.01
let offen = 0

/**
 * Sperrt wieder, sobald nichts mehr vergrößert ist. Meist stellt schon der Viewport die normale Größe her; wo nicht,
 * bleiben zwei Finger erlaubt, bis man selbst verkleinert hat – sonst säße man in der vergrößerten App fest.
 */
function sperren() {
  if (!offen && !vergroessert()) delete wurzel.dataset.zoom
}

export function zoomVerwalten() {
  document.addEventListener('gesturestart', (e) => {
    if (!('zoom' in wurzel.dataset)) e.preventDefault()
  })
  window.visualViewport?.addEventListener('resize', sperren)
}

/** Erlaubt das Vergrößern mit zwei Fingern, solange die Ansicht offen ist */
export function useZoom() {
  useEffect(() => {
    offen++
    wurzel.dataset.zoom = ''
    if (viewport) viewport.content = FREI
    return () => {
      offen--
      if (offen) return
      if (viewport) viewport.content = GESPERRT
      sperren()
    }
  }, [])
}
