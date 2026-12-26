import type { ReactNode } from 'react'
import { useDaten } from './daten'
import { ausIso, kurzDatum } from './kalender'
import { useBereich, useNav } from './navigation'
import { Info, Kreuz, Links } from './symbole'

export function Kopf({ eyebrow, titel, klein, rechts }: { eyebrow: string; titel: string; klein?: boolean; rechts?: ReactNode }) {
  const h1 = <h1 className={klein ? 'small' : undefined}>{titel}</h1>
  return (
    <header className="head">
      <div className="eyebrow">{eyebrow}</div>
      {rechts ? (
        <div className="headrow">
          {h1}
          {rechts}
        </div>
      ) : (
        h1
      )}
      <div className="goldline" />
    </header>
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

export function HinweisMarke({ n }: { n: number }) {
  if (!n) return null
  return (
    <span className="hint">
      <Info />
      {n === 1 ? '1 Hinweis' : `${n} Hinweise`}
    </span>
  )
}

/** Label „wie oft gesungen“ (letzte zwölf Monate), „zuletzt gesungen“ und der nächste geplante Gottesdienst */
export function Gesungen({ liedId }: { liedId: number }) {
  const { statistik } = useDaten()
  const n = statistik.anzahl.get(liedId) ?? 0
  const z = statistik.zuletzt.get(liedId)
  const g = statistik.geplant.get(liedId)
  return (
    <>
      <span className={`lbl c${Math.min(n, 5)}`} aria-label={`${n}-mal gesungen in den letzten zwölf Monaten`}>
        {n}
      </span>
      {z ? `zuletzt ${kurzDatum(ausIso(z), true)}` : 'noch nicht gesungen'}
      {g && <span className="geplant">geplant {kurzDatum(ausIso(g), true)}</span>}
    </>
  )
}

export function Fehlerkarte({ text, nochmal }: { text: string; nochmal: () => void }) {
  return (
    <section className="card">
      <h2>Nicht geladen</h2>
      <p>
        {text === 'keine Verbindung'
          ? 'Keine Verbindung, und auf diesem Gerät liegt noch kein Stand. Bitte prüfe das Internet.'
          : `Die Daten konnten nicht geladen werden: ${text}`}
      </p>
      <button className="textbtn" type="button" onClick={nochmal}>
        Noch einmal versuchen
      </button>
    </section>
  )
}
