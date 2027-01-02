import { useCallback, useEffect, useRef, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { anfang, istNeuer, type Fassung, type Stelle } from './ablauf'

// Leinwand (Laptop) und Pult (Handy) halten denselben Stand. Sie schicken ihn einander über einen privaten Echtzeit-Kanal der Probe;
// gespeichert wird nichts. Jede Nachricht enthält den ganzen Stand samt Plan, deshalb kann nichts auseinanderlaufen: Wer den älteren
// hat, übernimmt den neueren. Ohne Verbindung arbeitet jedes Gerät für sich weiter.

export type Rolle = 'leinwand' | 'pult'
type Nachricht = Fassung & { rolle: Rolle; neuDa?: boolean }

/** So oft meldet sich die Leinwand */
const PULS_MS = 4_000
/** Kommt so lange nichts von ihr, gilt sie als nicht verbunden */
const STILLE_MS = 10_000

export function useAblauf(datum: string, plan: string[], rolle: Rolle) {
  const [ich] = useState(() => Math.random().toString(36).slice(2))
  const [fassung, setFassung] = useState<Fassung>(() => ({ nr: 0, von: ich, stelle: anfang(plan) }))
  const [leinwandDa, setLeinwandDa] = useState(false)
  const aktuell = useRef(fassung)
  const kanal = useRef<RealtimeChannel | null>(null)
  /** Erhöht sich, wenn die Verbindung neu aufgebaut werden soll */
  const [anlauf, setAnlauf] = useState(0)

  const senden = useCallback(
    (neuDa = false) => {
      const nachricht: Nachricht = { ...aktuell.current, rolle, neuDa }
      void kanal.current?.send({ type: 'broadcast', event: 'stand', payload: nachricht })
    },
    [rolle],
  )
  const uebernehmen = useCallback((f: Fassung) => {
    aktuell.current = f
    setFassung(f)
  }, [])

  useEffect(() => {
    let aktiv = true
    let stille = 0
    const k = supabase.channel(`einsingen:${datum}`, { config: { private: true, broadcast: { self: false } } })
    k.on('broadcast', { event: 'stand' }, ({ payload }) => {
      const n = payload as Nachricht
      if (n.rolle === 'leinwand') {
        setLeinwandDa(true)
        window.clearTimeout(stille)
        stille = window.setTimeout(() => setLeinwandDa(false), STILLE_MS)
      }
      const jetzt = aktuell.current
      if (istNeuer(n, jetzt)) uebernehmen({ nr: n.nr, von: n.von, stelle: n.stelle })
      // Der andere ist zurück oder gerade dazugekommen: ihm den geltenden Stand schicken
      if (istNeuer(jetzt, n) || (n.neuDa && rolle === 'leinwand')) senden()
    })
    k.on('broadcast', { event: 'ende' }, ({ payload }) => (payload as { rolle: Rolle }).rolle === 'leinwand' && setLeinwandDa(false))
    void supabase.realtime.setAuth().then(() => {
      if (!aktiv) return
      k.subscribe((status) => {
        if (!aktiv) return
        kanal.current = status === 'SUBSCRIBED' ? k : null
        if (status === 'SUBSCRIBED') senden(true)
      })
    })
    const puls = rolle === 'leinwand' ? window.setInterval(() => senden(), PULS_MS) : 0
    return () => {
      aktiv = false
      window.clearInterval(puls)
      window.clearTimeout(stille)
      if (kanal.current) void k.send({ type: 'broadcast', event: 'ende', payload: { rolle } })
      kanal.current = null
      void supabase.removeChannel(k)
    }
  }, [datum, rolle, anlauf, senden, uebernehmen])

  // Das iPhone trennt die Verbindung, sobald der Bildschirm gesperrt ist oder eine andere App vorn liegt: danach neu verbinden
  useEffect(() => {
    let weg = 0
    const wechsel = () => {
      if (document.visibilityState === 'hidden') weg = Date.now()
      else if (weg && Date.now() - weg > 2_000) setAnlauf((n) => n + 1)
    }
    const online = () => setAnlauf((n) => n + 1)
    document.addEventListener('visibilitychange', wechsel)
    window.addEventListener('online', online)
    return () => {
      document.removeEventListener('visibilitychange', wechsel)
      window.removeEventListener('online', online)
    }
  }, [])

  /** Bedienung auf diesem Gerät: gilt sofort hier und gleich darauf auf dem anderen */
  const bewege = useCallback(
    (f: (s: Stelle) => Stelle) => {
      const alt = aktuell.current
      const stelle = f(alt.stelle)
      if (stelle === alt.stelle || (stelle.pos === alt.stelle.pos && stelle.einheit === alt.stelle.einheit)) return
      uebernehmen({ nr: alt.nr + 1, von: ich, stelle })
      senden()
    },
    [ich, senden, uebernehmen],
  )

  return { stelle: fassung.stelle, bewege, leinwandDa }
}
