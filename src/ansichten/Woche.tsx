import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { Fehlerkarte, HinweisMarke, Seite } from '../bausteine'
import { kennung, useDaten, type Lied } from '../daten'
import {
  ereignisseDerWoche,
  ereignisTitel,
  heute,
  iso,
  ausIso,
  kurzDatum,
  kalenderwoche,
  montagVon,
  plusTage,
  tagKurz,
  tagWort,
  terminKurz,
  terminName,
  wochenplan,
  wochenSpanne,
  wochenWort,
  type Ereignis,
} from '../kalender'
import { useMeldung } from '../meldung'
import { useNav } from '../navigation'
import { Kreuz, Links, Noten, Plus, Rechts, Runter, Stimmgabel, Teilen, Uebernehmen, Wochen } from '../symbole'
import { useTag } from '../tag'
import { terminText, textTeilen } from '../teilen'
import { useThemenAuswahl } from '../themen/auswahl'
import { useInhalt } from '../themen/daten'
import { wahlAus } from '../themen/folie'
import { useZiehen, vorschau, type Geist as GeistDaten, type Griff, type Zug } from './ziehen'

// Startseite „Wochenplan“. In der laufenden Woche steht auf der Bühne der Termin, der als Nächstes dran ist, mit seinen
// Liedern und den beiden häufigsten Handgriffen: Noten öffnen und Lied eintragen. Auf dem Blatt folgt, was in der Woche
// noch kommt; was schon war, liegt eingeklappt darunter. Andere Wochen stehen vollständig auf dem Blatt.
// Lieder lassen sich per Ziehen umsortieren und zwischen Gottesdiensten verschieben (siehe ziehen.tsx).

const fingerGeraet = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

export default function Woche() {
  const nav = useNav()
  const daten = useDaten()
  useTag()
  const montag = plusTage(montagVon(heute()), nav.woche * 7)
  const ereignisse = ereignisseDerWoche(montag)
  const { dran, kommt, war } = wochenplan(montag, new Date())
  const probe = ereignisse.find((e) => e.art === 'pr')
  const probenLieder = probe ? daten.proEreignis.get(probe.id) ?? [] : []
  const zeige = useMeldung()
  const [warOffen, setWarOffen] = useState(false)

  // „Rückgängig“ wird erst Sekunden später angetippt und braucht dann den aktuellen Stand
  const aktuell = useRef(daten)
  aktuell.current = daten

  const flaeche = useRef<HTMLDivElement>(null)
  const { zug, geist, geistRef, griff, ziehtGerade } = useZiehen<number>(flaeche, absetzen)

  async function absetzen(z: Zug<number>) {
    const von = ereignisse.find((e) => e.id === z.von)
    const nach = ereignisse.find((e) => e.id === z.ziel)
    if (!von || !nach) return
    const alt = daten.proEreignis.get(nach.id) ?? []
    const vorher = daten.proEreignis.get(von.id) ?? []
    const neu = vorschau(z, nach.id, alt)
    if (von.id === nach.id && neu.every((id, i) => id === alt[i])) return
    const ok = await daten.ablegen(z.id, von, nach, neu)
    const l = daten.lieder.get(z.id)
    if (ok && von.id !== nach.id) {
      zeige(`${l ? kennung(l) : 'Lied'} nach ${terminKurz(nach)} verschoben`, {
        aktion: { text: 'Rückgängig', tun: () => void aktuell.current.ablegen(z.id, nach, von, vorher) },
      })
    }
  }

  // Wischen wechselt die Woche
  const start = useRef<{ x: number; y: number } | null>(null)
  const beiStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0]
    start.current = { x: t.clientX, y: t.clientY }
  }
  const beiEnde = (e: React.TouchEvent) => {
    if (!start.current) return
    if (ziehtGerade()) {
      start.current = null
      return
    }
    const t = e.changedTouches[0]
    const dx = t.clientX - start.current.x, dy = t.clientY - start.current.y
    start.current = null
    if (Math.abs(dx) > 60 && Math.abs(dy) < 50) nav.setWoche(nav.woche + (dx < 0 ? 1 : -1))
  }

  const breit = nav.layout === 'breit'
  const bereit = daten.stand.art === 'bereit'
  const spanne = wochenSpanne(montag)
  const wochenwahl = (
    <div className="wochenwahl">
      <button className="iconbtn" type="button" aria-label="Vorherige Woche" onClick={() => nav.setWoche(nav.woche - 1)}>
        <Links />
      </button>
      {/* Breit steht die Übersicht ohnehin rechts, sobald nichts anderes offen ist */}
      <button
        className="wann"
        type="button"
        aria-label={`${spanne}, zur Wochenübersicht`}
        onClick={() => (!breit ? nav.geh({ v: 'wochen' }) : nav.detail && nav.zurueck())}
      >
        <Wochen size={19} />
        {spanne}
      </button>
      <button className="iconbtn" type="button" aria-label="Nächste Woche" onClick={() => nav.setWoche(nav.woche + 1)}>
        <Rechts />
      </button>
    </div>
  )

  const termin = (ev: Ereignis, aufBuehne = false) => (
    <Termin key={ev.id} ev={ev} probenLieder={probenLieder} zug={zug} griff={griff} aufBuehne={aufBuehne} />
  )
  const naechste = plusTage(montag, 7)

  return (
    <div className="wischflaeche wochen" ref={flaeche} onTouchStart={beiStart} onTouchEnd={beiEnde}>
      <Seite
        kopfzeile={wochenwahl}
        titel={dran ? tagWort(dran.datum) : wochenWort(nav.woche)}
        unter={
          dran ? (
            <>
              {dran.termin === 'vm' || dran.termin === 'nm' ? dran.name : terminName(dran)}, <span className="am-stueck">{tagKurz(dran.datum)}</span>
            </>
          ) : (
            `Kalenderwoche ${kalenderwoche(montag)}`
          )
        }
        bild="kalender"
        buehne={
          dran ? (
            bereit ? (
              termin(dran, true)
            ) : (
              // Platz halten, damit beim Laden nichts springt
              <div className="dran-knoepfe">{daten.stand.art === 'laedt' && <p className="note">Lädt …</p>}</div>
            )
          ) : (
            <button className="ghost" type="button" style={{ alignSelf: 'flex-start' }} onClick={() => nav.setWoche(0)}>
              Zu dieser Woche
            </button>
          )
        }
      >
        {daten.stand.art === 'laedt' && !dran && <p className="note">Lädt …</p>}
        {daten.stand.art === 'fehler' && <Fehlerkarte text={daten.stand.text} nochmal={daten.neuLaden} />}
        {bereit && (
          <>
            {kommt.length > 0 && <div>{kommt.map((ev) => termin(ev))}</div>}
            <div className="th-klappen">
              {war.length > 0 && (
                <section className="th-klappe">
                  <button className="th-klappenkopf" type="button" aria-expanded={warOffen} onClick={() => setWarOffen(!warOffen)}>
                    <span className="th-klappentitel">Schon gewesen</span>
                    <span className="note">{war.length === 1 ? terminName(war[0]) : `${war.length} Termine`}</span>
                    <Runter size={16} />
                  </button>
                  {warOffen && <div className="klapp-liste">{war.map((ev) => termin(ev))}</div>}
                </section>
              )}
              <div className="th-klappe">
                <button className="listbtn" type="button" onClick={() => nav.setWoche(nav.woche + 1)}>
                  <span className="main">
                    <span className="title">{wochenWort(nav.woche + 1)}</span>
                    <span className="meta">{wochenSpanne(naechste)}</span>
                  </span>
                  <Rechts size={18} />
                </button>
              </div>
            </div>
            <p className="note">
              {fingerGeraet()
                ? 'Wischen wechselt die Woche. Lange drücken verschiebt ein Lied.'
                : 'Lieder lassen sich mit der Maus verschieben, innerhalb eines Termins auch mit Alt und den Pfeiltasten.'}
            </p>
          </>
        )}
      </Seite>
      {geist && <Geist geist={geist} geistRef={geistRef} />}
    </div>
  )
}

/** Die gezogene Zeile, die unter Finger oder Maus schwebt */
function Geist({ geist, geistRef }: { geist: GeistDaten<number>; geistRef: RefObject<HTMLDivElement | null> }) {
  const daten = useDaten()
  const l = daten.lieder.get(geist.id)
  if (!l) return null
  return (
    <div
      ref={geistRef}
      className="zug-geist"
      aria-hidden="true"
      style={{ top: geist.top, left: geist.left - 12, width: geist.width + 24 }}
    >
      <span className="num">{kennung(l)}</span>
      <span className="title">{l.titel}</span>
    </div>
  )
}

/** Bei der Probe vorneweg: womit eingesungen wird. Öffnet den Plan dieser Probe. */
function EinsingenZeile({ ev }: { ev: Ereignis }) {
  const nav = useNav()
  const plan = useThemenAuswahl()
  const { stand } = useInhalt()
  const { einheiten, vom } = plan.planAm(ev.iso)
  const familien = [...new Set(einheiten.map((s) => wahlAus(s).familie))]
  const d = stand.art === 'bereit' ? stand.d : null
  const namen = d ? familien.flatMap((f) => d.familie.get(f)?.name ?? []).join(', ') : familien.length === 1 ? '1 Übung' : `${familien.length} Übungen`
  const text = vom ? `noch nicht geplant, Vorschlag wie am ${kurzDatum(ausIso(vom))}` : namen || (ev.iso < iso(heute()) ? 'nicht eingetragen' : 'noch nicht geplant')
  return (
    <div className="row einsingen-zeile">
      <button
        className="main"
        type="button"
        onClick={() => {
          plan.setDatum(ev.iso)
          nav.zumEinsingen()
        }}
      >
        <span className="title">
          <Stimmgabel size={18} />
          Einsingen
        </span>
        <span className="meta">{text}</span>
      </button>
      <Rechts size={18} />
    </div>
  )
}

function Termin({
  ev,
  probenLieder,
  zug,
  griff,
  aufBuehne,
}: {
  ev: Ereignis
  probenLieder: number[]
  zug: Zug<number> | null
  griff: Griff<number>
  /** Der Termin, der dran ist: Titel und Datum stehen schon als Überschrift der Seite */
  aufBuehne: boolean
}) {
  const nav = useNav()
  const daten = useDaten()
  const zeige = useMeldung()
  const gespeichert = daten.proEreignis.get(ev.id) ?? []
  const liste = vorschau(zug, ev.id, gespeichert)
  const istProbe = ev.art === 'pr'
  // Während des Ziehens: passt dieser Termin als Ziel? (gleiche Art; ein Lied je Woche nur in einem Gottesdienst)
  const gesperrt = !!zug && (zug.art !== ev.art || (zug.von !== ev.id && gespeichert.includes(zug.id)))
  const istZiel = !!zug && zug.ziel === ev.id
  // Breiter Modus: der Termin, dessen „Lied eintragen“ rechts offen ist, wird hervorgehoben
  const aktiv = nav.detail && 'ev' in nav.detail && nav.detail.ev === ev.id
  const offenesLied = nav.detail?.v === 'lied' ? nav.detail.id : undefined
  // Aus der Probe lässt sich nur übernehmen, was erlernt ist und diese Woche noch in keinem Gottesdienst steht
  const ausProbe =
    !istProbe &&
    probenLieder.some((id) => !gespeichert.includes(id) && daten.lieder.get(id)?.status === 'erlernt' && !daten.schonInDerWoche(ev, id))

  async function entfernen(liedId: number) {
    const l = daten.lieder.get(liedId)
    const alter = await daten.entfernen(ev, liedId)
    if (alter) {
      zeige(`${l ? kennung(l) : 'Lied'} entfernt`, {
        aktion: { text: 'Rückgängig', tun: () => void daten.wiederherstellen(alter) },
      })
    }
  }

  /** Mit der Tastatur umsortieren: Alt und Pfeil hoch oder runter */
  async function rueckeMitTaste(e: React.KeyboardEvent, liedId: number) {
    const schritt = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (!e.altKey || !schritt) return
    e.preventDefault()
    const stelle = gespeichert.indexOf(liedId) + schritt
    if (stelle < 0 || stelle >= gespeichert.length) return
    const neu = gespeichert.filter((id) => id !== liedId)
    neu.splice(stelle, 0, liedId)
    const l = daten.lieder.get(liedId)
    if (await daten.ablegen(liedId, ev, ev, neu)) zeige(`${l ? kennung(l) : 'Lied'} an Stelle ${stelle + 1} von ${neu.length}`)
  }

  const name = (personen: { id: number; name: string }[], id: number | null) => personen.find((p) => p.id === id)?.name
  const dirigent = (l: Lied) => name(daten.dirigenten, l.dirigent_id)
  const klavier = (l: Lied) => name(daten.klavierspieler, l.klavierspieler_id)

  async function teilen() {
    const lieder = gespeichert.flatMap((id) => daten.lieder.get(id) ?? [])
    const wie = await textTeilen(terminText(ev, lieder, { dirigent, klavier }))
    if (wie === 'kopiert') zeige('Liederliste kopiert')
    if (wie === 'fehler') zeige('Liederliste ließ sich nicht kopieren', { fehler: true })
  }

  const eintragenText = istProbe ? 'Lied vormerken' : 'Lied eintragen'
  const eintragen = () => nav.geh({ v: 'suche', ev: ev.id })
  const noten = () => nav.geh({ v: 'noten', titel: ereignisTitel(ev), lieder: gespeichert })
  const teilenKnopf = gespeichert.length > 0 && (
    <button className="rundbtn" type="button" aria-label={`Liederliste teilen: ${ereignisTitel(ev)}`} title="Liederliste teilen" onClick={teilen}>
      <Teilen />
    </button>
  )
  const uebernehmenKnopf = ausProbe && (
    <button className={aufBuehne ? 'ghost' : 'textbtn light'} type="button" onClick={() => nav.geh({ v: 'uebernehmen', ev: ev.id })}>
      <Uebernehmen />
      {aufBuehne ? 'Aus der Probe' : 'Aus der Probe übernehmen'}
    </button>
  )
  const knopfreihen: ReactNode = aufBuehne ? (
    <div className="dran-knoepfe">
      {gespeichert.length > 0 ? (
        <>
          <button className="primary kurz" type="button" aria-label={`Noten: ${ereignisTitel(ev)}`} onClick={noten}>
            <Noten size={20} />
            Noten
          </button>
          <button className="ghost" type="button" onClick={eintragen}>
            <Plus size={18} />
            {eintragenText}
          </button>
          {teilenKnopf}
        </>
      ) : (
        <button className="primary kurz" type="button" onClick={eintragen}>
          <Plus size={20} />
          {eintragenText}
        </button>
      )}
      {uebernehmenKnopf}
    </div>
  ) : (
    <div className="actions">
      <button className="ghost" type="button" onClick={eintragen}>
        <Plus size={18} />
        {eintragenText}
      </button>
      {gespeichert.length > 0 && (
        <button className="ghost" type="button" aria-label={`Noten: ${ereignisTitel(ev)}`} onClick={noten}>
          <Noten size={18} />
          Noten
        </button>
      )}
      {teilenKnopf}
      {uebernehmenKnopf}
    </div>
  )

  return (
    <section
      className={(aufBuehne ? 'dran' : 'termin') + (aktiv ? ' aktiv' : '') + (istZiel ? ' ziel' : '') + (gesperrt ? ' gesperrt' : '')}
      aria-label={ereignisTitel(ev)}
      data-zug-liste={ev.id}
      data-zug-art={ev.art}
      data-zug-gesperrt={gesperrt ? 'ja' : undefined}
    >
      {!aufBuehne && (
        <div className="abschnitt-kopf">
          <h2>{terminName(ev)}</h2>
          <span className="datum">{tagKurz(ev.datum)}</span>
        </div>
      )}
      {istProbe && <EinsingenZeile ev={ev} />}
      {liste.length === 0 && (
        <p className="empty">{istProbe ? 'Noch keine Lieder vorgemerkt.' : 'Noch keine Lieder eingetragen.'}</p>
      )}
      {liste.length > 0 && (
        <div>
          {liste.map((id) => {
            const l = daten.lieder.get(id)
            if (!l) return null
            // Das gezogene Lied kann auch in einem anderen Termin stehen (z. B. Probe und Gottesdienst)
            const platzhalter = zug?.id === id && zug.ziel === ev.id
            // Wer dirigiert und spielt, ist im Gottesdienst wichtig, in der Probe nicht
            const wer = istProbe ? '' : [dirigent(l), klavier(l) && `Klavier: ${klavier(l)}`].filter(Boolean).join(' · ')
            const hinweise = daten.offeneHinweise.get(id) ?? 0
            return (
              <div
                className={'row' + (id === offenesLied ? ' gewaehlt' : '') + (platzhalter ? ' platzhalter' : '')}
                key={id}
                data-zug-zeile={id}
                {...griff({ id, von: ev.id, art: ev.art, startIndex: gespeichert.indexOf(id) })}
              >
                <span className="num">{kennung(l)}</span>
                <button
                  className="main"
                  type="button"
                  aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                  onClick={() => nav.geh({ v: 'lied', id })}
                  onKeyDown={(e) => void rueckeMitTaste(e, id)}
                >
                  <span className="title">{l.titel}</span>
                  {(wer || hinweise > 0) && (
                    <span className="meta">
                      {wer && <span>{wer}</span>}
                      <HinweisMarke n={hinweise} />
                    </span>
                  )}
                </button>
                <button className="xbtn" type="button" aria-label={`${kennung(l)} entfernen`} onClick={() => entfernen(id)}>
                  <Kreuz />
                </button>
              </div>
            )
          })}
        </div>
      )}
      {knopfreihen}
    </section>
  )
}
