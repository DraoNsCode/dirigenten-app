import { useLayoutEffect, useMemo, useRef } from 'react'
import { Fehlerkarte, HinweisMarke, Seite, Suchfeld, Teil, Zaehlung, Zuletzt } from '../bausteine'
import { kennung, nachKennung, nachPause, STATUS_RANG, STATUS_TEXT, sucheLieder, useDaten, type Lied } from '../daten'
import { LIEDER_ANFANG, useNav, type LiederEinstellung } from '../navigation'
import { zeitraum } from '../statistik'
import { Runter } from '../symbole'
import Filterwahl, { Woerter } from './Filterwahl'

// Reiter „Lieder“: Suche, Herkunft mit einem Tipp, Status und Thema als Auswahl, Sortierung.

const HERKUNFT: [LiederEinstellung['herkunft'], string][] = [
  ['alle', 'Alle'],
  ['D', 'Deutsch'],
  ['R', 'Russisch'],
  ['zettel', 'Zettel'],
]
const STATUS: [LiederEinstellung['status'], string][] = [
  ['alle', 'Alle'],
  ['erlernt', 'Erlernt'],
  ['in_arbeit', 'In Arbeit'],
  ['unbekannt', 'Unbekannt'],
]
/** Auf dem Knopf steht die kurze Fassung, damit die Filter in eine Zeile passen */
const SORTIERUNG_KURZ: Record<LiederEinstellung['sortierung'], string> = {
  haeufigkeit: 'Häufigkeit',
  laengst: 'Lange Pause',
  nummer: 'Nummer',
  titel: 'Titel',
}
const SORTIERUNG: [LiederEinstellung['sortierung'], string][] = [
  ['haeufigkeit', 'Am häufigsten gesungen'],
  ['laengst', 'Am längsten nicht gesungen'],
  ['nummer', 'Nummer'],
  ['titel', 'Titel'],
]

// Scrollposition merken, wenn ein Lied geöffnet wird, und beim Zurückkommen wiederherstellen
let gemerkteScrollposition: number | null = null

export default function Lieder() {
  const nav = useNav()
  const daten = useDaten()
  const e = nav.lieder
  const setze = (teil: Partial<LiederEinstellung>) => nav.setLieder({ ...e, ...teil })
  const istAnfang = JSON.stringify(e) === JSON.stringify(LIEDER_ANFANG)
  const filterAktiv = e.herkunft !== 'alle' || e.status !== 'alle' || e.thema !== 'alle'
  const wurzel = useRef<HTMLDivElement>(null)

  const passt = useMemo(() => {
    return (l: Lied) =>
      (e.herkunft === 'alle' ||
        (e.herkunft === 'zettel' ? !l.im_buch : l.im_buch && l.sprache === e.herkunft)) &&
      (e.status === 'alle' || l.status === e.status) &&
      (e.thema === 'alle' || l.kategorie_id === e.thema)
  }, [e.herkunft, e.status, e.thema])

  const sortiert = useMemo(() => {
    const { anzahl, zuletzt } = daten.statistik
    const rang = (l: Lied) => STATUS_RANG[l.status] ?? 9
    const vergleich: Record<LiederEinstellung['sortierung'], (a: Lied, b: Lied) => number> = {
      // häufigste oben; bei gleicher Häufigkeit erlernt, in Arbeit, unbekannt; dann Nummer
      haeufigkeit: (a, b) =>
        (anzahl.get(b.id) ?? 0) - (anzahl.get(a.id) ?? 0) || rang(a) - rang(b) || nachKennung(a, b),
      // erlernte zuerst; innerhalb: nie gesungen, dann am längsten her; dann Nummer
      laengst: (a, b) =>
        rang(a) - rang(b) || nachPause(zuletzt)(a, b),
      nummer: nachKennung,
      titel: (a, b) => a.titel.localeCompare(b.titel, 'de') || nachKennung(a, b),
    }
    return [...daten.liederListe].sort(vergleich[e.sortierung])
  }, [daten.liederListe, daten.statistik, e.sortierung])

  const suche = e.suche.trim()
  const treffer = suche ? sucheLieder(daten.liederListe, suche) : []
  const liste = suche ? treffer.filter(passt) : sortiert.filter(passt)
  const weitere = suche && filterAktiv ? treffer.filter((l) => !passt(l)) : []

  useLayoutEffect(() => {
    if (daten.stand.art !== 'bereit' || gemerkteScrollposition === null) return
    const view = wurzel.current?.closest('.view')
    if (view) view.scrollTop = gemerkteScrollposition
    gemerkteScrollposition = null
  }, [daten.stand.art])

  function oeffne(l: Lied) {
    // Im breiten Modus bleibt die Liste links stehen; nur sonst die Position merken
    if (nav.layout !== 'breit') gemerkteScrollposition = wurzel.current?.closest('.view')?.scrollTop ?? null
    nav.geh({ v: 'lied', id: l.id })
  }
  const gewaehlt = nav.detail?.v === 'lied' ? nav.detail.id : undefined

  const gesamt = daten.liederListe.length
  const zaehler = suche
    ? `${liste.length} Treffer`
    : filterAktiv
      ? `${liste.length} von ${gesamt}`
      : `${gesamt} Lieder`

  return (
    <div ref={wurzel} className="wischflaeche">
      <Seite
        titel="Lieder"
        bild="liederbuch"
        buehne={
          <Suchfeld
            name="Lieder durchsuchen"
            platzhalter="Nummer oder Titel"
            wert={e.suche}
            onWert={(suche) => setze({ suche })}
          />
        }
      >
        <div className="filter">
          <Woerter name="Herkunft" wert={e.herkunft} optionen={HERKUNFT} onWahl={(w) => setze({ herkunft: w as LiederEinstellung['herkunft'] })} />
          <div className="woerter">
            <Filterwahl name="Status" wert={e.status} optionen={STATUS} onWahl={(w) => setze({ status: w as LiederEinstellung['status'] })} />
            <Filterwahl
              name="Thema"
              wert={e.thema === 'alle' ? 'alle' : String(e.thema)}
              optionen={[['alle', 'Alle'], ...daten.themen.map((t): [string, string] => [String(t.id), t.name])]}
              onWahl={(w) => setze({ thema: w === 'alle' ? 'alle' : Number(w) })}
            />
            {!suche && (
              <label className="wort">
                <span>{SORTIERUNG_KURZ[e.sortierung]}</span>
                <Runter />
                <select
                  aria-label="Sortierung"
                  value={e.sortierung}
                  onChange={(ev) => setze({ sortierung: ev.target.value as LiederEinstellung['sortierung'] })}
                >
                  {SORTIERUNG.map(([k, t]) => (
                    <option key={k} value={k}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {daten.stand.art === 'bereit' && (
            <div className="filterfuss">
              <span>
                {zaehler}
                {istAnfang && `, gezählt ${zeitraum(daten.statistik.quartale)}`}
              </span>
              {!istAnfang && (
                <button className="textbtn light" type="button" onClick={() => nav.setLieder(LIEDER_ANFANG)}>
                  Zurücksetzen
                </button>
              )}
            </div>
          )}
        </div>

        {daten.stand.art === 'laedt' && <p className="note">Lädt …</p>}
        {daten.stand.art === 'fehler' && <Fehlerkarte text={daten.stand.text} nochmal={daten.neuLaden} />}
        {daten.stand.art === 'bereit' && (
          <>
            <ul className="list" aria-label="Liedliste">
              {liste.map((l) => (
                <LiedZeile key={l.id} lied={l} onOeffne={oeffne} gewaehlt={l.id === gewaehlt} />
              ))}
              {liste.length === 0 && (
                <li>
                  <p className="empty liste-leer">
                    {suche
                      ? weitere.length
                        ? 'Keine Treffer mit diesen Filtern.'
                        : 'Keine Treffer.'
                      : 'Keine Lieder für diese Auswahl.'}
                  </p>
                </li>
              )}
            </ul>
            {weitere.length > 0 && (
              <Teil titel="Weitere Treffer">
                <ul className="list">
                  {weitere.map((l) => (
                    <LiedZeile key={l.id} lied={l} onOeffne={oeffne} gewaehlt={l.id === gewaehlt} />
                  ))}
                </ul>
              </Teil>
            )}
          </>
        )}
      </Seite>
    </div>
  )
}

/** Ein Lied in einer Liste: Nummer, Titel, wann zuletzt, rechts die Zählung */
export function LiedZeile({ lied, onOeffne, gewaehlt }: { lied: Lied; onOeffne: (l: Lied) => void; gewaehlt?: boolean }) {
  const daten = useDaten()
  const hinweise = daten.offeneHinweise.get(lied.id) ?? 0
  const jeGesungen = daten.statistik.zuletzt.has(lied.id) || daten.statistik.geplant.has(lied.id)
  const zaehlt = lied.status === 'erlernt' || jeGesungen
  return (
    <li className={lied.status === 'unbekannt' ? 'dim' : undefined}>
      <button className="listbtn" type="button" aria-current={gewaehlt ? 'true' : undefined} onClick={() => onOeffne(lied)}>
        <span className="num">{kennung(lied)}</span>
        <span className="main">
          <span className="title">{lied.titel}</span>
          <span className="meta">
            {lied.status !== 'erlernt' && <span className="vermerk">{STATUS_TEXT[lied.status] ?? lied.status}</span>}
            {zaehlt && <Zuletzt liedId={lied.id} />}
            <HinweisMarke n={hinweise} />
          </span>
        </span>
        {zaehlt && <Zaehlung liedId={lied.id} />}
      </button>
    </li>
  )
}
