import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'

// Zoom für bildschirmfüllende Noten (Notenmappe, Folienansicht; Daniel, 29.12.2026). Der Zoom des Browsers ist in der ganzen App
// gesperrt (styles.css, main.tsx): Er vergrößert auch Kopfzeile und Knöpfe und wird unscharf. Hier wächst nur das Blatt.
// - Während der Geste wird das Blatt nur verschoben und gestreckt, das ist flüssig. Danach bekommt es seine neue Größe wirklich,
//   und verschoben wird mit dem normalen Rollen des Geräts, samt Schwung und Anschlag am Rand.
// - Zwei Finger, zweimal tippen, Touchpad oder Strg und Mausrad; mit gedrückter Maustaste verschieben.

type Punkt = { x: number; y: number }
type Rechteck = { links: number; oben: number; breite: number; hoehe: number }

export const GROESSTER = 4
const STUFE = 1.25
const DOPPELT = 2
/** So lange kann ein zweites Tippen folgen (ms) */
export const DOPPELT_ZEIT = 280

const klemme = (x: number, von: number, bis: number) => Math.min(bis, Math.max(von, x))

/** Zoom am Ende einer Geste: in den Grenzen, und fast ganz verkleinert ist ganz verkleinert */
export const einrasten = (zoom: number) => (zoom < 1.06 ? 1 : Math.min(GROESSTER, zoom))

/** Zoom während der Geste: Über die Grenzen hinaus gibt das Blatt nur noch wenig nach */
export const nachgeben = (zoom: number) => (zoom < 1 ? 1 - (1 - zoom) * 0.35 : zoom > GROESSTER ? GROESSTER + (zoom - GROESSTER) * 0.2 : zoom)

/**
 * Der sichtbare Teil einer Seite, ringsum etwas erweitert, damit beim Verschieben nicht gleich nachgezeichnet werden muss.
 * Alles in Bildschirmpunkten ab der Ecke der Seite; höchstens `maxFlaeche` groß. `null`, wenn die Seite nicht zu sehen ist.
 */
export function ausschnitt(seite: Rechteck, fenster: Rechteck, maxFlaeche: number): Rechteck | null {
  const links = Math.max(0, fenster.links - seite.links), oben = Math.max(0, fenster.oben - seite.oben)
  const rechts = Math.min(seite.breite, fenster.links + fenster.breite - seite.links)
  const unten = Math.min(seite.hoehe, fenster.oben + fenster.hoehe - seite.oben)
  const b = rechts - links, h = unten - oben
  if (b < 1 || h < 1) return null
  const rand = klemme(Math.sqrt(maxFlaeche / (b * h)), 1, 1.8) - 1
  const x = Math.floor(Math.max(0, links - (b * rand) / 2)), y = Math.floor(Math.max(0, oben - (h * rand) / 2))
  return {
    links: x,
    oben: y,
    breite: Math.ceil(Math.min(seite.breite, rechts + (b * rand) / 2)) - x,
    hoehe: Math.ceil(Math.min(seite.hoehe, unten + (h * rand) / 2)) - y,
  }
}

/** `rolle` rollt, `inhalt` darin wächst mit dem Zoom */
type Teile = { rolle: HTMLElement; inhalt: HTMLElement }
type Geste = Teile & { rect: DOMRect; gerollt: Punkt; start: Punkt; punkt: Punkt; faktor: number }

const mitte = (t: TouchList): Punkt => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 })
const abstand = (t: TouchList) => Math.max(1, Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY))

/**
 * `flaeche` nimmt die Gesten entgegen, `teile` nennt das gerade sichtbare Blatt. `band` (falls vorhanden) ist die Reihe der Blätter.
 *
 * Wird aus einem Wischen ein Zoom, rollt das Gerät womöglich noch weiter. Das wird herausgerechnet, nicht angehalten: Nimmt man
 * Chrome das laufende Rollen weg (overflow: hidden), meldet es die Finger nicht mehr, und das Blatt bliebe hängen.
 */
export function useNotenzoom(flaeche: RefObject<HTMLElement | null>, teile: () => Teile | null, band?: RefObject<HTMLElement | null>) {
  const [zoom, setZoom] = useState(1)
  const stand = useRef(1)
  const geste = useRef<Geste | null>(null)
  const zuletzt = useRef(0)
  const holen = useRef(teile)
  holen.current = teile

  const beenden = useCallback((genau?: number) => {
    const g = geste.current
    if (!g) return
    geste.current = null
    zuletzt.current = performance.now()
    const neu = genau ?? einrasten(stand.current * g.faktor)
    const vorher = g.inhalt.getBoundingClientRect()
    const stelle = { x: (g.start.x - g.rect.left) / g.rect.width, y: (g.start.y - g.rect.top) / g.rect.height }
    g.inhalt.style.transform = ''
    stand.current = neu
    flushSync(() => setZoom(neu))
    // Die Stelle unter den Fingern bleibt unter den Fingern, soweit das Blatt reicht
    const r = g.inhalt.getBoundingClientRect()
    // Steht die Reihe der Blätter noch schief, rückt sie gleich von selbst gerade
    const schief = band?.current ? g.rolle.getBoundingClientRect().left - band.current.getBoundingClientRect().left : 0
    g.rolle.scrollLeft += r.left - schief + stelle.x * r.width - g.punkt.x
    g.rolle.scrollTop += r.top + stelle.y * r.height - g.punkt.y
    gleiten(g.inhalt, vorher)
  }, [])

  const rollstand = (rolle: HTMLElement): Punkt => ({ x: rolle.scrollLeft + (band?.current?.scrollLeft ?? 0), y: rolle.scrollTop })

  const beginnen = useCallback((start: Punkt) => {
    if (geste.current) beenden()
    const t = holen.current()
    if (!t) return false
    t.inhalt.style.transition = t.inhalt.style.transform = ''
    geste.current = { ...t, rect: t.inhalt.getBoundingClientRect(), gerollt: rollstand(t.rolle), start, punkt: start, faktor: 1 }
    return true
  }, [])

  const ziehen = useCallback((faktor: number, punkt: Punkt) => {
    const g = geste.current
    if (!g) return
    g.faktor = nachgeben(stand.current * faktor) / stand.current
    g.punkt = punkt
    const jetzt = rollstand(g.rolle)
    const x = jetzt.x - g.gerollt.x + punkt.x - g.start.x + (g.start.x - g.rect.left) * (1 - g.faktor)
    const y = jetzt.y - g.gerollt.y + punkt.y - g.start.y + (g.start.y - g.rect.top) * (1 - g.faktor)
    g.inhalt.style.transform = `translate(${x}px, ${y}px) scale(${g.faktor})`
  }, [])

  /** Auf einen Zoom gehen, um einen Punkt herum (sonst um die Mitte) */
  const setze = useCallback((ziel: number, punkt?: Punkt) => {
    const f = flaeche.current?.getBoundingClientRect()
    if (!f || !beginnen(punkt ?? { x: f.left + f.width / 2, y: f.top + f.height / 2 })) return
    beenden(einrasten(ziel))
  }, [])

  /** Ohne Bewegung zurück auf das ganze Blatt, etwa nach dem Drehen */
  const zuruecksetzen = useCallback(() => {
    const g = geste.current
    geste.current = null
    if (g) g.inhalt.style.transform = ''
    stand.current = 1
    setZoom(1)
  }, [])

  useEffect(() => {
    const el = flaeche.current
    if (!el) return
    let weite = 0
    const start = (e: TouchEvent) => {
      // Ist das Ende einer Geste ausgeblieben, gibt das nächste Berühren das Blatt wieder frei
      if (e.touches.length === 1 && weite) {
        weite = 0
        beenden()
      }
      if (e.touches.length !== 2) return
      if (e.cancelable) e.preventDefault()
      weite = abstand(e.touches)
      beginnen(mitte(e.touches))
    }
    const bewegt = (e: TouchEvent) => {
      if (!geste.current || !weite || e.touches.length < 2) return
      if (e.cancelable) e.preventDefault()
      ziehen(abstand(e.touches) / weite, mitte(e.touches))
    }
    const ende = (e: TouchEvent) => {
      if (!weite || e.touches.length >= 2) return
      weite = 0
      beenden()
    }

    // Touchpad (meldet sich als Strg und Mausrad) und Strg mit dem Mausrad
    let rad = 1
    let ruhe: number | undefined
    const gedreht = (e: WheelEvent) => {
      if (!e.ctrlKey || weite) return
      e.preventDefault()
      const p = { x: e.clientX, y: e.clientY }
      if (!geste.current) {
        if (!beginnen(p)) return
        rad = 1
      }
      const weg = klemme(e.deltaY * (e.deltaMode ? 16 : 1), -25, 25)
      rad = klemme(rad * Math.exp(-weg * 0.01), 0.9 / stand.current, (GROESSTER * 1.05) / stand.current)
      ziehen(rad, geste.current?.start ?? p)
      window.clearTimeout(ruhe)
      ruhe = window.setTimeout(() => beenden(), 140)
    }

    // Mit der Maus greifen und verschieben
    let griff: (Punkt & { rolle: HTMLElement; weit: boolean }) | null = null
    const gedrueckt = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || stand.current === 1 || (e.target as Element).closest('button, a, .mappe-blende')) return
      const t = holen.current()
      if (t) griff = { x: e.clientX, y: e.clientY, rolle: t.rolle, weit: false }
    }
    const gezogen = (e: PointerEvent) => {
      if (!griff) return
      if (!(e.buttons & 1)) return losgelassen()
      const x = e.clientX - griff.x, y = e.clientY - griff.y
      if (!griff.weit && Math.hypot(x, y) < 5) return
      griff.weit = true
      el.classList.add('greift')
      griff.rolle.scrollLeft -= x
      griff.rolle.scrollTop -= y
      griff.x = e.clientX
      griff.y = e.clientY
    }
    const losgelassen = () => {
      if (griff?.weit) zuletzt.current = performance.now()
      griff = null
      el.classList.remove('greift')
    }

    el.addEventListener('touchstart', start, { passive: false })
    el.addEventListener('touchmove', bewegt, { passive: false })
    el.addEventListener('touchend', ende)
    el.addEventListener('touchcancel', ende)
    el.addEventListener('wheel', gedreht, { passive: false })
    el.addEventListener('pointerdown', gedrueckt)
    window.addEventListener('pointermove', gezogen)
    window.addEventListener('pointerup', losgelassen)
    return () => {
      window.clearTimeout(ruhe)
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', bewegt)
      el.removeEventListener('touchend', ende)
      el.removeEventListener('touchcancel', ende)
      el.removeEventListener('wheel', gedreht)
      el.removeEventListener('pointerdown', gedrueckt)
      window.removeEventListener('pointermove', gezogen)
      window.removeEventListener('pointerup', losgelassen)
    }
  }, [])

  const tipp = useRef({ zeit: 0, x: 0, y: 0 })
  return {
    zoom,
    zuruecksetzen,
    groesser: () => setze(stand.current * STUFE),
    kleiner: () => setze(stand.current / STUFE),
    ganz: () => setze(1),
    /** Kam dieser Klick nur vom Loslassen nach dem Zoomen oder Verschieben? */
    nachGeste: () => performance.now() - zuletzt.current < 120,
    /** Beim Tippen aufrufen: Der zweite Tipp an derselben Stelle vergrößert dort oder zeigt wieder das ganze Blatt (dann `true`) */
    zweiterTipp: (p: Punkt) => {
      const t = tipp.current, zeit = performance.now()
      if (zeit - t.zeit > DOPPELT_ZEIT || Math.hypot(p.x - t.x, p.y - t.y) > 40) {
        tipp.current = { zeit, ...p }
        return false
      }
      tipp.current = { zeit: 0, x: 0, y: 0 }
      setze(stand.current > 1 ? 1 : DOPPELT, p)
      return true
    },
  }
}

/** Von der alten Lage weich in die neue */
function gleiten(el: HTMLElement, von: DOMRect) {
  const r = el.getBoundingClientRect()
  if (!r.width || (Math.abs(von.left - r.left) < 1 && Math.abs(von.top - r.top) < 1 && Math.abs(von.width - r.width) < 2)) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.style.transition = 'none'
  el.style.transform = `translate(${von.left - r.left}px, ${von.top - r.top}px) scale(${von.width / r.width})`
  void el.offsetWidth
  el.style.transition = 'transform .2s ease-out'
  el.style.transform = ''
}
