import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { gespeicherteAnmeldung, supabase } from './supabase'
import Anmeldung from './Anmeldung'
import Leiste, { type Reiter } from './Leiste'
import { DatenProvider } from './daten'
import { MeldungProvider } from './meldung'
import {
  BereichKontext,
  LIEDER_ANFANG,
  NavKontext,
  UEBUNGEN_ANFANG,
  useLayout,
  type Ansicht,
  type LiederEinstellung,
  type Navigation,
  type UebungenEinstellung,
} from './navigation'
import { geraetLeeren } from './geraet'
import { heute, montagVon, wochenAbstand } from './kalender'
import { NotenProvider } from './noten'
import { useTag } from './tag'
import Zustand from './Zustand'
import Notenmappe from './ansichten/Notenmappe'
import Woche from './ansichten/Woche'
import Suche from './ansichten/Suche'
import Uebernehmen from './ansichten/Uebernehmen'
import Lieder from './ansichten/Lieder'
import Menue from './ansichten/Menue'
import Wochen from './ansichten/Wochen'
import Ueberblick from './ansichten/Ueberblick'
import LiedSeite from './ansichten/LiedSeite'
import LiedNeu from './ansichten/LiedNeu'
import Uebungen from './ansichten/Uebungen'
import UebungSeite from './ansichten/UebungSeite'
import ErklaerungSeite from './ansichten/ErklaerungSeite'
import { SammlungProvider } from './uebungen/sammlung'
import { AuswahlProvider } from './uebungen/auswahl'
import Auswahl from './ansichten/Auswahl'
import Vorbereiten, { ErstesThema } from './ansichten/Vorbereiten'
import ThemaSeite from './ansichten/ThemaSeite'
import FamilieSeite from './ansichten/FamilieSeite'
import { InhaltProvider } from './themen/daten'
import { ThemenAuswahlProvider } from './themen/auswahl'
import Einsingen from './ansichten/Einsingen'
import Leinwand from './ansichten/Leinwand'
import Pult from './ansichten/Pult'
import FolienListe from './ansichten/Folien'
import { IST_IOS, useZurueckWischen, VERSATZ } from './wischen'

/** Ansichten, die bildschirmfüllend über allem liegen; darunter bleibt alles, wie es war */
type Vollbild = Extract<Ansicht, { v: 'noten' | 'leinwand' | 'pult' }>
const istVollbild = (a: Ansicht): a is Vollbild => a.v === 'noten' || a.v === 'leinwand' || a.v === 'pult'

const START: Record<Reiter, Ansicht> = {
  woche: { v: 'woche' },
  lieder: { v: 'lieder' },
  uebungen: { v: 'vorbereiten' },
  folien: { v: 'folien' },
  menue: { v: 'menue' },
  sammlung: { v: 'uebungen' },
}

/**
 * Verlauf (Daniel, 16.11.2026): Jede geöffnete Ansicht ist ein Eintrag im Browserverlauf. So funktionieren
 * die Zurück-Geste auf Android und die Zurück-Taste im Browser. Jeder Eintrag trägt den ganzen Stapel; ein
 * Reiterwechsel erzeugt keinen Zurück-Schritt (der Verlauf wird auf den ersten Eintrag zurückgesetzt).
 * Nicht auf iPhone/iPad: Dort liefe sonst die eingebaute Wischgeste von iOS parallel zur eigenen
 * (wischen.tsx) – ohne Verlaufseinträge hat die eingebaute Geste kein Ziel und bleibt untätig.
 */
const MIT_VERLAUF = !IST_IOS
type VerlaufsEintrag = { dirigentenApp: 1; tiefe: number; reiter: Reiter; stapel: Ansicht[]; generation: number }
const istEintrag = (x: unknown): x is VerlaufsEintrag => !!x && (x as VerlaufsEintrag).dirigentenApp === 1
const gleich = (a: Ansicht[], b: Ansicht[]) => JSON.stringify(a) === JSON.stringify(b)

export default function App() {
  // E-Mail der Anmeldung, null = nicht angemeldet. Es zählt die auf dem Gerät gespeicherte Anmeldung: Ohne Verbindung
  // lässt sie sich nicht erneuern, die App soll dann trotzdem mit dem Stand vom Gerät starten.
  const [email, setEmail] = useState(gespeicherteAnmeldung)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((ereignis, session) => {
      if (session) setEmail(session.user.email ?? '')
      else if (ereignis === 'SIGNED_OUT' || gespeicherteAnmeldung() === null) {
        setEmail(null)
        if (ereignis === 'SIGNED_OUT') void geraetLeeren()
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (email === null) return <Anmeldung />

  return (
    <MeldungProvider>
      <DatenProvider>
        <NotenProvider>
          <SammlungProvider>
            <AuswahlProvider>
              <InhaltProvider>
                <ThemenAuswahlProvider>
                  <Hauptansicht email={email} />
                </ThemenAuswahlProvider>
              </InhaltProvider>
            </AuswahlProvider>
          </SammlungProvider>
        </NotenProvider>
      </DatenProvider>
    </MeldungProvider>
  )
}

function Hauptansicht({ email }: { email: string }) {
  const layout = useLayout()
  const breit = layout === 'breit'
  const [reiter, setReiter] = useState<Reiter>('woche')
  const [stapel, setStapel] = useState<Ansicht[]>([START.woche])
  const [woche, setWoche] = useState(0)
  const [lieder, setLieder] = useState<LiederEinstellung>(LIEDER_ANFANG)
  const [uebungen, setUebungen] = useState<UebungenEinstellung>(UEBUNGEN_ANFANG)

  // Bleibt die App über einen Wochenwechsel offen: „Diese Woche“ geht mit, eine andere gewählte Woche bleibt stehen
  const tag = useTag()
  const montag = useRef(montagVon(heute()))
  useLayoutEffect(() => {
    const vergangen = wochenAbstand(heute(), montag.current)
    montag.current = montagVon(heute())
    if (vergangen) setWoche((w) => (w === 0 ? 0 : w - vergangen))
  }, [tag])

  // Bereich, der beim erneuten Tippen auf den Reiter nach oben scrollt (schmal: die Ansicht, breit: die Liste links)
  const ansicht = useRef<HTMLElement>(null)
  const aktuell = useRef({ reiter, stapel })
  aktuell.current = { reiter, stapel }

  // ---------- Verlauf ----------
  /** Tiefe des angezeigten Eintrags im Verlauf (0 = erster Eintrag der App) */
  const tiefe = useRef(0)
  /** Scrollstand je Stapelplatz, damit eine Ansicht beim Zurückgehen dort steht, wo man sie verlassen hat */
  const scrollMerker = useRef<number[]>([])
  const scrollZiel = useRef<number | null>(null)
  /** Einträge, die nach dem Zurückspulen des Verlaufs (Reiterwechsel) gesetzt werden – je Ebene des Stapels einer */
  const ruecksetzen = useRef<VerlaufsEintrag[] | null>(null)
  /** Je Reiter der zuletzt offene Stapel mit Scrollstand: Beim Zurückkehren in einen Reiter ist alles wie verlassen
   *  (Daniel, 18.11.2026: in „Übungen“ lesen und in „Folien“ auswählen, parallel) */
  const gemerkt = useRef<Partial<Record<Reiter, { stapel: Ansicht[]; scroll: number[]; oben: number; detail: number }>>>({})
  const wiederScroll = useRef<{ oben: number; detail: number } | null>(null)
  const detailRef = useRef<HTMLElement>(null)
  /** Jeder Neubeginn (Start, Reiterwechsel) ist eine neue Generation; ältere Einträge (z. B. „vorwärts“
   *  in einen verlassenen Reiter) werden nicht angezeigt */
  const generation = useRef(Date.now())
  const ignoriereNaechstes = useRef(false)
  const eintrag = (t: number, r: Reiter, s: Ansicht[]): VerlaufsEintrag => ({
    dirigentenApp: 1,
    tiefe: t,
    reiter: r,
    stapel: s,
    generation: generation.current,
  })

  const setze = useCallback((r: Reiter, s: Ansicht[]) => {
    aktuell.current = { reiter: r, stapel: s }
    setReiter(r)
    setStapel(s)
  }, [])
  const merkeScroll = () => {
    scrollMerker.current[aktuell.current.stapel.length - 1] = ansicht.current?.scrollTop ?? 0
  }

  /** Neue Ansicht: neuer Eintrag im Verlauf */
  const vorwaerts = useCallback((s: Ansicht[]) => {
    merkeScroll()
    if (MIT_VERLAUF) {
      tiefe.current += 1
      history.pushState(eintrag(tiefe.current, aktuell.current.reiter, s), '')
    }
    setze(aktuell.current.reiter, s)
  }, [setze])

  /** Oberste Ansicht austauschen, ohne Zurück-Schritt */
  const ersetzeOben = useCallback((s: Ansicht[]) => {
    if (MIT_VERLAUF) history.replaceState(eintrag(tiefe.current, aktuell.current.reiter, s), '')
    setze(aktuell.current.reiter, s)
  }, [setze])

  /** Neu beginnen (Reiterwechsel, Sprung in eine Woche): Der Verlauf enthält danach genau die Ebenen von `s` –
   *  bei einem gemerkten Stapel führt Zurück also wieder Ebene für Ebene zur Liste des Reiters */
  const neuBeginnen = useCallback((r: Reiter, s: Ansicht[], scroll: number[] = []) => {
    setze(r, s)
    scrollMerker.current = scroll
    if (!MIT_VERLAUF) return
    generation.current += 1
    const eintraege = s.map((_, i) => eintrag(i, r, s.slice(0, i + 1)))
    const d = tiefe.current
    tiefe.current = s.length - 1
    if (d > 0) {
      ruecksetzen.current = eintraege
      history.go(-d)
    } else {
      history.replaceState(eintraege[0], '')
      for (const e of eintraege.slice(1)) history.pushState(e, '')
    }
  }, [setze])

  const zurueck = useCallback(() => {
    const s = aktuell.current.stapel
    if (s.length <= 1) return
    const neu = s.slice(0, -1)
    merkeScroll()
    scrollZiel.current = scrollMerker.current[neu.length - 1] ?? null
    // Sofort umschalten; ein folgendes popstate bringt denselben Stapel und ändert nichts mehr
    setze(aktuell.current.reiter, neu)
    if (!MIT_VERLAUF) return
    const d = tiefe.current
    if (d > 0) {
      tiefe.current = d - 1
      history.back()
    } else history.replaceState(eintrag(0, aktuell.current.reiter, neu), '')
  }, [setze])

  useEffect(() => {
    if (!MIT_VERLAUF) return
    // Nach einem Neuladen liegen ältere Einträge davor: die Tiefe des Eintrags behalten,
    // damit die Tiefe immer dem Abstand zum ersten Eintrag der App entspricht
    tiefe.current = istEintrag(history.state) ? history.state.tiefe : 0
    history.replaceState(eintrag(tiefe.current, aktuell.current.reiter, aktuell.current.stapel), '')
    const beiPop = (e: PopStateEvent) => {
      if (ignoriereNaechstes.current) {
        ignoriereNaechstes.current = false
        return
      }
      const z = ruecksetzen.current
      if (z) {
        ruecksetzen.current = null
        history.replaceState(z[0], '')
        for (const x of z.slice(1)) history.pushState(x, '')
        return
      }
      if (!istEintrag(e.state)) return
      const { reiter: r, stapel: s, tiefe: t } = e.state
      if (e.state.generation !== generation.current) {
        // Eintrag aus einem verlassenen Reiter oder einer früheren Sitzung: zurück an die aktuelle Stelle
        if (t !== tiefe.current) {
          ignoriereNaechstes.current = true
          history.go(tiefe.current - t)
        } else history.replaceState(eintrag(t, aktuell.current.reiter, aktuell.current.stapel), '')
        return
      }
      if (t === tiefe.current && r === aktuell.current.reiter && gleich(s, aktuell.current.stapel)) return
      merkeScroll()
      tiefe.current = t
      scrollZiel.current = scrollMerker.current[s.length - 1] ?? null
      flushSync(() => setze(r, s))
    }
    window.addEventListener('popstate', beiPop)
    return () => window.removeEventListener('popstate', beiPop)
  }, [])

  // Zurück-Wischen auf iPhone/iPad: eigene Geste, die Leiste bleibt stehen (siehe wischen.tsx)
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  const { unterlage, rahmenRef, unterlageRef, schleierRef } = useZurueckWischen({
    kannZurueck: () => {
      const s = aktuell.current.stapel
      return layoutRef.current !== 'breit' && s.length > 1 && !istVollbild(s[s.length - 1])
    },
    ansicht,
    zurueck,
  })
  // Die vorherige Ansicht unter der aktuellen dort zeigen, wo man sie verlassen hat
  useLayoutEffect(() => {
    if (unterlage && unterlageRef.current) unterlageRef.current.scrollTop = scrollMerker.current[stapel.length - 2] ?? 0
  }, [unterlage, unterlageRef])

  // Scrollstand nach dem Zurückgehen wiederherstellen (breit: die Liste links bleibt ohnehin stehen)
  useLayoutEffect(() => {
    if (scrollZiel.current == null) return
    if (layout !== 'breit' && ansicht.current) ansicht.current.scrollTop = scrollZiel.current
    scrollZiel.current = null
  }, [stapel, layout])

  /** Stapel und Scrollstand des offenen Reiters merken, bevor ein anderer Reiter kommt */
  const merkeReiter = () => {
    merkeScroll()
    gemerkt.current[aktuell.current.reiter] = {
      stapel: aktuell.current.stapel,
      scroll: [...scrollMerker.current],
      oben: ansicht.current?.scrollTop ?? 0,
      detail: detailRef.current?.scrollTop ?? 0,
    }
  }

  // Erneutes Tippen auf den aktiven Reiter führt ganz nach oben (bzw. schließt erst eine geöffnete Ansicht).
  // Ein anderer Reiter öffnet sich so, wie man ihn verlassen hat (Stapel und Scrollstand).
  const wechsleReiter = useCallback((r: Reiter) => {
    const alt = aktuell.current.reiter
    if (r === alt) {
      if (aktuell.current.stapel.length === 1) {
        ansicht.current?.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      delete gemerkt.current[r]
      neuBeginnen(r, [START[r]])
      return
    }
    merkeReiter()
    const g = gemerkt.current[r]
    if (g) {
      wiederScroll.current = { oben: g.oben, detail: g.detail }
      neuBeginnen(r, g.stapel, g.scroll)
    } else neuBeginnen(r, [START[r]])
  }, [neuBeginnen])

  // Nach dem Wechsel in einen gemerkten Reiter: Liste bzw. Ansicht (und breit die rechte Seite) dorthin scrollen,
  // wo man sie verlassen hat
  useLayoutEffect(() => {
    const w = wiederScroll.current
    if (!w) return
    wiederScroll.current = null
    if (ansicht.current) ansicht.current.scrollTop = w.oben
    if (detailRef.current) detailRef.current.scrollTop = w.detail
  }, [reiter])

  // Notenmappe, Leinwand und Pult liegen als oberste Ebene bildschirmfüllend über allem; darunter bleibt alles, wie es war
  const oberste = stapel[stapel.length - 1]
  const vollbild = istVollbild(oberste) ? oberste : undefined
  const sicht = useMemo(() => (vollbild ? stapel.slice(0, -1) : stapel), [stapel, vollbild])
  const wurzel = sicht[0]
  const oben = sicht[sicht.length - 1]
  const detail = sicht.length > 1 ? oben : undefined

  const nav = useMemo<Navigation>(
    () => ({
      // Breit: eine neue Ansicht ersetzt die rechte Seite; sonst liegt sie auf dem Stapel
      geh: (a) => {
        const s = aktuell.current.stapel
        if (!breit || istVollbild(a)) vorwaerts([...s, a])
        else if (s.length > 1) ersetzeOben([s[0], a])
        else vorwaerts([s[0], a])
      },
      ersetze: (a) => {
        const s = aktuell.current.stapel
        if (s.length > 1) ersetzeOben([...s.slice(0, -1), a])
        else vorwaerts([...s, a])
      },
      zurueck,
      reiter: wechsleReiter,
      aktiv: reiter,
      inUebungen: (a) => {
        // Den offenen Reiter merken; im Reiter „Übungen“ liegt die Seite dann über der Liste (Zurück führt zur Liste,
        // die dort steht, wo man sie verlassen hat). Daniel, 18.11.2026: am Handy aus „Folien“ in „Übungen“ lesen.
        merkeReiter()
        const g = gemerkt.current.uebungen
        neuBeginnen('uebungen', [START.uebungen, a], [g?.scroll[0] ?? 0])
      },
      zumEinsingen: () => {
        if (aktuell.current.reiter !== 'folien') merkeReiter()
        delete gemerkt.current.folien
        neuBeginnen('folien', [START.folien])
      },
      zurWoche: (datum) => {
        setWoche(wochenAbstand(datum, heute()))
        if (aktuell.current.reiter !== 'woche') merkeReiter()
        delete gemerkt.current.woche
        neuBeginnen('woche', [START.woche])
      },
      woche,
      setWoche,
      vorher: sicht.length > 1 ? sicht[sicht.length - 2] : undefined,
      lieder,
      setLieder,
      uebungen,
      setUebungen,
      layout,
      detail,
    }),
    [woche, wechsleReiter, reiter, sicht, lieder, uebungen, layout, breit, detail, vorwaerts, ersetzeOben, zurueck, neuBeginnen],
  )

  // Die Unterlage beim Zurück-Wischen zeigt die vorherige Ansicht genau so, wie sie nach dem Zurückgehen aussieht
  const navUnten = useMemo<Navigation>(() => {
    const n = stapel.length - 1
    return { ...nav, detail: n > 1 ? stapel[n - 1] : undefined, vorher: n > 1 ? stapel[n - 2] : undefined }
  }, [nav, stapel])

  function zeige(a: Ansicht) {
    switch (a.v) {
      case 'woche':
        return <Woche />
      case 'suche':
        return <Suche evId={a.ev} />
      case 'uebernehmen':
        return <Uebernehmen evId={a.ev} />
      case 'lieder':
        return <Lieder />
      case 'menue':
        return <Menue email={email} />
      case 'wochen':
        return <Wochen />
      case 'ueberblick':
        return <Ueberblick />
      case 'lied':
        return <LiedSeite key={a.id} id={a.id} />
      case 'neu':
        return <LiedNeu />
      case 'uebungen':
        return <Uebungen />
      case 'uebung':
        return <UebungSeite key={a.id} id={a.id} />
      case 'erklaerung':
        return <ErklaerungSeite key={a.id} id={a.id} />
      case 'auswahl':
        return <Auswahl />
      case 'vorbereiten':
        return <Vorbereiten />
      case 'thema':
        return <ThemaSeite key={a.id} id={a.id} />
      case 'familie':
        return <FamilieSeite key={`${a.id}:${a.stufe ?? ''}`} id={a.id} stufe={a.stufe} />
      case 'folien':
        return breit ? <FolienListe /> : <Einsingen />
      case 'einsingen-liste':
        return breit ? <Einsingen fest /> : <FolienListe ueberPlan />
      case 'noten':
      case 'leinwand':
      case 'pult':
        return null
    }
  }

  const schluessel = (a: Ansicht) => `${a.v}-${'ev' in a ? a.ev : 'id' in a ? a.id : ''}`

  return (
    <NavKontext.Provider value={nav}>
      <div className="rahmen">
        <Zustand />
        <div className={`app ${layout}`} inert={!!vollbild}>
          {layout !== 'schmal' && <Leiste aktiv={reiter} onWechsel={wechsleReiter} seitlich />}
          {breit ? (
            <>
              <BereichKontext.Provider value="liste">
                <main className="view liste-bereich" key={schluessel(wurzel)} ref={ansicht}>
                  <div className="inhalt">{zeige(wurzel)}</div>
                </main>
              </BereichKontext.Provider>
              <BereichKontext.Provider value="detail">
                <section className="view detail-bereich" key={detail ? schluessel(detail) : 'leer'} aria-label="Details" ref={detailRef}>
                  <div className="inhalt">{detail ? zeige(detail) : <OhneDetail reiter={reiter} />}</div>
                </section>
              </BereichKontext.Provider>
            </>
          ) : (
            <>
              {/* key: neue Ansicht beginnt oben */}
              <main className="view" key={`${sicht.length}-${schluessel(oben)}`} ref={ansicht}>
                <div className="inhalt">{zeige(oben)}</div>
              </main>
              {unterlage && stapel.length > 1 && (
                // Rahmen in der Größe der Ansicht: die versetzte Unterlage überdeckt nie die Leiste
                <div className="unterlage-rahmen" ref={rahmenRef} style={unterlage} aria-hidden="true" inert>
                  <main
                    className="view unterlage"
                    ref={unterlageRef}
                    style={{ transform: `translateX(${-VERSATZ * unterlage.width}px)` }}
                  >
                    <NavKontext.Provider value={navUnten}>
                      <div className="inhalt">{zeige(stapel[stapel.length - 2])}</div>
                    </NavKontext.Provider>
                  </main>
                  <div className="wisch-schleier" ref={schleierRef} />
                </div>
              )}
            </>
          )}
          {layout === 'schmal' && <Leiste aktiv={reiter} onWechsel={wechsleReiter} />}
        </div>
        {vollbild?.v === 'noten' && <Notenmappe {...vollbild} />}
        {vollbild?.v === 'leinwand' && <Leinwand datum={vollbild.datum} plan={vollbild.plan} />}
        {vollbild?.v === 'pult' && <Pult datum={vollbild.datum} plan={vollbild.plan} />}
      </div>
    </NavKontext.Provider>
  )
}

/** Breit, solange rechts nichts geöffnet ist: was beim Planen neben der Liste hilft */
function OhneDetail({ reiter }: { reiter: Reiter }) {
  switch (reiter) {
    case 'woche':
      return <Wochen fest />
    case 'lieder':
    case 'menue':
      return <Ueberblick fest />
    case 'folien':
      return <Einsingen fest />
    case 'uebungen':
      return <ErstesThema />
    default:
      return (
        <div className="leer-bereich">
          <p>Links eine Übung oder Erklärung wählen, um hier zu lesen.</p>
        </div>
      )
  }
}
