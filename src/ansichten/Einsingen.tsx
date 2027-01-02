import { useEffect, useRef, useState, type RefObject } from 'react'
import { Seite } from '../bausteine'
import { useDaten } from '../daten'
import { abzeichnen, folienbilder } from '../einsingen/folienbilder'
import Export from '../einsingen/Export'
import type { Folie } from '../einsingen/folie'
import { ausIso, heute, iso, kurzDatum, tagKurz, wochenAbstand } from '../kalender'
import { useMeldung } from '../meldung'
import { useNav } from '../navigation'
import { Folien, Kreuz, Links, Plus, Rechts, Stimmgabel } from '../symbole'
import { useThemenAuswahl } from '../themen/auswahl'
import { useInhalt } from '../themen/daten'
import { einheitName, folienFolge, folieVon, gleicheFolieWieDavor, wahlAus } from '../themen/folie'
import { probeNeben } from '../themen/plan'
import { useZiehen, vorschau, type Geist as GeistDaten, type Zug } from './ziehen'

// Einsingen: der Plan einer Probe, für alle Dirigenten derselbe (Daniel, 02.01.2027: zum Ausprobieren live; löst die Auswahl für den
// PDF-Export ab). Steht für eine Probe noch nichts fest, beginnt sie mit den Übungen vom letzten Mal; man tauscht nur aus.
// - Am Laptop führt „Vorführen“ die Folien bildschirmfüllend vor (Leinwand.tsx). Jede Zeile zeigt dort schon ihre Folie.
// - Am Handy öffnet „Einsingen leiten“ das Pult: Ansage, Ausgangston, „Gelingt, wenn“ (Pult.tsx). Beide laufen zusammen.
// - Das PDF bleibt als Reserve.
// Breit steht der Plan rechts neben der Liste zum Auswählen (fest). Die Reihenfolge ändert man per Ziehen wie im Wochenplan
// (Finger: lange drücken; Maus: ziehen) – Daniel, 16.11.2026.

const LISTE = 'auswahl'
const fingerGeraet = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/** „Nächste Probe“, „Probe in 2 Wochen“, „Probe vor 3 Wochen“ */
function probeWort(datum: string, naechste: string): string {
  if (datum === naechste) return datum === iso(heute()) ? 'Heute ist Probe' : 'Nächste Probe'
  const w = wochenAbstand(ausIso(datum), heute())
  if (w === 0) return 'Probe diese Woche'
  return `Probe ${w > 0 ? 'in' : 'vor'} ${Math.abs(w) === 1 ? 'einer Woche' : `${Math.abs(w)} Wochen`}`
}

export default function Einsingen({ fest }: { fest?: boolean }) {
  const nav = useNav()
  const daten = useDaten()
  const { stand, neuLaden } = useInhalt()
  const plan = useThemenAuswahl()
  const d = stand.art === 'bereit' ? stand.d : null
  const zeige = useMeldung()
  const n = plan.schluessel.length
  const probe = ausIso(plan.datum)
  const bereit = d && daten.stand.art === 'bereit'

  // Andere Dirigenten planen mit: beim Öffnen den neuesten Stand holen, damit niemand auf einem alten weiterarbeitet
  useEffect(() => {
    if (Date.now() - (daten.geladenUm ?? 0) > 10_000) void daten.neuLaden()
  }, [])

  /** Plan ändern und anbieten, das zurückzunehmen */
  function mitRueckgaengig(text: string, aendern: () => void) {
    const { schluessel, datum } = plan
    aendern()
    zeige(text, { aktion: { text: 'Rückgängig', tun: () => plan.setzen(schluessel, datum) } })
  }

  /** Mit der Tastatur umsortieren: Alt und Pfeil hoch oder runter */
  function rueckeMitTaste(e: React.KeyboardEvent, s: string) {
    const schritt = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (!e.altKey || !schritt) return
    e.preventDefault()
    const stelle = plan.schluessel.indexOf(s) + schritt
    if (stelle < 0 || stelle >= n) return
    const neu = plan.schluessel.filter((x) => x !== s)
    neu.splice(stelle, 0, s)
    plan.ordnen(neu)
    zeige(`An Stelle ${stelle + 1} von ${n}`)
  }

  const flaeche = useRef<HTMLDivElement>(null)
  const { zug, geist, geistRef, griff } = useZiehen<string>(flaeche, (z: Zug<string>) => {
    const neu = vorschau(z, LISTE, plan.schluessel)
    if (neu.some((s, i) => s !== plan.schluessel[i])) plan.ordnen(neu)
  })

  const punkt = (s: string) => {
    const w = wahlAus(s)
    const f = d?.familie.get(w.familie)
    return { s, w, f, folie: f ? folieVon(f, w.einheit) : undefined }
  }
  // Angezeigt wird während des Ziehens schon die neue Reihenfolge; vorgeführt wird die gespeicherte
  const punkte = vorschau(zug, LISTE, plan.schluessel).map(punkt)
  const gleich = gleicheFolieWieDavor(punkte.map((p) => p.folie))
  const gespeichert = plan.schluessel.map(punkt)
  const folien = folienFolge(gespeichert.map((p) => p.folie))
  const vorhanden = gespeichert.filter((p) => p.folie).map((p) => p.s)

  function vorfuehren() {
    // Das Vollbild erlaubt der Browser nur direkt beim Klick
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {})
    plan.sichern()
    nav.geh({ v: 'leinwand', datum: plan.datum, plan: vorhanden })
  }
  function leiten() {
    plan.sichern()
    nav.geh({ v: 'pult', datum: plan.datum, plan: vorhanden })
  }

  const breit = nav.layout === 'breit'
  const knoepfe = bereit && vorhanden.length > 0 && (
    <div className="btnrow">
      <button className="primary kurz" type="button" onClick={breit ? vorfuehren : leiten}>
        {breit ? <Folien size={20} /> : <Stimmgabel size={20} />}
        {breit ? 'Vorführen' : 'Einsingen leiten'}
      </button>
      {/* Tablet: kann beides sein, Pult oder Gerät an der Leinwand */}
      {nav.layout === 'mittel' && (
        <button className="ghost" type="button" onClick={vorfuehren}>
          <Folien size={18} />
          Vorführen
        </button>
      )}
      {breit && (
        <button className="ghost" type="button" onClick={leiten}>
          <Stimmgabel size={18} />
          Einsingen leiten
        </button>
      )}
    </div>
  )

  const probenwahl = (
    <div className="wochenwahl probenwahl">
      <button className="iconbtn" type="button" aria-label="Vorige Probe" onClick={() => plan.setDatum(probeNeben(plan.datum, -1))}>
        <Links />
      </button>
      <span className="wann" aria-live="polite">
        {probeWort(plan.datum, plan.naechste)}
      </span>
      <button className="iconbtn" type="button" aria-label="Nächste Probe" onClick={() => plan.setDatum(probeNeben(plan.datum, 1))}>
        <Rechts />
      </button>
    </div>
  )

  const hinzufuegen = !breit && (
    <button className={n ? 'ghost' : 'primary kurz'} type="button" onClick={() => nav.geh({ v: 'einsingen-liste' })}>
      <Plus size={18} />
      Übung hinzufügen
    </button>
  )

  return (
    <Seite
      kopfzeile={probenwahl}
      titel={fest ? `Einsingen am ${kurzDatum(probe)}` : 'Einsingen'}
      unter={
        <>
          {!fest && `Probe, ${tagKurz(probe)}`}
          {fest && bereit && (n === 1 ? '1 Übung' : `${n} Übungen`)}
        </>
      }
      bild={fest ? undefined : 'pult'}
      buehne={knoepfe || undefined}
    >
      {!bereit && (
        <p className="note">{stand.art === 'fehler' ? 'Die Übungen konnten nicht geladen werden.' : daten.stand.art === 'fehler' ? 'Der Plan konnte nicht geladen werden.' : 'Lädt …'}</p>
      )}
      {stand.art === 'fehler' && (
        <button className="textbtn" type="button" onClick={neuLaden}>
          Noch einmal versuchen
        </button>
      )}

      {bereit && n === 0 && (
        <>
          <p className="empty">{plan.datum < plan.naechste ? 'Für diese Probe steht kein Einsingen fest.' : `Noch keine Übungen.${breit ? ' Links bei einer Übung die Grundübung (G) oder eine Stufe antippen.' : ''}`}</p>
          {hinzufuegen}
        </>
      )}

      {bereit && n > 0 && (
        <>
          {!plan.gespeichert && (
            <p className="plan-vorschlag">{plan.vom ? `Übernommen von der Probe am ${kurzDatum(ausIso(plan.vom))} Tausche aus, was anders sein soll.` : 'Übernommen aus der bisherigen Auswahl auf diesem Gerät.'}</p>
          )}
          <div ref={flaeche}>
            <ol className={'auswahl-liste' + (breit ? ' mit-folien' : '')} data-zug-liste={LISTE} data-zug-art={LISTE}>
              {punkte.map((p, i) => (
                <li
                  key={p.s}
                  className={'auswahl-punkt' + (zug?.id === p.s ? ' platzhalter' : '')}
                  data-zug-zeile={p.s}
                  {...griff({ id: p.s, von: LISTE, art: LISTE, startIndex: plan.schluessel.indexOf(p.s) })}
                >
                  <span className="num">{i + 1}</span>
                  {breit && <Folienbild folie={p.folie} datum={probe} />}
                  <div className="main">
                    <button
                      type="button"
                      className="auswahl-titel"
                      disabled={!p.folie}
                      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                      onKeyDown={(e) => rueckeMitTaste(e, p.s)}
                      onClick={() => {
                        const a = { v: 'familie' as const, id: p.w.familie, stufe: p.w.einheit }
                        if (breit) nav.geh(a)
                        else nav.inUebungen(a)
                      }}
                    >
                      {p.f && p.folie ? p.f.name : `${p.s} (nicht mehr vorhanden)`}
                    </button>
                    {p.f && p.folie && (
                      <span className="meta">
                        {[p.f.phase, einheitName(p.f, p.w.einheit), gleich[i] && 'gleiche Folie wie davor'].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </div>
                  <div className="auswahl-knoepfe">
                    <button
                      type="button"
                      className="xbtn"
                      aria-label={`${p.f?.name ?? p.s} aus dem Plan nehmen`}
                      onClick={() => mitRueckgaengig(`${p.f?.name ?? 'Übung'} aus dem Plan genommen`, () => plan.entfernen(p.s))}
                    >
                      <Kreuz />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          {geist && <Geist geist={geist} geistRef={geistRef} nummer={(zug?.index ?? 0) + 1} />}

          <div className="btnrow">
            {hinzufuegen}
            <button className="ghost plain" type="button" onClick={() => mitRueckgaengig('Plan geleert', plan.leeren)}>
              Plan leeren
            </button>
          </div>
          <p className="note">
            {n > 1 && (fingerGeraet() ? 'Lange drücken verschiebt eine Übung. ' : 'Übungen lassen sich mit der Maus verschieben oder mit Alt und den Pfeiltasten. ')}
            {breit
              ? 'Beim Vorführen schalten die Pfeiltasten: rechts die nächste Übung, hoch eine schwerere Stufe. Ist am Handy „Einsingen leiten“ offen, geht es auch von dort.'
              : 'Ist am Laptop „Vorführen“ offen, schaltet „Einsingen leiten“ die Folien dort mit.'}
          </p>
          {folien.length > 0 && (
            <Export
              kennung={`${plan.datum} ${plan.schluessel.join(',')}`}
              probe={probe}
              erzeuge={async (fortschritt) =>
                (await import('../einsingen/folien')).folienPdf(folien, fortschritt, undefined, { titel: 'Chorprobe', datum: probe })
              }
            />
          )}
        </>
      )}
    </Seite>
  )
}

/** Kleine Vorschau der Folie, genau wie auf der Leinwand */
function Folienbild({ folie, datum }: { folie: Folie | undefined; datum: Date }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [da, setDa] = useState(false)
  const inhalt = JSON.stringify(folie)
  const tag = datum.getTime()
  useEffect(() => {
    if (!folie) return
    let aktiv = true
    folienbilder(datum)
      .bild(folie, 480)
      .then((b) => {
        if (!aktiv || !canvas.current) return
        abzeichnen(canvas.current, b)
        setDa(true)
      })
      .catch(() => {})
    return () => {
      aktiv = false
    }
  }, [inhalt, tag])
  return <canvas className={'plan-folie' + (da ? ' da' : '')} ref={canvas} width={480} height={270} aria-hidden="true" />
}

/** Die gezogene Übung, die unter Finger oder Maus schwebt */
function Geist({ geist, geistRef, nummer }: { geist: GeistDaten<string>; geistRef: RefObject<HTMLDivElement | null>; nummer: number }) {
  const { stand } = useInhalt()
  const w = wahlAus(geist.id)
  const f = stand.art === 'bereit' ? stand.d.familie.get(w.familie) : undefined
  return (
    <div
      ref={geistRef}
      className="zug-geist auswahl"
      aria-hidden="true"
      style={{ top: geist.top, left: geist.left - 12, width: geist.width + 24 }}
    >
      <span className="num">{nummer}</span>
      <span className="title">{f ? `${f.name} · ${einheitName(f, w.einheit)}` : geist.id}</span>
    </div>
  )
}
