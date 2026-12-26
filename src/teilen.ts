import { ereignisTitel, type Ereignis } from './kalender'
import { kennung, type Lied } from './lied'

// Die Liederliste eines Termins als Text, z. B. für die Nachricht an Klavierspieler oder Technik.

type Namen = { dirigent: (l: Lied) => string | undefined; klavier: (l: Lied) => string | undefined }

export function terminText(ev: Ereignis, lieder: Lied[], namen: Namen): string {
  const zeilen = lieder.map((l, i) => {
    // Wer dirigiert und spielt, steht nur beim Gottesdienst dabei
    const wer = ev.art === 'gd' ? [namen.dirigent(l), namen.klavier(l) && `Klavier: ${namen.klavier(l)}`].filter(Boolean).join(', ') : ''
    return `${i + 1}. ${kennung(l)} ${l.titel}${wer ? ` (${wer})` : ''}`
  })
  return [ereignisTitel(ev), ...zeilen].join('\n')
}

const amHandy = () => window.matchMedia('(pointer: coarse)').matches

/** PDF am Handy über das Teilen-Menü weitergeben, sonst in einem neuen Tab zeigen.
 *  „nochmal“: Der Browser erlaubt es nur direkt nach einem Tipp, und der ist zu lange her. */
export async function pdfZeigen(datei: File): Promise<'gut' | 'nochmal'> {
  if (amHandy() && navigator.canShare?.({ files: [datei] })) {
    try {
      await navigator.share({ files: [datei] })
    } catch (e) {
      if (e instanceof Error && e.name === 'NotAllowedError') return 'nochmal'
      if (!(e instanceof Error && e.name === 'AbortError')) throw e
    }
    return 'gut'
  }
  const url = URL.createObjectURL(datei)
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return window.open(url, '_blank') ? 'gut' : 'nochmal'
}

/** Handy: Teilen-Menü; sonst in die Zwischenablage. Gibt zurück, was geschehen ist. */
export async function textTeilen(text: string): Promise<'geteilt' | 'kopiert' | 'abgebrochen' | 'fehler'> {
  if (typeof navigator.share === 'function' && amHandy()) {
    try {
      await navigator.share({ text })
      return 'geteilt'
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'abgebrochen'
      // sonst über die Zwischenablage versuchen
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'kopiert'
  } catch {
    return 'fehler'
  }
}
