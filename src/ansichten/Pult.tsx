import { useEffect, useMemo, useRef, useState } from 'react'
import { useWachbleiben } from '../bildschirm'
import { andereStufe, springe, weiter, zurueck } from '../einsingen/ablauf'
import NotenAnsicht from '../einsingen/NotenAnsicht'
import { useAblauf } from '../einsingen/verbindung'
import { ausIso, tagKurz } from '../kalender'
import { useNav } from '../navigation'
import { Haken, Kreuz, Links, MenueSymbol, Rechts, Runter } from '../symbole'
import { useInhalt } from '../themen/daten'
import { einheitName, fuersPult, stufenVon, wahlAus } from '../themen/folie'
import { Ansage, METRONOM_PHASEN, Pruefen } from './FamilieSeite'

// Einsingen leiten, mit dem Handy auf dem Notenpult (Daniel, 02.01.2027: zum Ausprobieren live): zu jeder Übung, was der Dirigent sagt,
// der Ausgangston und woran er hört, dass es gelingt. Unten geht es weiter. Ist am Laptop „Vorführen“ offen, wechselt dort die
// Folie mit, und umgekehrt (einsingen/verbindung.ts). Ohne Laptop oder ohne Netz läuft es genauso, nur eben allein.
// Auf den Knöpfen steht, was als Nächstes kommt, damit niemand auf gut Glück tippt.

export default function Pult({ datum, plan }: { datum: string; plan: string[] }) {
  const nav = useNav()
  const { stand } = useInhalt()
  const d = stand.art === 'bereit' ? stand.d : null
  const { stelle, bewege, leinwandDa } = useAblauf(datum, plan, 'pult')
  const [liste, setListe] = useState(false)
  const [tonPlatz, setTonPlatz] = useState<HTMLElement | null>(null)
  const blatt = useRef<HTMLDivElement>(null)
  useWachbleiben()

  const n = stelle.plan.length
  const teile = (s: string) => {
    const w = wahlAus(s)
    return { w, f: d?.familie.get(w.familie) }
  }
  const jetzt = stelle.einheit === null ? null : teile(stelle.einheit)
  const f = jetzt?.f
  const angaben = useMemo(() => (f && jetzt ? fuersPult(f, jetzt.w.einheit) : undefined), [f, jetzt?.w.einheit])

  // Jede Übung beginnt oben; der gewählte Eintrag der Liste schließt sie
  useEffect(() => {
    blatt.current?.scrollTo({ top: 0 })
    setListe(false)
  }, [stelle.einheit, stelle.pos])

  // Tastatur am Tablet, Pedal
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') bewege(weiter)
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') bewege(zurueck)
      else if (e.key === 'Escape') nav.zurueck()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', taste)
    return () => window.removeEventListener('keydown', taste)
  }, [bewege, nav])

  const stufen = f ? stufenVon(f) : []
  const i = stelle.einheit === null ? -1 : stufen.indexOf(stelle.einheit)
  const stufenKnopf = (schritt: 1 | -1) => {
    const ziel = i < 0 ? undefined : stufen[i + schritt]
    return (
      <button type="button" className="leiten-stufe" disabled={!ziel} onClick={() => bewege((s) => andereStufe(s, stufen, schritt))}>
        <span className={schritt > 0 ? 'gekippt' : undefined}>
          <Runter size={18} />
        </span>
        <span>
          <b>{schritt > 0 ? 'Schwerer' : 'Leichter'}</b>
          {ziel && f && <small>{einheitName(f, wahlAus(ziel).einheit).replace(/^Stufe \d+ · /, '')}</small>}
        </span>
      </button>
    )
  }

  /** „Dreiklang“; bei einer weiteren Stufe derselben Übung deren Name */
  const naechste = stelle.plan[stelle.pos + 1]
  const naechsterName = () => {
    if (!naechste) return 'Deckfolie, dann fertig'
    const t = teile(naechste)
    if (!t.f) return ''
    return t.w.familie === jetzt?.w.familie ? einheitName(t.f, t.w.einheit) : t.f.name
  }

  const amAnfang = stelle.pos < 0
  const amEnde = stelle.pos >= n
  const uebersicht = liste || amAnfang || amEnde

  return (
    <div className="leiten" role="dialog" aria-modal="true" aria-label="Einsingen leiten">
      <div className="buehne">
        <div className="innen">
          <div className="leiten-kopf">
            <button type="button" className="iconbtn" aria-label="Schließen" onClick={nav.zurueck}>
              <Kreuz size={20} />
            </button>
            <button type="button" className="leiten-ort" aria-expanded={uebersicht} disabled={amAnfang || amEnde} onClick={() => setListe(!liste)}>
              <MenueSymbol size={18} />
              {amAnfang || amEnde ? `${n} Übungen` : `${stelle.pos + 1} von ${n}`}
            </button>
            <span className={'leiten-leinwand' + (leinwandDa ? ' da' : '')} role="status">
              {leinwandDa ? 'Leinwand läuft mit' : 'ohne Leinwand'}
            </span>
          </div>
          <h1>{uebersicht ? (amEnde ? 'Einsingen beendet' : 'Einsingen') : f?.name}</h1>
          <div className="leiten-unter">
            <p className="unter">{uebersicht ? `Probe, ${tagKurz(ausIso(datum))}` : f && jetzt && einheitName(f, jetzt.w.einheit)}</p>
            <div ref={setTonPlatz} />
          </div>
        </div>
      </div>

      <div className="blatt" ref={blatt}>
        <div className="innen">
          {!d && <p className="note">{stand.art === 'fehler' ? 'Die Übungen konnten nicht geladen werden.' : 'Lädt …'}</p>}

          {d && uebersicht && (
            <>
              <ol className="list">
                {stelle.plan.map((s, nr) => {
                  const t = teile(s)
                  return (
                    <li key={s}>
                      <button
                        type="button"
                        className="listbtn"
                        aria-current={nr === stelle.pos ? 'true' : undefined}
                        onClick={() => {
                          bewege((x) => springe(x, nr))
                          setListe(false)
                        }}
                      >
                        <span className="num leiten-nr">{nr + 1}</span>
                        <span className="main">
                          <span className="title">{t.f?.name ?? s}</span>
                          {t.f && <span className="meta">{einheitName(t.f, t.w.einheit)}</span>}
                        </span>
                        {nr < stelle.pos && <Haken size={18} />}
                      </button>
                    </li>
                  )
                })}
              </ol>
              {!leinwandDa && !amEnde && (
                <p className="note">Für die Leinwand am Laptop „Einsingen“ öffnen und auf „Vorführen“ klicken. Die Folien schalten dann von hier aus mit.</p>
              )}
            </>
          )}

          {d && !uebersicht && f && angaben && (
            <div className="ein-teil">
              {angaben.aenderung && (
                <div className="leiten-aenderung">
                  <span className="th-marke">Was sich ändert</span>
                  <p>{angaben.aenderung}</p>
                </div>
              )}
              {angaben.ansage && <Ansage text={angaben.ansage} marke={angaben.ansageVonGrund ? 'Ansage der Grundübung' : 'Ansage'} />}
              {angaben.noten && (
                <NotenAnsicht key={stelle.einheit} abc={angaben.noten} hinweis={angaben.notenHinweis} lage={angaben.lage} mitMetronom={METRONOM_PHASEN.includes(f.phase)} tonPlatz={tonPlatz} />
              )}
              <Pruefen a={angaben} />
            </div>
          )}
        </div>
      </div>

      <div className="leiten-leiste">
        <div className="innen">
          {!uebersicht && stufen.length > 1 && (
            <div className="leiten-stufen">
              {stufenKnopf(-1)}
              {stufenKnopf(1)}
            </div>
          )}
          <div className="leiten-weiter">
            <button type="button" className="rundbtn" aria-label="Zurück zur vorigen Übung" disabled={amAnfang} onClick={() => bewege(zurueck)}>
              <Links />
            </button>
            {amEnde ? (
              <button type="button" className="primary" onClick={nav.zurueck}>
                Schließen
              </button>
            ) : (
              <button type="button" className="primary" onClick={() => bewege(weiter)}>
                <span>
                  <b>{amAnfang ? 'Beginnen' : naechste ? 'Weiter' : 'Zum Schluss'}</b>
                  <small>{naechsterName()}</small>
                </span>
                <Rechts size={20} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
