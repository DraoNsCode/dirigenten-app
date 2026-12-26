import { useMemo } from 'react'
import { Seite, Teil } from '../bausteine'
import { nachKennung, nachPause, useDaten, type Lied } from '../daten'
import { LIEDER_ANFANG, useNav, type LiederEinstellung } from '../navigation'
import { zeitraum } from '../statistik'
import { Rechts } from '../symbole'
import { LiedZeile } from './Lieder'

// Das Repertoire auf einen Blick: wie viele Lieder der Chor kann, welche oft und welche lange nicht dran waren und was es
// zu jedem Thema gibt. Am PC steht er im Reiter „Lieder“ rechts, solange kein Lied offen ist (fest), sonst im Menü.

const ZEILEN = 6

export default function Ueberblick({ fest }: { fest?: boolean }) {
  const nav = useNav()
  const daten = useDaten()
  const { anzahl, zuletzt, geplant, quartale } = daten.statistik

  const { oft, lange, stand, themen } = useMemo(() => {
    const erlernt = daten.liederListe.filter((l) => l.status === 'erlernt')
    return {
      oft: daten.liederListe
        .filter((l) => (anzahl.get(l.id) ?? 0) > 1)
        .sort((a, b) => (anzahl.get(b.id) ?? 0) - (anzahl.get(a.id) ?? 0) || nachKennung(a, b))
        .slice(0, ZEILEN),
      lange: erlernt
        .filter((l) => !geplant.has(l.id))
        .sort(nachPause(zuletzt))
        .slice(0, ZEILEN),
      stand: (['erlernt', 'in_arbeit', 'unbekannt'] as const).map((s) => [s, daten.liederListe.filter((l) => l.status === s).length] as const),
      themen: daten.themen
        .map((t) => ({
          id: t.id,
          name: t.name,
          alle: daten.liederListe.filter((l) => l.kategorie_id === t.id).length,
          erlernt: erlernt.filter((l) => l.kategorie_id === t.id).length,
        }))
        .filter((t) => t.alle > 0),
    }
  }, [daten.liederListe, daten.themen, daten.statistik])

  const oeffne = (l: Lied) => nav.geh({ v: 'lied', id: l.id })
  const zeigeListe = (teil: Partial<LiederEinstellung>) => {
    nav.setLieder({ ...LIEDER_ANFANG, ...teil })
    if (nav.aktiv !== 'lieder') nav.reiter('lieder')
  }
  const STAND = { erlernt: 'erlernt', in_arbeit: 'in Arbeit', unbekannt: 'unbekannt' }

  return (
    <Seite zurueck={fest ? undefined : 'Menü'} titel="Repertoire im Überblick" unter={`Gezählt wird ${zeitraum(quartale)}`}>
      {daten.stand.art === 'bereit' && (
        <>
          <div className="kennzahlen">
            {stand.map(([s, n]) => (
              <button key={s} type="button" aria-label={`${n} Lieder ${STAND[s]}, in der Liste zeigen`} onClick={() => zeigeListe({ status: s })}>
                <b>{n}</b>
                <span>{STAND[s]}</span>
              </button>
            ))}
          </div>
          {oft.length > 0 && (
            <Teil titel="Oft gesungen">
              <ul className="list">
                {oft.map((l) => (
                  <LiedZeile key={l.id} lied={l} onOeffne={oeffne} />
                ))}
              </ul>
            </Teil>
          )}
          {lange.length > 0 && (
            <Teil titel="Länger nicht gesungen">
              <ul className="list">
                {lange.map((l) => (
                  <LiedZeile key={l.id} lied={l} onOeffne={oeffne} />
                ))}
              </ul>
            </Teil>
          )}
          <Teil titel="Nach Themen">
            <ul className="list">
              {themen.map((t) => (
                <li key={t.id}>
                  <button className="listbtn" type="button" onClick={() => zeigeListe({ thema: t.id })}>
                    <span className="main">
                      <span className="title">{t.name}</span>
                      <span className="meta">
                        {t.erlernt} von {t.alle} {t.alle === 1 ? 'Lied' : 'Liedern'} erlernt
                      </span>
                    </span>
                    <Rechts size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </Teil>
        </>
      )}
    </Seite>
  )
}
