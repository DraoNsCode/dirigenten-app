import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { anmeldungAbgelaufen, supabase } from './supabase'
import type { Zeile } from './datenbank.types'
import {
  findeEintrag,
  mitEintraegen,
  naechstePosition,
  ohneEintraege,
  proTermin,
  termineZurueck,
  verschoben,
  type Eintrag,
} from './eintraege'
import { fehlerText, istDoppelt, istNetzfehler, istWeg, OhneSitzung } from './fehler'
import { lies, schreib } from './geraet'
import { ereignisseDerWoche, heute, iso, montagVon, terminKurz, type Ereignis } from './kalender'
import { kennung, nachKennung, type Lied } from './lied'
import { useMeldung } from './meldung'
import { statistikVon, type Statistik } from './statistik'
import { useTag } from './tag'
import { mitPlan, type Plan } from './themen/plan'

export * from './lied'

export type Thema = Zeile<'kategorien'>
export type Person = Zeile<'dirigenten'>
export type Hinweis = Zeile<'hinweise'>
export type HinweisArt = 'notiz' | 'problem' | 'uebeansatz'

export type LiedAenderung = Partial<Pick<Lied, 'status' | 'dirigent_id' | 'klavierspieler_id'>>
export type HinweisAenderung = Partial<Pick<Hinweis, 'art' | 'text' | 'geschlossen'>>

/** Angaben für ein neues Lied außerhalb des Liederbuchs; Kürzel (ZD/ZR) und Nummer vergibt die Datenbank */
export type NeuesLied = Pick<Lied, 'titel' | 'kategorie_id' | 'schwierigkeit' | 'status' | 'dirigent_id' | 'klavierspieler_id'> & {
  sprache: 'D' | 'R'
}

/** Größte erlaubte Noten-Datei (wie im Speicher eingestellt) */
export const NOTEN_MAX_BYTES = 20 * 1024 * 1024

/** Prüft eine gewählte Noten-Datei; gibt einen Hinweistext zurück oder null, wenn sie passt */
export function notenPruefen(datei: File): string | null {
  const istPdf = datei.type === 'application/pdf' || /\.pdf$/i.test(datei.name)
  if (!istPdf) return 'Bitte eine PDF-Datei wählen.'
  if (datei.size > NOTEN_MAX_BYTES) return 'Die PDF ist größer als 20 MB.'
  return null
}

/** Alles, was die App aus der Datenbank braucht. Es ist klein genug, um es immer ganz zu laden. */
type Bestand = {
  lieder: Lied[]
  themen: Thema[]
  dirigenten: Person[]
  klavierspieler: Person[]
  eintraege: Eintrag[]
  hinweise: Hinweis[]
  /** Einsingen je Probe; fehlt in einem Abzug aus der Zeit davor */
  einsingen?: Plan[]
}
const LEER: Bestand = { lieder: [], themen: [], dirigenten: [], klavierspieler: [], eintraege: [], hinweise: [] }
const KEINE_PLAENE: Plan[] = []

/** Abzug des Bestands auf dem Gerät. Ändert sich sein Aufbau, die Fassung erhöhen – ein alter Abzug wird dann übergangen. */
type Abzug = { fassung: 1; um: number; bestand: Bestand }

type Stand = { art: 'laedt' } | { art: 'bereit' } | { art: 'fehler'; text: string }

type DatenKontext = {
  stand: Stand
  /** Das letzte Laden oder Speichern scheiterte an der Verbindung: gezeigt wird der Stand vom Gerät */
  offline: boolean
  /** Zeitpunkt des letzten vollständigen Ladens (ms), null = noch nie */
  geladenUm: number | null
  lieder: Map<number, Lied>
  liederListe: Lied[]
  /** Themen (in der Datenbank: kategorien), in Anzeigereihenfolge */
  themen: Thema[]
  dirigenten: Person[]
  klavierspieler: Person[]
  /** Lied-IDs je Ereignis-Kennung, in der gespeicherten Reihenfolge (im Wochenplan per Ziehen änderbar) */
  proEreignis: Map<string, number[]>
  /** Ereignis-Kennungen, zu denen es Einträge gibt */
  ereignisIds: string[]
  /** Hinweise je Lied, neueste zuerst */
  hinweise: Map<number, Hinweis[]>
  offeneHinweise: Map<number, number>
  statistik: Statistik
  neuLaden: () => Promise<void>
  eintragen: (ev: Ereignis, liedId: number) => Promise<boolean>
  /** Entfernt das Lied und gibt den alten Eintrag zurück (für „Rückgängig“), oder null, wenn es nicht ging */
  entfernen: (ev: Ereignis, liedId: number) => Promise<Eintrag | null>
  /** Einen entfernten Eintrag an seine alte Stelle zurücksetzen */
  wiederherstellen: (eintrag: Eintrag) => Promise<boolean>
  uebernehmen: (ev: Ereignis, liedIds: number[]) => Promise<number>
  /** Lied innerhalb eines Termins umsortieren oder in einen anderen Termin derselben Art verschieben;
   *  reihenfolge = alle Lieder des Zieltermins in der neuen Reihenfolge */
  ablegen: (liedId: number, von: Ereignis, nach: Ereignis, reihenfolge: number[]) => Promise<boolean>
  /** Anderer Gottesdienst derselben Woche, in dem das Lied schon steht (bei Proben nie) */
  schonInDerWoche: (ev: Ereignis, liedId: number) => Ereignis | undefined
  /** In der App änderbare Angaben eines Liedes: Status, Dirigent, Klavierspieler */
  aendereLied: (liedId: number, aenderung: LiedAenderung) => Promise<boolean>
  /** Einsingen je Probe, unsortiert (themen/plan.ts) */
  einsingen: Plan[]
  /** Übungen einer Probe speichern; ersetzt ihren bisherigen Plan */
  einsingenSetzen: (datum: string, einheiten: string[]) => Promise<boolean>
  hinweisAnlegen: (liedId: number, art: HinweisArt, text: string) => Promise<boolean>
  hinweisAendern: (id: number, aenderung: HinweisAenderung) => Promise<boolean>
  /** Lied außerhalb des Liederbuchs anlegen; gibt das neue Lied zurück oder null */
  liedAnlegen: (neu: NeuesLied) => Promise<Lied | null>
  /** Noten eines Zettel-Liedes hochladen, ersetzen (datei) oder entfernen (null); gibt einen Fehlertext oder null zurück */
  notenSetzen: (lied: Lied, datei: File | null) => Promise<string | null>
  /** Zettel-Lied ganz löschen, mit Einträgen und Hinweisen; vorher wird `davor` ausgeführt (z. B. Seite schließen) */
  liedLoeschen: (liedId: number, davor?: () => void) => Promise<boolean>
}

const Kontext = createContext<DatenKontext | null>(null)

export function useDaten() {
  const k = useContext(Kontext)
  if (!k) throw new Error('useDaten außerhalb von DatenProvider')
  return k
}

const SEITE = 1000 // Supabase liefert höchstens 1000 Zeilen je Anfrage
const NEU_NACH_MS = 20_000 // beim Zurückkehren in die App
const GEDULD_MS = 5_000 // danach gilt die Verbindung als fehlend, auch wenn die Anfrage noch läuft
const NEU_ALLE_MS = 120_000 // solange sie offen im Bild ist (Änderungen der anderen Dirigenten)

async function alleEintraege(): Promise<Eintrag[]> {
  const r: Eintrag[] = []
  for (let von = 0; ; von += SEITE) {
    const { data, error } = await supabase
      .from('eintraege')
      .select('datum, termin, lied_id, erstellt_am, reihenfolge')
      .order('erstellt_am')
      .order('id')
      .range(von, von + SEITE - 1)
    if (error) throw error
    r.push(...data)
    if (data.length < SEITE) return r
  }
}

/** Die Tabelle gibt es erst ab dieser Fassung der App. Fehlt sie in der Datenbank, geht alles andere trotzdem. */
async function allePlaene(): Promise<Plan[]> {
  const { data, error } = await supabase.from('einsingen').select('datum, einheiten').order('datum')
  if (error && error.code !== 'PGRST205') throw error
  return data ?? []
}

async function bestandLaden(): Promise<Bestand> {
  if (navigator.onLine === false) throw new OhneSitzung()
  // Ohne gültige Sitzung fragt Supabase als „nicht angemeldet“ und bekommt leere Listen statt eines Fehlers.
  // Die dürfen den Stand auf dem Gerät nie überschreiben.
  const { data: s } = await supabase.auth.getSession()
  if (!s.session) throw new OhneSitzung()
  const [l, e, h, k, d, kl, einsingen] = await Promise.all([
    supabase.from('lieder').select('*').order('kuerzel').order('nummer'),
    alleEintraege(),
    supabase.from('hinweise').select('*').order('datum', { ascending: false }).order('id', { ascending: false }),
    supabase.from('kategorien').select('*').order('reihenfolge'),
    supabase.from('dirigenten').select('*').order('reihenfolge'),
    supabase.from('klavierspieler').select('*').order('reihenfolge'),
    allePlaene(),
  ])
  for (const r of [l, h, k, d, kl]) if (r.error) throw r.error
  return {
    lieder: l.data ?? [],
    themen: k.data ?? [],
    dirigenten: d.data ?? [],
    klavierspieler: kl.data ?? [],
    eintraege: e,
    hinweise: h.data ?? [],
    einsingen,
  }
}

export function DatenProvider({ children }: { children: ReactNode }) {
  const zeige = useMeldung()
  const tag = useTag()
  const [stand, setStand] = useState<Stand>({ art: 'laedt' })
  const [bestand, setBestand] = useState<Bestand>(LEER)
  const [offline, setOffline] = useState(false)
  const [geladenUm, setGeladenUm] = useState<number | null>(null)
  const { lieder: liederListe, themen, dirigenten, klavierspieler, eintraege } = bestand

  const zuletztGeladen = useRef(0)
  const laedt = useRef<Promise<void> | null>(null)
  /** Laufende Schreibvorgänge und eine Nummer, die sich mit jedem Beginn und Ende ändert */
  const schreibt = useRef({ offen: 0, nr: 0 })

  const setEintraege = useCallback((f: (alt: Eintrag[]) => Eintrag[]) => setBestand((b) => ({ ...b, eintraege: f(b.eintraege) })), [])
  const setLieder = useCallback((f: (alt: Lied[]) => Lied[]) => setBestand((b) => ({ ...b, lieder: f(b.lieder) })), [])
  const setHinweise = useCallback((f: (alt: Hinweis[]) => Hinweis[]) => setBestand((b) => ({ ...b, hinweise: f(b.hinweise) })), [])

  // ---------- Laden ----------

  const ladeAlles = useCallback(async () => {
    // Supabase versucht bis zu einer halben Minute, eine abgelaufene Anmeldung zu erneuern. So lange soll niemand
    // glauben, der gezeigte Stand sei aktuell.
    const geduld = window.setTimeout(() => setOffline(true), GEDULD_MS)
    try {
      // Wurde während des Ladens gespeichert, kann das Geladene älter sein als das Gezeigte: noch einmal laden
      for (let versuch = 0; ; versuch++) {
        const nr = schreibt.current.nr
        const neu = await bestandLaden()
        if (nr !== schreibt.current.nr || schreibt.current.offen > 0) {
          if (versuch >= 4) {
            setOffline(false) // geantwortet hat die Datenbank ja
            break
          }
          await new Promise((r) => setTimeout(r, 600))
          continue
        }
        setBestand(neu)
        setStand({ art: 'bereit' })
        setOffline(false)
        zuletztGeladen.current = Date.now()
        setGeladenUm(zuletztGeladen.current)
        break
      }
    } catch (err) {
      setOffline(istNetzfehler(err))
      setStand((s) => (s.art === 'bereit' ? s : { art: 'fehler', text: fehlerText(err) }))
    } finally {
      window.clearTimeout(geduld)
    }
  }, [])

  /** Alles neu laden; läuft es schon, wird darauf gewartet */
  const neuLaden = useCallback(() => {
    laedt.current ??= ladeAlles().finally(() => (laedt.current = null))
    return laedt.current
  }, [ladeAlles])

  useEffect(() => {
    // Zuerst der letzte Stand vom Gerät (sofort, auch ohne Verbindung), dann der aktuelle aus der Datenbank
    let aktiv = true
    lies<Abzug>('daten', 'bestand').then((a) => {
      if (!aktiv || zuletztGeladen.current || a?.fassung !== 1) return
      setBestand(a.bestand)
      setGeladenUm(a.um)
      setStand({ art: 'bereit' })
    })
    neuLaden()

    const nachladen = (nach: number) => {
      if (document.visibilityState === 'visible' && Date.now() - zuletztGeladen.current > nach) neuLaden()
    }
    const sichtbar = () => nachladen(NEU_NACH_MS)
    const online = () => nachladen(0)
    const uhr = window.setInterval(() => nachladen(NEU_ALLE_MS), 30_000)
    document.addEventListener('visibilitychange', sichtbar)
    window.addEventListener('online', online)
    return () => {
      aktiv = false
      window.clearInterval(uhr)
      document.removeEventListener('visibilitychange', sichtbar)
      window.removeEventListener('online', online)
    }
  }, [neuLaden])

  // Jeden Stand auf dem Gerät ablegen, kurz verzögert (mehrere Änderungen hintereinander nur einmal)
  useEffect(() => {
    if (stand.art !== 'bereit' || geladenUm === null) return
    const t = window.setTimeout(() => schreib('daten', 'bestand', { fassung: 1, um: geladenUm, bestand } satisfies Abzug), 400)
    return () => window.clearTimeout(t)
  }, [bestand, stand.art, geladenUm])

  // ---------- Speichern ----------

  const offlineRef = useRef(offline)
  offlineRef.current = offline

  /** Schreibvorgang anmelden, damit ein gleichzeitiges Laden ihn nicht überschreibt */
  const speichern = useCallback(async <T extends { error: unknown }>(f: () => PromiseLike<T>): Promise<T | { data: null; error: OhneSitzung }> => {
    // Steht fest, dass es nicht gehen kann, das sofort sagen, statt die Änderung eine halbe Minute lang zu zeigen
    if (navigator.onLine === false || (offlineRef.current && anmeldungAbgelaufen())) {
      void neuLaden()
      return { data: null, error: new OhneSitzung() }
    }
    schreibt.current.offen++
    schreibt.current.nr++
    try {
      return await f()
    } finally {
      schreibt.current.offen--
      schreibt.current.nr++
    }
  }, [neuLaden])

  /** „Nicht gespeichert – keine Verbindung“ */
  const melde = useCallback(
    (was: string, fehler: unknown) => {
      if (istNetzfehler(fehler)) setOffline(true)
      zeige(`${was} – ${fehlerText(fehler)}`, { fehler: true })
    },
    [zeige],
  )

  // ---------- Abgeleitetes ----------

  const lieder = useMemo(() => new Map(liederListe.map((l) => [l.id, l])), [liederListe])
  const proEreignis = useMemo(() => proTermin(eintraege), [eintraege])
  const ereignisIds = useMemo(() => Array.from(proEreignis.keys()), [proEreignis])
  // `tag` gehört dazu: Um Mitternacht wird aus „geplant“ „gesungen“
  const statistik = useMemo<Statistik>(() => statistikVon(eintraege, heute()), [eintraege, tag])
  const hinweise = useMemo(() => {
    const m = new Map<number, Hinweis[]>()
    for (const h of bestand.hinweise) m.set(h.lied_id, [...(m.get(h.lied_id) ?? []), h])
    return m
  }, [bestand.hinweise])
  const offeneHinweise = useMemo(() => {
    const m = new Map<number, number>()
    for (const h of bestand.hinweise) if (!h.geschlossen) m.set(h.lied_id, (m.get(h.lied_id) ?? 0) + 1)
    return m
  }, [bestand.hinweise])

  // Ein Lied steht in einer Woche höchstens in einem Gottesdienst
  const schonInDerWoche = useCallback(
    (ev: Ereignis, liedId: number) =>
      ev.art !== 'gd'
        ? undefined
        : ereignisseDerWoche(montagVon(ev.datum)).find(
            (e) => e.art === 'gd' && e.id !== ev.id && (proEreignis.get(e.id) ?? []).includes(liedId),
          ),
    [proEreignis],
  )

  // ---------- Einträge ----------

  const wiederherstellen = useCallback(
    async (neu: Eintrag) => {
      const { datum, termin, lied_id, reihenfolge } = neu
      setEintraege((alt) => mitEintraegen(alt, [neu]))
      const { error } = await speichern(() => supabase.from('eintraege').insert({ datum, termin, lied_id, reihenfolge }))
      if (error && !istDoppelt(error)) {
        setEintraege((alt) => ohneEintraege(alt, { iso: datum, termin }, [lied_id]))
        melde('Nicht gespeichert', error)
        return false
      }
      return true
    },
    [setEintraege, speichern, melde],
  )

  const eintragen = useCallback(
    async (ev: Ereignis, liedId: number) => {
      if (proEreignis.get(ev.id)?.includes(liedId)) return true
      const belegt = schonInDerWoche(ev, liedId)
      if (belegt) {
        const l = lieder.get(liedId)
        zeige(`${l ? kennung(l) : 'Lied'} ist schon ${terminKurz(belegt)} eingetragen`)
        return false
      }
      return wiederherstellen({
        datum: ev.iso,
        termin: ev.termin,
        lied_id: liedId,
        erstellt_am: new Date().toISOString(),
        reihenfolge: naechstePosition(eintraege, ev),
      })
    },
    [proEreignis, schonInDerWoche, lieder, eintraege, zeige, wiederherstellen],
  )

  const entfernen = useCallback(
    async (ev: Ereignis, liedId: number) => {
      const alter = findeEintrag(eintraege, ev, liedId)
      if (!alter) return null
      setEintraege((alt) => ohneEintraege(alt, ev, [liedId]))
      const { error } = await speichern(() =>
        supabase.from('eintraege').delete().eq('datum', ev.iso).eq('termin', ev.termin).eq('lied_id', liedId),
      )
      if (error) {
        setEintraege((alt) => mitEintraegen(alt, [alter]))
        melde('Nicht entfernt', error)
        return null
      }
      return alter
    },
    [eintraege, setEintraege, speichern, melde],
  )

  const uebernehmen = useCallback(
    async (ev: Ereignis, liedIds: number[]) => {
      const schon = new Set(proEreignis.get(ev.id) ?? [])
      const offen = liedIds.filter((id) => !schon.has(id) && !schonInDerWoche(ev, id))
      if (!offen.length) return 0
      const jetzt = Date.now()
      const ab = naechstePosition(eintraege, ev)
      const zeilen = offen.map((id, i) => ({ datum: ev.iso, termin: ev.termin, lied_id: id, reihenfolge: ab + i }))
      setEintraege((alt) => mitEintraegen(alt, zeilen.map((z, i) => ({ ...z, erstellt_am: new Date(jetzt + i).toISOString() }))))
      const gespeichert: number[] = []
      const { error: fehler } = await speichern(async () => {
        const { error } = await supabase.from('eintraege').insert(zeilen)
        if (!error) gespeichert.push(...offen)
        if (!error || !istDoppelt(error)) return { error }
        // Ein anderer Dirigent hat inzwischen etwas davon eingetragen: einzeln versuchen
        let letzter: typeof error | null = null
        for (const z of zeilen) {
          const r = await supabase.from('eintraege').insert(z)
          if (r.error && !istDoppelt(r.error)) letzter = r.error
          else gespeichert.push(z.lied_id)
        }
        return { error: letzter }
      })
      if (fehler) {
        setEintraege((alt) => ohneEintraege(alt, ev, offen.filter((id) => !gespeichert.includes(id))))
        melde(gespeichert.length ? 'Nicht alles übernommen' : 'Nicht übernommen', fehler)
      }
      return gespeichert.length
    },
    [proEreignis, schonInDerWoche, eintraege, setEintraege, speichern, melde],
  )

  const ablegen = useCallback(
    async (liedId: number, von: Ereignis, nach: Ereignis, reihenfolge: number[]) => {
      const vorher = eintraege
      setEintraege((alt) => verschoben(alt, liedId, von, nach, reihenfolge))
      const { error } = await speichern(() =>
        supabase.rpc('eintrag_ablegen', {
          lied: liedId,
          von_datum: von.iso,
          von_termin: von.termin,
          nach_datum: nach.iso,
          nach_termin: nach.termin,
          lieder: reihenfolge,
        }),
      )
      if (!error) return true
      setEintraege((alt) => termineZurueck(alt, vorher, [von, nach]))
      if (istWeg(error) || istDoppelt(error)) {
        // Ein anderer Dirigent hat inzwischen etwas geändert
        zeige('Inzwischen geändert – Wochenplan neu geladen')
        neuLaden()
      } else melde('Nicht verschoben', error)
      return false
    },
    [eintraege, setEintraege, speichern, melde, zeige, neuLaden],
  )

  // ---------- Lieder ----------

  const aendereLied = useCallback(
    async (liedId: number, aenderung: LiedAenderung) => {
      const vorher = lieder.get(liedId)
      const setze = (teil: LiedAenderung) => setLieder((alt) => alt.map((l) => (l.id === liedId ? { ...l, ...teil } : l)))
      setze(aenderung)
      const { error } = await speichern(() => supabase.from('lieder').update(aenderung).eq('id', liedId))
      if (error) {
        // Nur die Angaben zurücknehmen, die hier geändert wurden
        if (vorher) setze(Object.fromEntries(Object.keys(aenderung).map((k) => [k, vorher[k as keyof LiedAenderung]])))
        melde('Nicht gespeichert', error)
        return false
      }
      return true
    },
    [lieder, setLieder, speichern, melde],
  )

  const liedAnlegen = useCallback(
    async (neu: NeuesLied) => {
      const { data, error } = await speichern(() => supabase.from('lieder').insert(neu).select().single())
      if (error || !data) {
        melde('Nicht angelegt', error)
        return null
      }
      setLieder((alt) => [...alt, data].sort(nachKennung))
      return data
    },
    [setLieder, speichern, melde],
  )

  const notenSetzen = useCallback(
    async (lied: Lied, datei: File | null) => {
      const speicher = supabase.storage.from('noten')
      const alt = lied.noten_pfad
      let pfad: string | null = null
      if (datei) {
        const problem = notenPruefen(datei)
        if (problem) return problem
        // Eindeutiger Dateiname je Hochladen, z. B. zettel/ZD003-1731250000000.pdf
        pfad = `zettel/${lied.kuerzel}${String(lied.nummer).padStart(3, '0')}-${Date.now()}.pdf`
        const hoch = await speicher.upload(pfad, datei, { contentType: 'application/pdf', upsert: false })
        if (hoch.error) return `Noten nicht hochgeladen – ${fehlerText(hoch.error)}.`
      }
      const { error } = await speichern(() => supabase.from('lieder').update({ noten_pfad: pfad }).eq('id', lied.id))
      if (error) {
        if (pfad) speicher.remove([pfad])
        return `Nicht gespeichert – ${fehlerText(error)}.`
      }
      setLieder((liste) => liste.map((l) => (l.id === lied.id ? { ...l, noten_pfad: pfad } : l)))
      // Die alte Datei wird nicht mehr gebraucht
      if (alt?.startsWith('zettel/')) speicher.remove([alt])
      return null
    },
    [setLieder, speichern],
  )

  const liedLoeschen = useCallback(
    async (liedId: number, davor?: () => void) => {
      const { data, error } = await speichern(() => supabase.rpc('lied_loeschen', { lied: liedId }))
      if (error) {
        if (istWeg(error)) {
          zeige('Lied nicht gefunden – schon gelöscht?', { fehler: true })
          neuLaden()
        } else melde('Nicht gelöscht', error)
        return false
      }
      davor?.()
      setBestand((b) => ({
        ...b,
        lieder: b.lieder.filter((l) => l.id !== liedId),
        eintraege: b.eintraege.filter((e) => e.lied_id !== liedId),
        hinweise: b.hinweise.filter((h) => h.lied_id !== liedId),
      }))
      if (data?.startsWith('zettel/')) supabase.storage.from('noten').remove([data])
      return true
    },
    [speichern, zeige, melde, neuLaden],
  )

  // ---------- Einsingen ----------

  const einsingen = bestand.einsingen ?? KEINE_PLAENE
  const einsingenRef = useRef(einsingen)
  einsingenRef.current = einsingen
  /** Je Probe der Plan, der gerade gespeichert wird. Kommt währenddessen eine Änderung dazu, geht danach nur der letzte Stand hinaus. */
  const planLauf = useRef(new Map<string, { neu: string[]; fertig: Promise<boolean> }>())

  const einsingenSetzen = useCallback(
    (datum: string, einheiten: string[]) => {
      const setze = (p: Plan | undefined) =>
        setBestand((b) => {
          const alt = b.einsingen ?? KEINE_PLAENE
          return { ...b, einsingen: p ? mitPlan(alt, p) : alt.filter((x) => x.datum !== datum) }
        })
      setze({ datum, einheiten })
      const da = planLauf.current.get(datum)
      if (da) {
        da.neu = einheiten
        return da.fertig
      }
      let gespeichert = einsingenRef.current.find((p) => p.datum === datum)
      const lauf = { neu: einheiten, fertig: Promise.resolve(true) }
      planLauf.current.set(datum, lauf)
      lauf.fertig = (async () => {
        for (;;) {
          const los = lauf.neu
          const { error } = await speichern(() => supabase.from('einsingen').upsert({ datum, einheiten: los }, { onConflict: 'datum' }))
          if (!error && lauf.neu !== los) {
            gespeichert = { datum, einheiten: los }
            continue
          }
          planLauf.current.delete(datum)
          if (!error) return true
          setze(gespeichert)
          melde('Nicht gespeichert', error)
          return false
        }
      })()
      return lauf.fertig
    },
    [speichern, melde],
  )

  // ---------- Hinweise ----------

  const hinweisAnlegen = useCallback(
    async (liedId: number, art: HinweisArt, text: string) => {
      const { data, error } = await speichern(() =>
        supabase.from('hinweise').insert({ lied_id: liedId, art, text, datum: iso(heute()) }).select().single(),
      )
      if (error || !data) {
        melde('Nicht gespeichert', error)
        return false
      }
      setHinweise((alt) => [data, ...alt])
      return true
    },
    [setHinweise, speichern, melde],
  )

  const hinweisAendern = useCallback(
    async (id: number, aenderung: HinweisAenderung) => {
      const { error } = await speichern(() => supabase.from('hinweise').update(aenderung).eq('id', id))
      if (error) {
        melde('Nicht gespeichert', error)
        return false
      }
      setHinweise((alt) => alt.map((h) => (h.id === id ? { ...h, ...aenderung } : h)))
      return true
    },
    [setHinweise, speichern, melde],
  )

  const wert: DatenKontext = {
    stand,
    offline,
    geladenUm,
    lieder,
    liederListe,
    themen,
    dirigenten,
    klavierspieler,
    proEreignis,
    ereignisIds,
    hinweise,
    offeneHinweise,
    statistik,
    einsingen,
    einsingenSetzen,
    neuLaden,
    eintragen,
    entfernen,
    wiederherstellen,
    uebernehmen,
    ablegen,
    schonInDerWoche,
    aendereLied,
    hinweisAnlegen,
    hinweisAendern,
    liedAnlegen,
    notenSetzen,
    liedLoeschen,
  }
  return <Kontext.Provider value={wert}>{children}</Kontext.Provider>
}

/** Lied-IDs aller Gottesdienste in der Woche eines Termins */
export function liederInGottesdiensten(proEreignis: Map<string, number[]>, ev: Ereignis) {
  return new Set(
    ereignisseDerWoche(montagVon(ev.datum))
      .filter((e) => e.art === 'gd')
      .flatMap((e) => proEreignis.get(e.id) ?? []),
  )
}
