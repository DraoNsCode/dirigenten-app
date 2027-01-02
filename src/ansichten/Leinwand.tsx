import { useEffect, useMemo, useRef, useState } from 'react'
import { useMass, useWachbleiben } from '../bildschirm'
import { andereStufe, springe, weiter, zurueck, type Stelle } from '../einsingen/ablauf'
import { abzeichnen, folienbilder, grundVon, type Bildwunsch } from '../einsingen/folienbilder'
import { useAblauf } from '../einsingen/verbindung'
import { ausIso } from '../kalender'
import { useNav } from '../navigation'
import { Kreuz, Links, Rechts, Runter } from '../symbole'
import { useInhalt } from '../themen/daten'
import { einheitName, folieVon, stufenVon, wahlAus } from '../themen/folie'

// Vorführen am Laptop: die Folien des Plans bildschirmfüllend, ohne Umweg über ein PDF (Daniel, 02.01.2027: zum Ausprobieren live).
// - Rechts und links: nächste und vorige Übung, auch Leertaste, Bild auf/ab und die Tasten einer Fernbedienung.
// - Hoch und runter: schwerere und leichtere Stufe derselben Übung, auch wenn sie nicht im Plan steht.
// - Ein Klick zeigt die nächste Übung. Bewegt sich die Maus, erscheint unten die Bedienung, sonst sieht der Chor nur die Folie.
// - Das Handy schaltet mit, wenn dort „Einsingen leiten“ offen ist (Pult.tsx, einsingen/verbindung.ts).
// Die Folien sind dieselben wie im PDF (einsingen/folienbilder.ts). Kein Übergang, keine Bewegung: Das Bild wechselt einfach.

/** So lange bleibt die Bedienung nach der letzten Mausbewegung stehen */
const RUHE_MS = 2_500

export default function Leinwand({ datum, plan }: { datum: string; plan: string[] }) {
  const nav = useNav()
  const { stand } = useInhalt()
  const d = stand.art === 'bereit' ? stand.d : null
  const { stelle, bewege } = useAblauf(datum, plan, 'leinwand')
  const bilder = useMemo(() => folienbilder(ausIso(datum)), [datum])
  const flaeche = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const mass = useMass(flaeche)
  const [fehler, setFehler] = useState('')
  const [bereit, setBereit] = useState(false)
  useWachbleiben()

  // ---------- Bedienung ----------

  const stufen = useMemo(() => {
    const f = stelle.einheit && d?.familie.get(wahlAus(stelle.einheit).familie)
    return f ? stufenVon(f) : []
  }, [stelle.einheit, d])
  const stufenRef = useRef(stufen)
  stufenRef.current = stufen
  const stufe = (schritt: 1 | -1) => bewege((s) => andereStufe(s, stufenRef.current, schritt))

  // Escape beendet. Im Vollbild verlässt der Browser damit zuerst das Vollbild, das zählt genauso.
  const beendet = useRef(false)
  const beenden = () => {
    if (beendet.current) return
    beendet.current = true
    nav.zurueck()
  }
  const beendenRef = useRef(beenden)
  beendenRef.current = beenden
  useEffect(() => {
    let voll = !!document.fullscreenElement
    const wechsel = () => {
      if (voll && !document.fullscreenElement) beendenRef.current()
      voll = !!document.fullscreenElement
    }
    document.addEventListener('fullscreenchange', wechsel)
    return () => document.removeEventListener('fullscreenchange', wechsel)
  }, [])
  // Auch auf anderem Weg geschlossen (Zurück im Browser): das Vollbild nicht stehen lassen
  useEffect(
    () => () => {
      window.setTimeout(() => {
        if (!document.querySelector('.leinwand') && document.fullscreenElement) void document.exitFullscreen()
      })
    },
    [],
  )

  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      const tun: Record<string, () => void> = {
        ArrowRight: () => bewege(weiter), PageDown: () => bewege(weiter), ' ': () => bewege(weiter), Enter: () => bewege(weiter),
        ArrowLeft: () => bewege(zurueck), PageUp: () => bewege(zurueck), Backspace: () => bewege(zurueck),
        ArrowUp: () => stufe(1), ArrowDown: () => stufe(-1),
        Home: () => bewege((s) => springe(s, 0)), End: () => bewege((s) => springe(s, s.plan.length - 1)),
        Escape: () => beendenRef.current(),
      }
      const f = tun[e.key]
      if (!f) return
      e.preventDefault()
      f()
    }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [bewege])

  const [maus, setMaus] = useState(true)
  const ruhe = useRef(0)
  const regung = () => {
    setMaus(true)
    window.clearTimeout(ruhe.current)
    ruhe.current = window.setTimeout(() => setMaus(false), RUHE_MS)
  }
  useEffect(() => {
    regung()
    return () => window.clearTimeout(ruhe.current)
  }, [])

  // ---------- Bild ----------

  const breite = Math.round(Math.min(mass.b, (mass.h * 16) / 9) * Math.min(window.devicePixelRatio || 1, 2))
  const wunsch = (s: Stelle): Bildwunsch | undefined => {
    if (s.einheit === null) return 'deckfolie'
    const w = wahlAus(s.einheit)
    const f = d?.familie.get(w.familie)
    return f && folieVon(f, w.einheit)
  }
  useEffect(() => {
    if (!d || !breite) return
    let aktiv = true
    const jetzt = wunsch(stelle)
    if (!jetzt) return
    bilder
      .bild(jetzt, breite)
      .then((b) => {
        if (!aktiv || !canvas.current) return
        abzeichnen(canvas.current, b)
        // Passt das Seitenverhältnis nicht, geht der Grund der Folie ohne sichtbare Kante bis an den Rand
        if (flaeche.current) flaeche.current.style.background = grundVon(b)
        setBereit(true)
        setFehler('')
        // Was als Nächstes kommen kann, schon zeichnen: nächste und vorige Übung, schwerere und leichtere Stufe
        for (const s of [weiter(stelle), andereStufe(stelle, stufen, 1), andereStufe(stelle, stufen, -1), zurueck(stelle)]) {
          const w = s !== stelle && wunsch(s)
          if (w) bilder.bild(w, breite).catch(() => {})
        }
      })
      .catch((e) => aktiv && setFehler(e instanceof Error ? e.message : String(e)))
    return () => {
      aktiv = false
    }
  }, [stelle, d, breite, bilder, stufen])

  // ---------- Anzeige ----------

  const w = stelle.einheit === null ? null : wahlAus(stelle.einheit)
  const f = w && d?.familie.get(w.familie)
  const name = f ? `${f.name}, ${einheitName(f, w.einheit)}` : 'Deckfolie'
  const i = stelle.einheit === null ? -1 : stufen.indexOf(stelle.einheit)

  return (
    <div
      className={'leinwand' + (maus ? '' : ' ruhig')}
      ref={flaeche}
      role="dialog"
      aria-modal="true"
      aria-label="Folien vorführen"
      onPointerMove={regung}
      onClick={() => bewege(weiter)}
    >
      <canvas ref={canvas} role="img" aria-label={`Folie: ${name}`} hidden={!bereit} />
      {!bereit && !fehler && <p className="leinwand-wort">Die Folien werden vorbereitet …</p>}
      {fehler && <p className="leinwand-wort">Die Folie konnte nicht gezeigt werden: {fehler}</p>}
      <div className="leinwand-leiste" onClick={(e) => e.stopPropagation()} inert={!maus}>
        <button type="button" onClick={() => bewege(zurueck)} disabled={stelle.pos < 0} aria-label="Vorige Übung" title="Vorige Übung (Pfeil links)">
          <Links />
        </button>
        <span className="leinwand-ort">
          <strong>{name}</strong>
          <span>{stelle.pos < 0 ? `${stelle.plan.length} Übungen` : stelle.pos >= stelle.plan.length ? 'Ende' : `${stelle.pos + 1} von ${stelle.plan.length}`}</span>
        </span>
        <button type="button" onClick={() => bewege(weiter)} disabled={stelle.pos >= stelle.plan.length} aria-label="Nächste Übung" title="Nächste Übung (Pfeil rechts)">
          <Rechts />
        </button>
        <button type="button" onClick={() => stufe(-1)} disabled={i <= 0} title="Leichtere Stufe (Pfeil runter)">
          <Runter size={18} />
          Leichter
        </button>
        <button type="button" onClick={() => stufe(1)} disabled={i < 0 || i >= stufen.length - 1} title="Schwerere Stufe (Pfeil hoch)">
          <span className="gekippt">
            <Runter size={18} />
          </span>
          Schwerer
        </button>
        <button type="button" onClick={() => beendenRef.current()} title="Beenden (Esc)">
          <Kreuz size={18} />
          Beenden
        </button>
      </div>
    </div>
  )
}
