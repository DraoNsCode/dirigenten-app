import { useCallback } from 'react'
import { fehlerText } from '../fehler'
import { kennung, type Lied } from '../lied'
import { useMeldung } from '../meldung'
import { useNoten } from '../noten'
import { pdfZeigen } from '../teilen'

/** Die PDF eines Liedes weitergeben: am Handy über das Teilen-Menü (drucken, senden, sichern), am PC in einem neuen Tab */
export function usePdfTeilen() {
  const { laden } = useNoten()
  const zeige = useMeldung()
  return useCallback(
    async (lied: Lied) => {
      if (!lied.noten_pfad) return
      try {
        const datei = new File([await laden(lied.noten_pfad)], `${kennung(lied)} ${lied.titel}.pdf`.replace(/[\\/:*?"<>|]/g, ''), {
          type: 'application/pdf',
        })
        // Hat das Laden zu lange gedauert, verlangt der Browser einen neuen Tipp
        if ((await pdfZeigen(datei)) === 'nochmal') {
          zeige('PDF ist geladen', { aktion: { text: 'Öffnen', tun: () => void pdfZeigen(datei) } })
        }
      } catch (e) {
        zeige(`PDF nicht geladen – ${fehlerText(e)}`, { fehler: true })
      }
    },
    [laden, zeige],
  )
}
