import { Seite } from '../bausteine'
import { useNav } from '../navigation'
import { Rechts } from '../symbole'
import { useInhalt } from '../themen/daten'
import { Ladezustand } from '../themen/Teile'
import type { Familie, Thema } from '../themen/typen'
import ThemaSeite from './ThemaSeite'

// Reiter „Übungen“: zum Lesen und Vorbereiten (Daniel, 18.11.2026: Ausgewählt und exportiert wird im Reiter „Folien“).
// Gliederung (Claudes Vorschlag vom 18.11.2026, nach Daniels Wunsch „optisch besser strukturiert“):
// - Je Thema ein Abschnitt. Kopf: Name des Themas und sein Kernsatz; ein Tipp öffnet die Themenseite.
//   Darunter die Familien; ein Tipp öffnet ihre Seite (breit: rechts).
// - Am Ende die Themen ohne Familien als Lesetexte („Zum Lesen“).
// - „›“ heißt überall: öffnet eine Seite. Ausgewählt wird nicht in der Liste, sondern auf der geöffneten Übung
//   (Familienseite) – Daniel, 18.11.2026.

export default function Vorbereiten() {
  const nav = useNav()
  const { stand, neuLaden } = useInhalt()
  const d = stand.art === 'bereit' ? stand.d : null
  const mitFamilien = d?.themen.filter((t) => t.familien.length) ?? []
  const offen =
    nav.detail?.v === 'thema' || nav.detail?.v === 'familie'
      ? `${nav.detail.v}:${nav.detail.id}`
      : // Am PC steht rechts zu Beginn das erste Thema (ErstesThema)
        nav.layout === 'breit' && !nav.detail
        ? `thema:${mitFamilien[0]?.id}`
        : ''
  const lesetexte = d?.themen.filter((t) => !t.familien.length) ?? []

  return (
    <Seite titel="Übungen" unter="Lesen und vorbereiten" bild="stimmgabel">
      <Ladezustand stand={stand} neuLaden={neuLaden} />

      {d && (
        <>
          {mitFamilien.map((t) => (
            <section key={t.id} className="ue-thema" aria-label={t.name}>
              <ThemaKopf t={t} aktiv={offen === `thema:${t.id}`} />
              <ul className="list">
                {t.familien
                  .map((id) => d.familie.get(id))
                  .filter((f): f is Familie => !!f)
                  .map((f) => (
                    <FamilienZeile key={f.id} f={f} aktiv={offen === `familie:${f.id}`} />
                  ))}
              </ul>
            </section>
          ))}

          {!!d.ohneThema.length && (
            <section className="ue-thema" aria-label="Noch ohne Themenseite">
              <div className="ue-thementitel statisch">
                <span>
                  <h2>Noch ohne Themenseite</h2>
                </span>
              </div>
              <ul className="list">
                {d.ohneThema.map((f) => (
                  <FamilienZeile key={f.id} f={f} aktiv={offen === `familie:${f.id}`} />
                ))}
              </ul>
            </section>
          )}

          {!!lesetexte.length && (
            <section className="ue-thema" aria-label="Zum Lesen">
              <div className="ue-thementitel statisch">
                <span>
                  <h2>Zum Lesen</h2>
                  <span className="ue-kern">Hintergrund für die Dirigenten, ohne eigene Übungen</span>
                </span>
              </div>
              <ul className="list">
                {lesetexte.map((t) => (
                  <li key={t.id}>
                    <button
                      className="listbtn"
                      type="button"
                      aria-current={offen === `thema:${t.id}` ? 'true' : undefined}
                      onClick={() => nav.geh({ v: 'thema', id: t.id })}
                    >
                      <span className="main">
                        <span className="title">{t.name}</span>
                        <span className="meta ein-ziel">{t.kern}</span>
                      </span>
                      <Rechts size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </Seite>
  )
}

/** Kopf eines Themas: Name und Kernsatz; ein Tipp öffnet die Themenseite */
function ThemaKopf({ t, aktiv }: { t: Thema; aktiv: boolean }) {
  const nav = useNav()
  return (
    <button type="button" className="ue-thementitel" aria-current={aktiv ? 'true' : undefined} onClick={() => nav.geh({ v: 'thema', id: t.id })}>
      <span>
        <h2>{t.name}</h2>
        {t.kern && <span className="ue-kern">{t.kern}</span>}
      </span>
      <Rechts size={18} />
    </button>
  )
}

/** Unter dem Namen: die Grundübung (wenn sie anders heißt) und die Zahl der Stufen; ohne beides das Ziel */
export function familienZusatz(f: Familie): string {
  const stufen = !f.stufen.length ? '' : f.stufen.length === 1 ? '1 Stufe' : `${f.stufen.length} Stufen`
  const teile = [f.grund.name !== f.name ? f.grund.name : '', stufen].filter(Boolean)
  return teile.length ? teile.join(' · ') : f.grund.ziel
}

/** Eine Familie; ein Tipp öffnet ihre Seite */
function FamilienZeile({ f, aktiv }: { f: Familie; aktiv: boolean }) {
  const nav = useNav()
  return (
    <li>
      <button className="listbtn" type="button" aria-current={aktiv ? 'true' : undefined} onClick={() => nav.geh({ v: 'familie', id: f.id })}>
        <span className="main">
          <span className="title">{f.name}</span>
          <span className="meta ein-ziel">{familienZusatz(f)}</span>
        </span>
        <Rechts size={18} />
      </button>
    </li>
  )
}

/** Am PC rechts, solange nichts ausgewählt ist */
export function ErstesThema() {
  const { stand } = useInhalt()
  const erstes = stand.art === 'bereit' ? stand.d.themen.find((t) => t.familien.length) : undefined
  return erstes ? <ThemaSeite id={erstes.id} fest /> : null
}
