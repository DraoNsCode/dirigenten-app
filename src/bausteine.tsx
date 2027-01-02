import { useRef, type ReactNode } from 'react'
import hand from './bilder/hand.webp'
import kalender from './bilder/kalender.webp'
import liederbuch from './bilder/liederbuch.webp'
import metronom from './bilder/metronom.webp'
import pult from './bilder/pult.webp'
import stimmgabel from './bilder/stimmgabel.webp'
import { useDaten } from './daten'
import { ausIso, kurzDatum } from './kalender'
import { useBereich, useNav } from './navigation'
import { Info, Kreuz, Links, Lupe } from './symbole'

// ---------- Aufbau einer Seite ----------

/** Gemalte Bilder mit Breite und Höhe, damit beim Laden nichts springt (werkzeug/bilder.py) */
const BILDER = {
  hand: [hand, 640, 636],
  kalender: [kalender, 400, 481],
  liederbuch: [liederbuch, 560, 355],
  stimmgabel: [stimmgabel, 330, 684],
  pult: [pult, 460, 611],
  metronom: [metronom, 340, 679],
} as const
export type BildName = keyof typeof BILDER

export function Bild({ name }: { name: BildName }) {
  const [src, width, height] = BILDER[name]
  return <img className={`buehne-bild ${name}`} src={src} width={width} height={height} alt="" draggable={false} />
}

/**
 * Jede Seite besteht aus zwei Flächen: Auf der dunklen Bühne steht, worum es geht, und was man damit am häufigsten tut.
 * Auf dem hellen Blatt darunter wird gelesen und ausgewählt. Am PC liegt die Liste auf der Bühne, das Einzelne auf dem
 * Blatt (styles.css); der Aufbau hier bleibt derselbe.
 */
export function Seite({
  zurueck,
  kopfzeile,
  vor,
  titel,
  unter,
  rechts,
  bild,
  buehne,
  children,
}: {
  /** Beschriftung von „Zurück“; ohne: Hauptseite eines Reiters */
  zurueck?: string
  /** eigene oberste Zeile statt „Zurück“ */
  kopfzeile?: ReactNode
  /** kleine Zeile über dem Titel, z. B. die Nummer des Lieds */
  vor?: ReactNode
  titel: string
  unter?: ReactNode
  /** Knopf neben dem Titel */
  rechts?: ReactNode
  /** steht klein neben dem Titel; die Hand gibt es nur auf der Anmeldung */
  bild?: Exclude<BildName, 'hand'>
  /** weiterer Inhalt der Bühne */
  buehne?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="flaechen">
      <div className="buehne">
        <div className="innen">
          {(kopfzeile || zurueck) && <div className="kopfzeile">{kopfzeile ?? <Zurueck text={zurueck!} />}</div>}
          <header className={'titelzeile' + (kopfzeile || zurueck ? '' : ' ohne-zurueck')}>
            <div className="titelblock">
              {vor && <div className="vor">{vor}</div>}
              {titel && <h1 className={titel.length > 18 ? 'lang' : undefined}>{titel}</h1>}
              {unter && <div className="unter">{unter}</div>}
            </div>
            {rechts}
            {bild && <Bild name={bild} />}
          </header>
          {buehne}
        </div>
      </div>
      <div className="blatt">
        <div className="innen">{children}</div>
      </div>
    </div>
  )
}

/** Abschnitt mit Überschrift; rechts daneben ein Datum oder ein Knopf */
export function Teil({ titel, rechts, children, ...rest }: { titel: string; rechts?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section {...rest} className={'abschnitt' + (rest.className ? ` ${rest.className}` : '')}>
      {rechts ? (
        <div className="abschnitt-kopf">
          <h2>{titel}</h2>
          {rechts}
        </div>
      ) : (
        <h2>{titel}</h2>
      )}
      {children}
    </section>
  )
}

export function Zurueck({ text }: { text: string }) {
  const nav = useNav()
  const bereich = useBereich()
  // Reiter „Folien“ am PC: Rechts steht sonst die Auswahl – der Knopf führt sichtbar dorthin zurück (Daniel, 18.11.2026)
  if (bereich === 'detail' && nav.aktiv === 'folien') {
    return (
      <button className="back" type="button" onClick={nav.zurueck}>
        <Links size={20} />
        Auswahl
      </button>
    )
  }
  if (bereich === 'detail') {
    return (
      <button className="back schliessen" type="button" onClick={nav.zurueck}>
        <Kreuz size={18} />
        Schließen
      </button>
    )
  }
  return (
    <button className="back" type="button" onClick={nav.zurueck}>
      <Links size={20} />
      {text}
    </button>
  )
}

/** Suchfeld mit Lupe; das Kreuz leert es */
export function Suchfeld({
  wert,
  onWert,
  name,
  platzhalter,
  autoFocus,
}: {
  wert: string
  onWert: (w: string) => void
  name: string
  platzhalter: string
  autoFocus?: boolean
}) {
  const feld = useRef<HTMLInputElement>(null)
  return (
    <div className="search">
      <Lupe size={20} />
      <input
        ref={feld}
        type="search"
        autoComplete="off"
        autoCorrect="off"
        enterKeyHint="search"
        aria-label={name}
        placeholder={platzhalter}
        value={wert}
        onChange={(e) => onWert(e.target.value)}
        autoFocus={autoFocus}
      />
      {wert && (
        <button
          className="iconbtn"
          type="button"
          aria-label="Suche leeren"
          onClick={() => {
            onWert('')
            feld.current?.focus()
          }}
        >
          <Kreuz size={18} />
        </button>
      )}
    </div>
  )
}

// ---------- Angaben zu einem Lied ----------

export function HinweisMarke({ n }: { n: number }) {
  if (!n) return null
  return (
    <span className="hint">
      <Info />
      {n === 1 ? '1 Hinweis' : `${n} Hinweise`}
    </span>
  )
}

/** Wie oft gesungen: Zahl und je Quartal ein Balken, das älteste links, das laufende rechts (statistik.ts) */
export function Zaehlung({ liedId }: { liedId: number }) {
  const { statistik } = useDaten()
  const n = statistik.anzahl.get(liedId) ?? 0
  const je = statistik.jeQuartal.get(liedId) ?? statistik.quartale.map(() => 0)
  const text = `${n}-mal gesungen: ${statistik.quartale.map((q, i) => `${q.name} ${je[i]}`).join(', ')}`
  return (
    <span className={'zaehlung' + (n ? '' : ' null')} role="img" aria-label={text} title={text}>
      <b>{n}</b>
      <svg width="22" height="18" viewBox="0 0 22 18" aria-hidden="true">
        {je.map((a, i) => {
          const h = a ? 3 + Math.min(a, 6) * 2.5 : 2
          return <rect key={i} className={a ? 'voll' : 'leer'} x={i * 8} y={18 - h} width="6" height={h} />
        })}
      </svg>
    </span>
  )
}

/** „zuletzt 20.12.“ und der nächste geplante Gottesdienst */
export function Zuletzt({ liedId }: { liedId: number }) {
  const { statistik } = useDaten()
  const z = statistik.zuletzt.get(liedId)
  const g = statistik.geplant.get(liedId)
  return (
    <>
      <span>{z ? `zuletzt ${kurzDatum(ausIso(z), true)}` : 'noch nicht gesungen'}</span>
      {g && <span className="geplant">geplant {kurzDatum(ausIso(g), true)}</span>}
    </>
  )
}

export function Fehlerkarte({ text, nochmal }: { text: string; nochmal: () => void }) {
  return (
    <Teil titel="Nicht geladen">
      <p>
        {text === 'keine Verbindung'
          ? 'Keine Verbindung, und auf diesem Gerät liegt noch kein Stand. Bitte prüfe das Internet.'
          : `Die Daten konnten nicht geladen werden: ${text}`}
      </p>
      <button className="ghost" type="button" style={{ alignSelf: 'flex-start', marginTop: 8 }} onClick={nochmal}>
        Noch einmal versuchen
      </button>
    </Teil>
  )
}
