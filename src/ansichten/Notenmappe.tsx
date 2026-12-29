import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { kennung, useDaten } from '../daten'
import { fehlerText } from '../fehler'
import { useMeldung } from '../meldung'
import { useNav } from '../navigation'
import { useNoten } from '../noten'
import { pdfOeffnen, type Pdf } from '../pdf'
import { Info, Kreuz, Links, MenueSymbol, Rechts } from '../symbole'
import { useZoom } from '../zoom'
import { ART_KLASSE, ART_TEXT } from './hinweise'
import { usePdfTeilen } from './pdfTeilen'

// Notenmappe: die Noten eines Termins (oder eines Liedes) bildschirmfüllend zum Durchblättern.
// - Blättern: wischen, rechts oder links antippen, Pfeiltasten, Bild auf/ab, Leertaste oder Pedal (schickt dieselben Tasten).
// - Antippen in der Mitte blendet die Kopfzeile aus und ein.
// - Hochkant eine Seite, breit und hoch genug zwei nebeneinander. Handy quer: volle Breite, dann wird innerhalb der Seite gerollt.
// - Der leere Rand der Seiten wird weggeschnitten, je Lied für alle Seiten gleich. So sind die Noten auf dem Handy größer.
// - Der Bildschirm bleibt an, solange die Mappe offen ist.

type Mass = { b: number; h: number }
/** Ausschnitt der Seite mit den Noten, als Anteil der Seite (0–1) */
type Kasten = Mass & { x: number; y: number }
type Blatt =
  | { art: 'laedt' }
  | { art: 'ohne' }
  | { art: 'fehler'; text: string }
  | { art: 'bereit'; pdf: Pdf; seiten: Mass[]; kasten: Kasten }
/** Ein Bildschirm: eine oder zwei Seiten eines Liedes; ohne Seiten, solange es lädt oder keine Noten hat */
type Folie = { lied: number; seiten: number[] }

const DIN = Math.SQRT2
const GANZE_SEITE: Kasten = { x: 0, y: 0, b: 1, h: 1 }
const RAND = 0.012
const PRUEF_BREITE = 400
/** Bei sehr langen Dateien den Rand nicht suchen, das dauert zu lange */
const PRUEF_SEITEN = 12
/** Etwas feiner zeichnen als der Bildschirm, damit es beim Vergrößern mit zwei Fingern scharf bleibt */
const SCHAERFE = 1.5
/** Obergrenze je Seite: iPhones geben nur begrenzt Speicher für Bilder */
const MAX_PIXEL = 5_000_000
const HINWEIS_GEZEIGT = 'dirigenten-mappe-erklaert'

async function vermessen(pdf: Pdf): Promise<{ seiten: Mass[]; kasten: Kasten }> {
  const seiten: Mass[] = []
  const pruefen = pdf.numPages <= PRUEF_SEITEN
  const canvas = document.createElement('canvas')
  let links = 1, oben = 1, rechts = 0, unten = 0
  for (let nr = 1; nr <= pdf.numPages; nr++) {
    const seite = await pdf.getPage(nr)
    const roh = seite.getViewport({ scale: 1 })
    seiten.push({ b: roh.width, h: roh.height })
    if (!pruefen) continue
    const viewport = seite.getViewport({ scale: PRUEF_BREITE / roh.width })
    const b = (canvas.width = Math.round(viewport.width))
    const h = (canvas.height = Math.round(viewport.height))
    await seite.render({ canvas, viewport }).promise
    const bild = canvas.getContext('2d')?.getImageData(0, 0, b, h).data
    if (!bild) continue
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < b; x++) {
        const i = (y * b + x) * 4
        if (bild[i] + bild[i + 1] + bild[i + 2] > 675) continue
        links = Math.min(links, x / b)
        rechts = Math.max(rechts, (x + 1) / b)
        oben = Math.min(oben, y / h)
        unten = Math.max(unten, (y + 1) / h)
      }
    }
  }
  canvas.width = 0
  if (rechts <= links || unten <= oben) return { seiten, kasten: GANZE_SEITE }
  const x = Math.max(0, links - RAND), y = Math.max(0, oben - RAND)
  return { seiten, kasten: { x, y, b: Math.min(1, rechts + RAND) - x, h: Math.min(1, unten + RAND) - y } }
}

/** Größe eines Elements, auch nach dem Drehen */
function useMass(ref: RefObject<HTMLElement | null>): Mass {
  const [mass, setMass] = useState<Mass>({ b: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const messen = () => setMass((alt) => (alt.b === el.clientWidth && alt.h === el.clientHeight ? alt : { b: el.clientWidth, h: el.clientHeight }))
    messen()
    const beobachter = new ResizeObserver(messen)
    beobachter.observe(el)
    return () => beobachter.disconnect()
  }, [ref])
  return mass
}

/** Bildschirm anlassen, solange die Mappe offen ist (wo der Browser das kann) */
function useWachbleiben() {
  useEffect(() => {
    let offen = true
    let sperre: WakeLockSentinel | undefined
    const holen = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        sperre = await navigator.wakeLock?.request('screen')
        if (!offen) void sperre?.release()
      } catch {
        // z. B. Stromsparmodus: Dann gilt die Einstellung des Geräts
      }
    }
    void holen()
    document.addEventListener('visibilitychange', holen)
    return () => {
      offen = false
      document.removeEventListener('visibilitychange', holen)
      void sperre?.release()
    }
  }, [])
}

export default function Notenmappe({ titel, lieder, start }: { titel: string; lieder: number[]; start?: number }) {
  const nav = useNav()
  const daten = useDaten()
  const noten = useNoten()
  const zeige = useMeldung()
  const teilen = usePdfTeilen()
  const rahmen = useRef<HTMLDivElement>(null)
  const band = useRef<HTMLDivElement>(null)
  const mass = useMass(band)
  useWachbleiben()

  const [blaetter, setBlaetter] = useState<Blatt[]>(() => lieder.map(() => ({ art: 'laedt' })))
  const [ort, setOrt] = useState(() => ({ lied: Math.max(0, start === undefined ? 0 : lieder.indexOf(start)), seite: 1 }))
  const [kopf, setKopf] = useState(true)
  const [offen, setOffen] = useState<'liste' | 'hinweise' | null>(null)

  // ---------- Laden: zuerst das aufgeschlagene Lied, dann die folgenden ----------

  const lauf = useRef(0)
  const schliesser = useRef<(() => void)[]>([])
  const pfadVon = useRef<(i: number) => string | null>(() => null)
  pfadVon.current = (i) => daten.lieder.get(lieder[i])?.noten_pfad ?? null

  const laden = useCallback(
    async (i: number) => {
      const nr = lauf.current
      const setze = (b: Blatt) => nr === lauf.current && setBlaetter((alt) => alt.map((x, j) => (j === i ? b : x)))
      const pfad = pfadVon.current(i)
      if (!pfad) return setze({ art: 'ohne' })
      try {
        const { pdf, schliessen } = await pdfOeffnen(await noten.laden(pfad))
        if (nr !== lauf.current) return schliessen()
        schliesser.current.push(schliessen)
        setze({ art: 'bereit', pdf, ...(await vermessen(pdf)) })
      } catch (e) {
        setze({ art: 'fehler', text: fehlerText(e) })
      }
    },
    [noten.laden],
  )

  useEffect(() => {
    const nr = ++lauf.current
    const erstes = ort.lied
    ;(async () => {
      for (const i of [...lieder.keys()].map((k) => (k + erstes) % lieder.length)) {
        if (nr !== lauf.current) return
        await laden(i)
      }
    })()
    return () => {
      lauf.current++
      schliesser.current.forEach((f) => f())
      schliesser.current = []
    }
  }, [])

  // ---------- Aufteilung in Bildschirme ----------

  const zwei = mass.h >= 500 && mass.b / 2 >= (0.72 * mass.h) / DIN
  const folien = useMemo<Folie[]>(
    () =>
      blaetter.flatMap((b, lied) => {
        if (b.art !== 'bereit') return [{ lied, seiten: [] }]
        const r: Folie[] = []
        for (let s = 1; s <= b.seiten.length; s += zwei ? 2 : 1)
          r.push({ lied, seiten: zwei && s < b.seiten.length ? [s, s + 1] : [s] })
        return r
      }),
    [blaetter, zwei],
  )
  const nr = Math.max(
    0,
    folien.findIndex((f) => f.lied === ort.lied && (!f.seiten.length || f.seiten.includes(ort.seite))),
  )
  const aktuell = useRef({ nr, folien })
  aktuell.current = { nr, folien }

  // Kommen Seiten dazu oder wird gedreht, bleibt dieselbe Stelle aufgeschlagen
  useLayoutEffect(() => {
    band.current?.scrollTo({ left: nr * mass.b, behavior: 'instant' })
  }, [folien, mass.b])

  function gerollt() {
    const el = band.current
    // Während des Drehens passt die Rollstelle noch nicht zur neuen Breite
    if (!el || !mass.b || el.clientWidth !== mass.b) return
    const f = folien[Math.round(el.scrollLeft / mass.b)]
    if (f && folien.indexOf(f) !== nr) setOrt({ lied: f.lied, seite: f.seiten[0] ?? 1 })
  }

  // ---------- Blättern ----------

  const gehZu = useCallback((ziel: number, stelle: 'anfang' | 'ende' = 'anfang') => {
    const el = band.current
    const f = aktuell.current.folien[ziel]
    if (!el || !f) return
    const kind = el.children[ziel] as HTMLElement | undefined
    if (kind) kind.scrollTop = stelle === 'ende' ? kind.scrollHeight : 0
    el.scrollTo({ left: ziel * el.clientWidth, behavior: 'instant' })
    setOrt({ lied: f.lied, seite: f.seiten[0] ?? 1 })
  }, [])

  const blaettern = useCallback(
    (richtung: 1 | -1) => {
      const jetzt = aktuell.current.nr
      const seite = band.current?.children[jetzt]
      if (seite) {
        // Ist die Seite höher als der Bildschirm, zuerst innerhalb der Seite weiter
        const rest = richtung > 0 ? seite.scrollHeight - seite.clientHeight - seite.scrollTop : seite.scrollTop
        if (rest > 8) {
          seite.scrollBy({ top: richtung * Math.min(rest, seite.clientHeight * 0.85), behavior: 'smooth' })
          return
        }
      }
      gehZu(jetzt + richtung, richtung > 0 ? 'anfang' : 'ende')
    },
    [gehZu],
  )

  const zuLied = (i: number) => {
    setOffen(null)
    gehZu(folien.findIndex((f) => f.lied === i))
  }

  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const aufKnopf = e.target instanceof HTMLElement && !!e.target.closest('button, a')
      if (e.key === 'Escape') {
        if (offen) setOffen(null)
        else nav.zurueck()
      } else if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key)) blaettern(1)
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) blaettern(-1)
      else if ((e.key === ' ' || e.key === 'Enter') && !aufKnopf) blaettern(e.shiftKey ? -1 : 1)
      else if (e.key === 'Home') gehZu(0)
      else if (e.key === 'End') gehZu(aktuell.current.folien.length - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [offen, blaettern, gehZu, nav.zurueck])

  // Tastatur und Vorleseprogramm in die Mappe holen, beim Schließen dorthin zurück, wo man war
  // (schon beim ersten Zeichnen merken – gleich danach ist die App darunter gesperrt und verliert den Fokus)
  const [vorher] = useState(() => document.activeElement)
  useZoom()
  useEffect(() => {
    rahmen.current?.focus({ preventScroll: true })
    // Beim Aufräumen ist die App darunter schon wieder freigegeben
    return () => void (vorher instanceof HTMLElement && vorher.focus({ preventScroll: true }))
  }, [vorher])

  // Beim ersten Mal kurz erklären, wie es geht
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return
    try {
      if (localStorage.getItem(HINWEIS_GEZEIGT)) return
      localStorage.setItem(HINWEIS_GEZEIGT, 'ja')
    } catch {
      return
    }
    zeige('Rechts oder links antippen blättert, in der Mitte verschwindet die Kopfzeile', { dauer: 7000 })
  }, [zeige])

  function getippt(e: React.MouseEvent) {
    if ((e.target as Element).closest('button, a')) return
    if (offen) return setOffen(null)
    // Vergrößert (zwei Finger): Tippen soll dann nicht blättern
    if ((window.visualViewport?.scale ?? 1) > 1.05) return
    const x = e.clientX / window.innerWidth
    if (x > 0.7) blaettern(1)
    else if (x < 0.3) blaettern(-1)
    else setKopf((k) => !k)
  }

  // ---------- Anzeige ----------

  const lied = daten.lieder.get(lieder[ort.lied])
  const blatt = blaetter[ort.lied]
  const seiten = folien[nr]?.seiten ?? []
  const naechstes = daten.lieder.get(lieder[ort.lied + 1])
  const hinweise = (daten.hinweise.get(lieder[ort.lied]) ?? []).filter((h) => !h.geschlossen)
  const stelle = [
    lieder.length > 1 && `Lied ${ort.lied + 1}/${lieder.length}`,
    blatt.art === 'bereit' && blatt.seiten.length > 1 && `Seite ${seiten.join('–')}/${blatt.seiten.length}`,
    naechstes && `danach ${kennung(naechstes)}`,
  ].filter(Boolean)
  // Bei einem einzelnen Lied ist der Titel der Mappe nur dessen Kennung, und die steht schon darüber
  const unterzeile = stelle.length ? stelle.join(' · ') : lied && titel === kennung(lied) ? '' : titel

  return (
    <div className="mappe" role="dialog" aria-modal="true" aria-label={`Noten: ${titel}`} tabIndex={-1} ref={rahmen}>
      {kopf && (
        <header className="mappe-kopf">
          <button type="button" className="mappe-knopf" aria-label="Noten schließen" onClick={nav.zurueck}>
            <Kreuz size={22} />
          </button>
          <div className="mappe-titel" aria-live="polite">
            <strong>{lied ? `${kennung(lied)} ${lied.titel}` : 'Lied nicht gefunden'}</strong>
            {unterzeile && <span>{unterzeile}</span>}
          </div>
          {hinweise.length > 0 && (
            <button
              type="button"
              className="mappe-knopf"
              aria-label={hinweise.length === 1 ? '1 Hinweis' : `${hinweise.length} Hinweise`}
              aria-expanded={offen === 'hinweise'}
              onClick={() => setOffen(offen === 'hinweise' ? null : 'hinweise')}
            >
              <Info size={20} />
              {hinweise.length}
            </button>
          )}
          {lieder.length > 1 && (
            <button
              type="button"
              className="mappe-knopf"
              aria-label="Liederliste"
              aria-expanded={offen === 'liste'}
              onClick={() => setOffen(offen === 'liste' ? null : 'liste')}
            >
              <MenueSymbol size={22} />
            </button>
          )}
        </header>
      )}

      <div className="mappe-buehne" onClick={getippt}>
        <div className="mappe-band" ref={band} onScroll={gerollt}>
          {folien.map((f, i) => (
            <Bildschirm
              key={`${f.lied}-${f.seiten[0] ?? 0}`}
              folie={f}
              blatt={blaetter[f.lied]}
              name={daten.lieder.get(lieder[f.lied])?.titel ?? ''}
              mass={mass}
              zwei={zwei}
              nah={Math.abs(i - nr) <= 1}
              aktiv={i === nr}
              onNochmal={() => {
                setBlaetter((alt) => alt.map((x, j) => (j === f.lied ? { art: 'laedt' } : x)))
                void laden(f.lied)
              }}
              onPdf={() => {
                const l = daten.lieder.get(lieder[f.lied])
                if (l) void teilen(l)
              }}
            />
          ))}
        </div>
        <button type="button" className="mappe-pfeil links" aria-label="Zurückblättern" disabled={nr === 0} onClick={() => blaettern(-1)}>
          <Links size={28} />
        </button>
        <button
          type="button"
          className="mappe-pfeil rechts"
          aria-label="Weiterblättern"
          disabled={nr === folien.length - 1}
          onClick={() => blaettern(1)}
        >
          <Rechts size={28} />
        </button>

        {offen === 'liste' && (
          <ol className="mappe-blende" aria-label={titel}>
            {lieder.map((id, i) => {
              const l = daten.lieder.get(id)
              const b = blaetter[i]
              return (
                <li key={id}>
                  <button type="button" aria-current={i === ort.lied ? 'true' : undefined} onClick={() => zuLied(i)}>
                    <span className="num">{l ? kennung(l) : '–'}</span>
                    <span className="title">{l?.titel ?? 'Lied nicht gefunden'}</span>
                    <span className="zusatz">
                      {b.art === 'bereit' ? (b.seiten.length === 1 ? '1 Seite' : `${b.seiten.length} Seiten`) : b.art === 'ohne' ? 'keine Noten' : b.art === 'fehler' ? 'fehlt' : '…'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        )}
        {offen === 'hinweise' && (
          <ul className="mappe-blende" aria-label="Offene Hinweise">
            {hinweise.map((h) => (
              <li key={h.id}>
                <span className={`tag ${ART_KLASSE[h.art] ?? 'notiz'}`}>{ART_TEXT[h.art] ?? h.art}</span>
                <p>{h.text}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function Bildschirm({
  folie,
  blatt,
  name,
  mass,
  zwei,
  nah,
  aktiv,
  onNochmal,
  onPdf,
}: {
  folie: Folie
  blatt: Blatt
  name: string
  mass: Mass
  zwei: boolean
  nah: boolean
  aktiv: boolean
  onNochmal: () => void
  onPdf: () => void
}) {
  if (blatt.art !== 'bereit') {
    return (
      <section className="mappe-folie text" aria-hidden={!aktiv} inert={!aktiv}>
        {blatt.art === 'laedt' && <p>Noten werden geladen …</p>}
        {blatt.art === 'ohne' && <p>Zu „{name}“ sind keine Noten hinterlegt.</p>}
        {blatt.art === 'fehler' && (
          <>
            <p>
              Die Noten zu „{name}“ ließen sich nicht öffnen: {blatt.text}
            </p>
            <div className="btnrow">
              <button type="button" className="mappe-knopf rand" onClick={onNochmal}>
                Noch einmal versuchen
              </button>
              <button type="button" className="mappe-knopf rand" onClick={onPdf}>
                Als PDF öffnen
              </button>
            </div>
          </>
        )}
      </section>
    )
  }
  const { pdf, kasten } = blatt
  // Alle Seiten eines Liedes gleich groß, auch wenn die letzte allein steht
  const spalte = zwei && blatt.seiten.length > 1 ? mass.b / 2 : mass.b
  return (
    <section className="mappe-folie" aria-hidden={!aktiv} inert={!aktiv}>
      {folie.seiten.map((nr) => {
        const s = blatt.seiten[nr - 1]
        const verhaeltnis = (s.h * kasten.h) / (s.b * kasten.b)
        const ganz = Math.min(spalte, mass.h / verhaeltnis)
        // Handy quer: Eine ganze Seite wäre winzig, deshalb volle Breite und rollen
        const breite = Math.floor(!zwei && ganz < mass.b * 0.62 ? mass.b : ganz)
        return (
          <Seite
            key={nr}
            pdf={pdf}
            nr={nr}
            kasten={kasten}
            breite={breite}
            hoehe={Math.floor(breite * verhaeltnis)}
            zeichnen={nah}
            name={`${name}, Seite ${nr} von ${blatt.seiten.length}`}
          />
        )
      })}
    </section>
  )
}

/** Eine gezeichnete Seite. Gezeichnet wird nur in der Nähe der aufgeschlagenen Stelle, sonst reicht der Speicher nicht. */
function Seite({
  pdf,
  nr,
  kasten,
  breite,
  hoehe,
  zeichnen,
  name,
}: {
  pdf: Pdf
  nr: number
  kasten: Kasten
  breite: number
  hoehe: number
  zeichnen: boolean
  name: string
}) {
  const halter = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!zeichnen || breite <= 0) return
    let aktiv = true
    let abbrechen = () => {}
    ;(async () => {
      const seite = await pdf.getPage(nr)
      if (!aktiv) return
      const roh = seite.getViewport({ scale: 1 })
      const b = roh.width * kasten.b, h = roh.height * kasten.h
      const skala = Math.min((breite * (window.devicePixelRatio || 1) * SCHAERFE) / b, Math.sqrt(MAX_PIXEL / (b * h)))
      const viewport = seite.getViewport({ scale: skala, offsetX: -roh.width * kasten.x * skala, offsetY: -roh.height * kasten.y * skala })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(b * skala)
      canvas.height = Math.round(h * skala)
      const aufgabe = seite.render({ canvas, viewport })
      abbrechen = () => aufgabe.cancel()
      await aufgabe.promise
      seite.cleanup()
      // Erst die fertige Seite einsetzen, damit beim Drehen nichts flackert
      if (aktiv) leeren(halter.current, canvas)
    })().catch(() => {
      // abgebrochen (weitergeblättert) – sonst bliebe die Seite weiß, der Rest der Mappe geht weiter
    })
    return () => {
      aktiv = false
      abbrechen()
    }
  }, [pdf, nr, kasten, breite, zeichnen])

  useEffect(() => {
    const el = halter.current
    if (!zeichnen) return
    return () => leeren(el)
  }, [zeichnen])

  return <div className="mappe-seite" role="img" aria-label={name} ref={halter} style={{ width: breite, height: hoehe }} />
}

/** Bild austauschen und den Speicher des alten sofort freigeben (iOS wartet sonst zu lange damit) */
function leeren(el: HTMLElement | null, neu?: HTMLCanvasElement) {
  if (!el) return
  const alte = [...el.querySelectorAll('canvas')]
  el.replaceChildren(...(neu ? [neu] : []))
  for (const c of alte) c.width = c.height = 0
}
