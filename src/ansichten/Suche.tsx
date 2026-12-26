import { useMemo, useState } from 'react'
import { Gesungen, HinweisMarke, Kopf, Zurueck } from '../bausteine'
import { gottesdienstRang, kennung, liederInGottesdiensten, STATUS_TEXT, sucheLieder, useDaten, type Lied } from '../daten'
import { ereignisAusId, ereignisseDerWoche, ereignisTitel, kurzDatum, montagVon, terminKurz, type Ereignis } from '../kalender'
import { useMeldung } from '../meldung'
import { useNav } from '../navigation'
import { Haken, Lupe, Plus } from '../symbole'
import { vorschlaege, zumThema } from '../vorschlaege'
import Filterwahl from './Filterwahl'

// Lied für einen Gottesdienst eintragen oder für die Probe vormerken.
// - Ohne Eingabe stehen Vorschläge da (vorschlaege.ts), nach Wunsch zu einem Thema.
// - Für Gottesdienste lassen sich nur erlernte Lieder eintragen; die anderen erscheinen ausgegraut.
// - Beim Gottesdienst stehen oben die eintragbaren Lieder, darunter die schon in diesem Gottesdienst, dann die in einem
//   anderen Gottesdienst dieser Woche, dann in Arbeit, unten unbekannte.

/** So viele Lieder zeigt eine Vorschlagsgruppe, bis man mehr verlangt */
const KURZ = 8
const HOECHSTENS = 60

export default function Suche({ evId }: { evId: string }) {
  const daten = useDaten()
  const [eingabe, setEingabe] = useState('')
  const [thema, setThema] = useState<number | null>(null)
  const ev = ereignisAusId(evId)
  const istProbe = ev.art === 'pr'
  const hier = new Set(daten.proEreignis.get(ev.id) ?? [])
  const inDerWoche = liederInGottesdiensten(daten.proEreignis, ev)
  const rang = (l: Lied) => (istProbe ? 0 : gottesdienstRang(l, hier.has(l.id), inDerWoche.has(l.id)))
  const nachRang = (a: Lied, b: Lied) => rang(a) - rang(b)
  const passt = (l: Lied) => thema === null || l.kategorie_id === thema
  const sucht = eingabe.trim() !== ''

  // Beim Gottesdienst zuerst die Lieder der Probe derselben Woche anbieten
  const probe = istProbe ? undefined : ereignisseDerWoche(montagVon(ev.datum)).find((e) => e.art === 'pr')
  const probenLieder = (probe ? daten.proEreignis.get(probe.id) ?? [] : []).flatMap((id) => daten.lieder.get(id) ?? [])
  const ausProbe = (sucht ? sucheLieder(probenLieder, eingabe) : probenLieder).filter(passt).sort(nachRang)

  // Die Vorschläge bleiben stehen, solange die Ansicht offen ist: Ein gerade eingetragenes Lied bekommt seinen Haken,
  // statt unter dem Finger zu verschwinden.
  const geladen = daten.geladenUm !== null
  const gruppen = useMemo(() => {
    const inProbe = new Set(probenLieder.map((l) => l.id))
    return vorschlaege(ev, daten).map((g) => ({ titel: g.titel, ids: g.lieder.map((l) => l.id).filter((id) => !inProbe.has(id)) }))
  }, [evId, geladen])

  // Sortieren ist stabil: innerhalb eines Rangs bleibt die Reihenfolge der Suche bzw. des Themas
  const treffer = sucht
    ? sucheLieder(daten.liederListe, eingabe).filter(passt).sort(nachRang).slice(0, HOECHSTENS)
    : thema !== null
      ? zumThema(thema, daten).sort(nachRang)
      : null

  return (
    <>
      <Zurueck text="Wochenplan" />
      <Kopf eyebrow={ereignisTitel(ev)} titel={istProbe ? 'Lied vormerken' : 'Lied eintragen'} klein />
      <div className="search">
        <Lupe />
        <input
          type="search"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="search"
          aria-label="Lied suchen, Nummer oder Titel"
          placeholder="Nummer oder Titel, z. B. 74 oder R 13"
          value={eingabe}
          onChange={(e) => setEingabe(e.target.value)}
          autoFocus
        />
      </div>
      <div className="filterreihe">
        <Filterwahl
          name="Thema"
          wert={thema === null ? 'alle' : String(thema)}
          optionen={[['alle', 'Alle'], ...daten.themen.map((t): [string, string] => [String(t.id), t.name])]}
          onWahl={(w) => setThema(w === 'alle' ? null : Number(w))}
        />
      </div>
      <p className="note">Titel antippen zeigt die Noten.{!istProbe && ' Eintragen lassen sich nur erlernte Lieder.'}</p>
      {/* Beim Rollen durch die Liste die Tastatur wegnehmen, sie verdeckt sonst die Hälfte */}
      <div className="section" onTouchMove={() => document.activeElement instanceof HTMLInputElement && document.activeElement.blur()}>
        {probe && ausProbe.length > 0 && <Liste titel={`Aus der Probe vom ${kurzDatum(probe.datum)}`} ev={ev} lieder={ausProbe} />}
        {treffer ? (
          <Liste titel={!treffer.length ? 'Keine Treffer' : sucht ? 'Treffer' : 'Lieder zu diesem Thema'} ev={ev} lieder={treffer} />
        ) : (
          gruppen.map(
            (g) =>
              g.ids.length > 0 && (
                <Liste key={g.titel} titel={g.titel} ev={ev} lieder={g.ids.flatMap((id) => daten.lieder.get(id) ?? [])} kurz={KURZ} />
              ),
          )
        )}
      </div>
    </>
  )
}

function Liste({ titel, ev, lieder, kurz }: { titel: string; ev: Ereignis; lieder: Lied[]; kurz?: number }) {
  const [zahl, setZahl] = useState(kurz ?? Infinity)
  return (
    <section>
      <h3>{titel}</h3>
      {lieder.slice(0, zahl).map((l) => (
        <Treffer key={l.id} ev={ev} lied={l} />
      ))}
      {lieder.length > zahl && (
        <button className="textbtn light" type="button" onClick={() => setZahl(zahl + 3 * KURZ)}>
          Mehr anzeigen
        </button>
      )}
    </section>
  )
}

function Treffer({ ev, lied }: { ev: Ereignis; lied: Lied }) {
  const nav = useNav()
  const daten = useDaten()
  const zeige = useMeldung()
  const istProbe = ev.art === 'pr'
  const drin = (daten.proEreignis.get(ev.id) ?? []).includes(lied.id)
  // Ein Lied steht in einer Woche höchstens in einem Gottesdienst
  const belegt = drin ? undefined : daten.schonInDerWoche(ev, lied.id)
  const ausgegraut = (!istProbe && lied.status !== 'erlernt') || !!belegt
  const hinweise = daten.offeneHinweise.get(lied.id) ?? 0
  const gesungenBekannt = daten.statistik.zuletzt.has(lied.id) || daten.statistik.geplant.has(lied.id)

  async function hinzufuegen() {
    if (await daten.eintragen(ev, lied.id)) zeige(`${kennung(lied)} ${istProbe ? 'vorgemerkt' : 'eingetragen'}`)
  }

  return (
    <div className={'row' + (ausgegraut ? ' dim' : '')}>
      <span className="num">{kennung(lied)}</span>
      <div className="main">
        {lied.noten_pfad ? (
          <button
            className="title titelknopf"
            type="button"
            aria-label={`${lied.titel}, Noten ansehen`}
            onClick={() => nav.geh({ v: 'noten', titel: kennung(lied), lieder: [lied.id] })}
          >
            {lied.titel}
          </button>
        ) : (
          <span className="title">{lied.titel}</span>
        )}
        <span className="meta">
          {belegt ? (
            `schon ${terminKurz(belegt)} eingetragen`
          ) : ausgegraut ? (
            'noch nicht erlernt'
          ) : istProbe ? (
            <>
              {STATUS_TEXT[lied.status] ?? lied.status}
              {gesungenBekannt && (
                <>
                  {' · '}
                  <Gesungen liedId={lied.id} />
                </>
              )}
            </>
          ) : (
            <Gesungen liedId={lied.id} />
          )}
          {!ausgegraut && istProbe && <HinweisMarke n={hinweise} />}
        </span>
      </div>
      {ausgegraut ? null : drin ? (
        <span className="addbtn done" aria-label="schon eingetragen">
          <Haken />
        </span>
      ) : (
        <button
          className="addbtn"
          type="button"
          aria-label={`${kennung(lied)} ${istProbe ? 'vormerken' : 'eintragen'}`}
          onClick={hinzufuegen}
        >
          <Plus size={18} />
        </button>
      )}
    </div>
  )
}
