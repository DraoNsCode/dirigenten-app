import { useLayoutEffect, useMemo, useRef } from 'react'
import { Fehlerkarte, Seite, Suchfeld, Teil } from '../bausteine'
import { normal } from '../daten'
import { UEBUNGEN_ANFANG, useNav, type UebungenEinstellung } from '../navigation'
import { Haken, Links, Rechts } from '../symbole'
import { AuswahlLeiste } from '../uebungen/Teile'
import { STAND_TEXT, passtSuche, schwierigkeiten, schwierigkeitText, vergleich, type Eintrag } from '../uebungen/anzeige'
import { useSammlung, type Sammlung } from '../uebungen/sammlung'
import { useAuswahl } from '../uebungen/auswahl'
import Filterwahl from './Filterwahl'

// Bisherige Übungssammlung (übergangsweise über das Menü erreichbar, kein eigener Reiter mehr): alle Einträge, nach Gruppe und Bereich geordnet,
// mit Suche und Filtern (Bereich, Schwierigkeit, Stand, Art).

const SCHWIERIGKEIT: [UebungenEinstellung['schwierigkeit'], string][] = [
  ['alle', 'Alle'],
  ['1', 'Leicht'],
  ['2', 'Mittel'],
  ['3', 'Anspruchsvoll'],
]
const STAND: [UebungenEinstellung['stand'], string][] = [
  ['alle', 'Alle'],
  ['entwurf', 'Entwurf'],
  ['abgenommen', 'Abgenommen'],
  ['ueberarbeiten', 'Überarbeiten'],
]
const ART: [UebungenEinstellung['art'], string][] = [
  ['alle', 'Alle'],
  ['uebung', 'Übungen'],
  ['erklaerung', 'Erklärungen'],
]

// Scrollposition merken, wenn ein Eintrag geöffnet wird, und beim Zurückkommen wiederherstellen
let gemerkteScrollposition: number | null = null

type Abschnitt = { gruppe: string; bereich: string; nr: number; eintraege: Eintrag[] }

function abschnitte(s: Sammlung, e: UebungenEinstellung): Abschnitt[] {
  const q = normal(e.suche.trim())
  const alle: Eintrag[] = [
    ...[...s.erklaerungen.values()].map((x): Eintrag => ({ art: 'erklaerung', e: x })),
    ...[...s.uebungen.values()].map((x): Eintrag => ({ art: 'uebung', e: x })),
  ]
  const passend = alle.filter(
    (x) =>
      (e.art === 'alle' || x.art === e.art) &&
      (e.stand === 'alle' || x.e.stand === e.stand) &&
      (e.bereich === 'alle' || x.e.bereiche.includes(e.bereich)) &&
      (e.schwierigkeit === 'alle' || (x.art === 'uebung' && schwierigkeiten(x.e).includes(Number(e.schwierigkeit)))) &&
      passtSuche(x, q),
  )
  // Einordnen unter dem Hauptbereich (bzw. dem gefilterten Bereich)
  const proBereich = new Map<string, Eintrag[]>()
  for (const x of passend) {
    const b = e.bereich !== 'alle' ? e.bereich : x.e.bereiche[0]
    const liste = proBereich.get(b)
    if (liste) liste.push(x)
    else proBereich.set(b, [x])
  }
  const r: Abschnitt[] = []
  for (const g of s.gruppen) {
    for (const b of g.bereiche) {
      const liste = proBereich.get(b.id)
      if (liste?.length) r.push({ gruppe: `${g.id} · ${g.name}`, bereich: b.name, nr: b.nr, eintraege: liste.sort(vergleich) })
    }
  }
  return r
}

export default function Uebungen() {
  const nav = useNav()
  const { stand, neuLaden } = useSammlung()
  const e = nav.uebungen
  const setze = (teil: Partial<UebungenEinstellung>) => nav.setUebungen({ ...e, ...teil })
  const istAnfang = JSON.stringify(e) === JSON.stringify(UEBUNGEN_ANFANG)
  const wurzel = useRef<HTMLDivElement>(null)
  const sammlung = stand.art === 'bereit' ? stand.s : null
  const auswahl = useAuswahl()
  const ausgewaehlt = new Set(auswahl.punkte.map((p) => `${p.art}:${p.id}`))

  const liste = useMemo(() => (sammlung ? abschnitte(sammlung, e) : []), [sammlung, e])
  const anzahl = liste.reduce((n, a) => n + a.eintraege.length, 0)
  const gesamt = sammlung ? sammlung.uebungen.size + sammlung.erklaerungen.size : 0
  const gefiltert = !istAnfang

  useLayoutEffect(() => {
    if (stand.art !== 'bereit' || gemerkteScrollposition === null) return
    const view = wurzel.current?.closest('.view')
    if (view) view.scrollTop = gemerkteScrollposition
    gemerkteScrollposition = null
  }, [stand.art])

  function oeffne(x: Eintrag) {
    if (nav.layout !== 'breit') gemerkteScrollposition = wurzel.current?.closest('.view')?.scrollTop ?? null
    nav.geh(x.art === 'uebung' ? { v: 'uebung', id: x.e.id } : { v: 'erklaerung', id: x.e.id })
  }
  const gewaehlt = nav.detail && (nav.detail.v === 'uebung' || nav.detail.v === 'erklaerung') ? `${nav.detail.v}:${nav.detail.id}` : ''

  // Bereichsauswahl nach Gruppen
  const bereichGruppen = sammlung
    ? sammlung.gruppen.map((g) => ({
        name: `${g.id} · ${g.name}`,
        optionen: g.bereiche.map((b): [string, string] => [b.id, `${b.nr} ${b.name}`]),
      }))
    : []

  return (
    <div ref={wurzel} className="wischflaeche">
      <Seite
        kopfzeile={
          <button className="back" type="button" onClick={() => nav.reiter('menue')}>
            <Links size={20} />
            Menü
          </button>
        }
        titel="Bisherige Übungssammlung"
        buehne={
          <Suchfeld name="Übungen durchsuchen" platzhalter="Titel, Stichwort oder Thema" wert={e.suche} onWert={(suche) => setze({ suche })} />
        }
      >
      <div className="filter">
        <div className="woerter">
          <Filterwahl name="Bereich" wert={e.bereich} gruppen={bereichGruppen} onWahl={(w) => setze({ bereich: w })} />
          <Filterwahl
            name="Schwierigkeit"
            wert={e.schwierigkeit}
            optionen={SCHWIERIGKEIT}
            onWahl={(w) => setze({ schwierigkeit: w as UebungenEinstellung['schwierigkeit'] })}
          />
          <Filterwahl name="Stand" wert={e.stand} optionen={STAND} onWahl={(w) => setze({ stand: w as UebungenEinstellung['stand'] })} />
          <Filterwahl name="Art" wert={e.art} optionen={ART} onWahl={(w) => setze({ art: w as UebungenEinstellung['art'] })} />
        </div>
        <div className="filterfuss">
          <span>{sammlung ? (gefiltert ? `${anzahl} von ${gesamt}` : `${gesamt} Einträge`) : ''}</span>
          {gefiltert && (
            <button className="textbtn light" type="button" onClick={() => nav.setUebungen(UEBUNGEN_ANFANG)}>
              Zurücksetzen
            </button>
          )}
        </div>
      </div>

      {(stand.art === 'leer' || stand.art === 'laedt') && <p className="note">Lädt …</p>}
      {stand.art === 'fehler' &&
        (stand.fehlt ? (
          <Teil titel="Noch keine Übungen">
            <p>Die Übungssammlung ist noch nicht hochgeladen.</p>
            <button className="textbtn" type="button" onClick={neuLaden}>
              Noch einmal versuchen
            </button>
          </Teil>
        ) : (
          <Fehlerkarte text={stand.text} nochmal={neuLaden} />
        ))}

      {sammlung && (
        <>
          {liste.map((a, i) => (
            <section className="abschnitt" key={a.nr}>
              {(i === 0 || liste[i - 1].gruppe !== a.gruppe) && <p className="gruppe-titel">{a.gruppe}</p>}
              <h3>
                {a.nr} {a.bereich}
              </h3>
              <ul className="list">
                {a.eintraege.map((x) => (
                  <EintragZeile
                    key={`${x.art}:${x.e.id}`}
                    x={x}
                    onOeffne={oeffne}
                    gewaehlt={gewaehlt === `${x.art}:${x.e.id}`}
                    inAuswahl={ausgewaehlt.has(`${x.art}:${x.e.id}`)}
                  />
                ))}
              </ul>
            </section>
          ))}
          {liste.length === 0 && <p className="empty liste-leer">Keine Einträge für diese Auswahl.</p>}
        </>
      )}
      <AuswahlLeiste />
      </Seite>
    </div>
  )
}

function EintragZeile({ x, onOeffne, gewaehlt, inAuswahl }: { x: Eintrag; onOeffne: (x: Eintrag) => void; gewaehlt: boolean; inAuswahl: boolean }) {
  const stand = x.e.stand
  return (
    <li>
      <button className="listbtn" type="button" aria-current={gewaehlt ? 'true' : undefined} onClick={() => onOeffne(x)}>
        <span className="main">
          <span className="title">
            {x.e.titel}
            {inAuswahl && (
              <span className="in-auswahl" aria-label="in der Auswahl">
                <Haken size={14} />
              </span>
            )}
          </span>
          <span className="meta">
            {x.art === 'erklaerung' ? (
              <span className="tag erklaerung">Erklärung</span>
            ) : (
              <>
                {schwierigkeitText(x.e) && <span>{schwierigkeitText(x.e)}</span>}
                {x.e.stufen?.length ? <span>{x.e.stufen.length} Stufen</span> : null}
                {x.e.stichwort && <span className="stichwort">{x.e.stichwort}</span>}
              </>
            )}
            {stand !== 'abgenommen' && <span className={`tag stand-${stand}`}>{STAND_TEXT[stand]}</span>}
          </span>
        </span>
        <Rechts size={18} />
      </button>
    </li>
  )
}
