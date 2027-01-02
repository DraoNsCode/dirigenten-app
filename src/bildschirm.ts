import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'

// Gemeinsames der bildschirmfüllenden Ansichten: Notenmappe, Leinwand und Pult

export type Mass = { b: number; h: number }

/** Größe eines Elements, auch nach dem Drehen */
export function useMass(ref: RefObject<HTMLElement | null>): Mass {
  const [mass, setMass] = useState<Mass>({ b: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const messen = () => setMass((alt) => (alt.b === el.clientWidth && alt.h === el.clientHeight ? alt : { b: el.clientWidth, h: el.clientHeight }))
    messen()
    const beobachter = new ResizeObserver(messen)
    beobachter.observe(el)
    return () => beobachter.disconnect()
  }, [ref])
  return mass
}

/** Bildschirm anlassen, solange die Ansicht offen ist (wo der Browser das kann) */
export function useWachbleiben() {
  useEffect(() => {
    let offen = true
    let sperre: WakeLockSentinel | undefined
    const holen = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        sperre = await navigator.wakeLock?.request('screen')
        if (!offen) void sperre?.release()
      } catch {
        // z. B. Stromsparmodus: Dann gilt die Einstellung des Geräts
      }
    }
    void holen()
    document.addEventListener('visibilitychange', holen)
    return () => {
      offen = false
      document.removeEventListener('visibilitychange', holen)
      void sperre?.release()
    }
  }, [])
}
