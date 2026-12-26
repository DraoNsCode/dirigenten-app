import { useState } from 'react'
import { Seite, Teil } from '../bausteine'
import { useDarstellung, type Darstellung } from '../darstellung'
import { useDaten } from '../daten'
import { fehlerText } from '../fehler'
import { zeitpunkt } from '../kalender'
import { useMeldung } from '../meldung'
import { useNav } from '../navigation'
import { useNoten } from '../noten'
import { supabase } from '../supabase'
import { Abmelden, Balken, Datei, Neu, Plus, Rechts, Wochen } from '../symbole'
import { Woerter } from './Filterwahl'

declare const __STAND__: string

export default function Menue({ email }: { email: string }) {
  const nav = useNav()
  const zeige = useMeldung()
  const [laeuft, setLaeuft] = useState(false)

  async function abmelden() {
    setLaeuft(true)
    // Nur dieses Gerät abmelden, nicht auch die anderen. Danach zeigt die App von selbst wieder die Anmeldung.
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    setLaeuft(false)
    if (error) zeige(`Nicht abgemeldet – ${fehlerText(error)}`, { fehler: true })
  }

  const punkte: { titel: string; text: string; Symbol: typeof Plus; tun: () => void }[] = [
    { titel: 'Wochenübersicht', text: 'Welche Wochen schon geplant sind', Symbol: Wochen, tun: () => nav.geh({ v: 'wochen' }) },
    { titel: 'Repertoire im Überblick', text: 'Oft gesungen, länger nicht gesungen, Themen', Symbol: Balken, tun: () => nav.geh({ v: 'ueberblick' }) },
    { titel: 'Lied hinzufügen', text: 'Ein Lied außerhalb des Liederbuchs, Noten als PDF', Symbol: Plus, tun: () => nav.geh({ v: 'neu' }) },
    // Übergangsweise: die frühere Sammlung, bis der Reiter „Übungen“ sie ersetzt
    { titel: 'Bisherige Übungssammlung', text: 'Übergangsweise: die früheren Übungen und Erklärungen', Symbol: Datei, tun: () => nav.reiter('sammlung') },
  ]

  return (
    <Seite titel="Menü" bild="metronom">
      <ul className="menu">
        {punkte.map(({ titel, text, Symbol, tun }) => (
          <li key={titel}>
            <button className="menubtn" type="button" onClick={tun}>
              <Symbol />
              <span className="main">
                <span className="t">{titel}</span>
                <span className="d">{text}</span>
              </span>
              <Rechts size={18} />
            </button>
          </li>
        ))}
      </ul>

      <AufDemGeraet />

      <HellOderDunkel />

      <Teil titel="Anmeldung">
        <p>Angemeldet als {email}</p>
        <button className="textbtn" type="button" onClick={abmelden} disabled={laeuft}>
          <Abmelden />
          Abmelden
        </button>
      </Teil>

      <p className="note">Stand der App: {__STAND__}</p>
    </Seite>
  )
}

const DARSTELLUNGEN: [Darstellung, string][] = [
  ['geraet', 'Wie das Gerät'],
  ['hell', 'Hell'],
  ['dunkel', 'Dunkel'],
]

function HellOderDunkel() {
  const [darstellung, setDarstellung] = useDarstellung()
  return (
    <Teil titel="Hell oder dunkel">
      <Woerter name="Hell oder dunkel" wert={darstellung} optionen={DARSTELLUNGEN} onWahl={(w) => setDarstellung(w as Darstellung)} />
    </Teil>
  )
}

/** Eine PDF ist im Mittel rund 160 KB groß */
const mb = (n: number) => Math.max(1, Math.round(n * 0.16))

/** Was ohne Verbindung da ist: Stand der Daten und die Noten */
function AufDemGeraet() {
  const daten = useDaten()
  const noten = useNoten()
  const [laeuft, setLaeuft] = useState(false)
  const mitNoten = daten.liederListe.filter((l) => l.noten_pfad)
  const da = mitNoten.filter((l) => noten.aufGeraet.has(l.noten_pfad!)).length

  async function laden() {
    setLaeuft(true)
    await daten.neuLaden()
    setLaeuft(false)
  }

  return (
    <Teil titel="Auf diesem Gerät">
      <p>
        {daten.geladenUm ? `Daten von ${zeitpunkt(daten.geladenUm)}` : 'Noch keine Daten geladen'}
        {daten.offline && ' – zurzeit ohne Verbindung'}
      </p>
      <button className="textbtn" type="button" onClick={laden} disabled={laeuft}>
        <Neu />
        {laeuft ? 'Lädt …' : 'Jetzt neu laden'}
      </button>
      <label className="schalter">
        <input type="checkbox" checked={noten.alle} onChange={(e) => noten.setAlle(e.target.checked)} />
        <span className="main">
          <span className="t">Alle Noten auf diesem Gerät</span>
          <span className="d">
            {da} von {mitNoten.length} da
            {noten.laeuft ? ' – lädt …' : !noten.alle && da < mitNoten.length ? ` – alle brauchen etwa ${mb(mitNoten.length)} MB` : ''}
          </span>
        </span>
      </label>
      {noten.alle && noten.laeuft && <progress max={mitNoten.length} value={da} aria-label="Noten laden" />}
      {noten.fehler && <p className="note status-fehler">Noten nicht vollständig geladen – {noten.fehler}</p>}
      <p className="note">Die Noten dieser und der nächsten Woche lädt die App von selbst. Sie gehen dann auch ohne Verbindung auf.</p>
    </Teil>
  )
}
