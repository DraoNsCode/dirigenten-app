import { useState } from 'react'
import { Kopf } from '../bausteine'
import { useDaten } from '../daten'
import { fehlerText } from '../fehler'
import { zeitpunkt } from '../kalender'
import { useMeldung } from '../meldung'
import { useNav } from '../navigation'
import { useNoten } from '../noten'
import { supabase } from '../supabase'
import { Abmelden, Datei, Neu, Plus, Rechts, Wochen } from '../symbole'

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

  return (
    <>
      <Kopf eyebrow="Weitere Funktionen" titel="Menü" />

      <ul className="menu">
        <li>
          <button className="menubtn" type="button" onClick={() => nav.geh({ v: 'wochen' })}>
            <Wochen />
            <span className="main">
              <span className="t">Wochenübersicht</span>
              <span className="d">Kalenderwochen dieses Monats und der nächsten drei; antippen führt in die Woche</span>
            </span>
            <Rechts size={18} />
          </button>
        </li>
        <li>
          <button className="menubtn" type="button" onClick={() => nav.geh({ v: 'neu' })}>
            <Plus />
            <span className="main">
              <span className="t">Lied hinzufügen</span>
              <span className="d">Lied außerhalb des Liederbuchs anlegen, Noten als PDF</span>
            </span>
            <Rechts size={18} />
          </button>
        </li>
        <li>
          {/* Übergangsweise: die frühere Sammlung, bis der Reiter „Übungen“ sie ersetzt */}
          <button className="menubtn" type="button" onClick={() => nav.reiter('sammlung')}>
            <Datei />
            <span className="main">
              <span className="t">Bisherige Übungssammlung</span>
              <span className="d">Übergangsweise: die frühere Sammlung mit Übungen und Erklärungen</span>
            </span>
            <Rechts size={18} />
          </button>
        </li>
      </ul>

      <AufDemGeraet />

      <section className="card">
        <h2>Anmeldung</h2>
        <p>Angemeldet als {email}</p>
        <button className="textbtn" type="button" onClick={abmelden} disabled={laeuft}>
          <Abmelden />
          Abmelden
        </button>
      </section>

      <p className="note">Stand der App: {__STAND__}</p>
    </>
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
    <section className="card">
      <h2>Auf diesem Gerät</h2>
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
    </section>
  )
}
