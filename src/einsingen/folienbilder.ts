import { pdfOeffnen, type Pdf } from '../pdf'
import type { Folie } from './folie'

// Die Folien als Bilder, für die Leinwand und die Vorschau im Plan. Sie entstehen aus demselben PDF wie beim Export (folien.ts),
// deshalb sieht alles genau gleich aus. Erzeugt wird nur, was gebraucht wird, und jede Folie nur einmal.

/** Eine Folie oder die Deckfolie mit Logo und Datum */
export type Bildwunsch = Folie | 'deckfolie'

type Seite = { pdf: Pdf; nr: number }
type Auftrag = { schluessel: string; folie: Folie | null; gut: (s: Seite) => void; schlecht: (e: unknown) => void }

const DECKFOLIE = 'deckfolie'
/** So viele Folien kommen höchstens zusammen in ein PDF, damit eine dringend gebrauchte nicht lange wartet */
const PAKET = 8
/** So viele große Bilder bleiben im Speicher (je etwa 8 MB) */
const GROSSE = 8
const GROSS_AB = 700

export class Folienbilder {
  private seiten = new Map<string, Promise<Seite>>()
  private bilder = new Map<string, Promise<HTMLCanvasElement>>()
  private warten: Auftrag[] = []
  private laeuft = false
  private offen: (() => void)[] = []
  private zu = false

  constructor(private datum: Date) {}

  /** Die Folie in dieser Breite (Pixel), fertig gezeichnet. Das Bild gehört dem Speicher hier: zum Anzeigen abzeichnen. */
  bild(wunsch: Bildwunsch, breite: number): Promise<HTMLCanvasElement> {
    const schluessel = wunsch === DECKFOLIE ? DECKFOLIE : JSON.stringify(wunsch)
    const name = `${breite}|${schluessel}`
    const da = this.bilder.get(name)
    this.bilder.delete(name)
    const bild = da ?? this.zeichnen(schluessel, wunsch === DECKFOLIE ? null : wunsch, breite)
    this.bilder.set(name, bild) // hinten einreihen: zuletzt gebraucht
    if (!da) bild.catch(() => this.bilder.delete(name))
    const grosse = [...this.bilder.keys()].filter((n) => parseInt(n) >= GROSS_AB)
    for (const n of grosse.slice(0, Math.max(0, grosse.length - GROSSE))) this.bilder.delete(n)
    return bild
  }

  schliessen() {
    this.zu = true
    this.offen.forEach((f) => f())
  }

  private async zeichnen(schluessel: string, folie: Folie | null, breite: number) {
    const { pdf, nr } = await this.seite(schluessel, folie)
    const seite = await pdf.getPage(nr)
    const viewport = seite.getViewport({ scale: breite / seite.getViewport({ scale: 1 }).width })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    await seite.render({ canvas, viewport }).promise
    return canvas
  }

  private seite(schluessel: string, folie: Folie | null): Promise<Seite> {
    let s = this.seiten.get(schluessel)
    if (!s) {
      s = new Promise<Seite>((gut, schlecht) => this.warten.push({ schluessel, folie, gut, schlecht }))
      this.seiten.set(schluessel, s)
      s.catch(() => this.seiten.delete(schluessel))
      void this.erzeugen()
    }
    return s
  }

  private async erzeugen() {
    if (this.laeuft) return
    this.laeuft = true
    // Kurz sammeln: Was im selben Augenblick verlangt wird, kommt in ein PDF
    await new Promise((r) => setTimeout(r))
    while (this.warten.length) {
      const los = this.warten.splice(0, PAKET)
      try {
        const folien = los.filter((a) => a.folie)
        const { folienPdf } = await import('./folien')
        const blob = await folienPdf(folien.map((a) => a.folie!), undefined, undefined, { titel: 'Chorprobe', datum: this.datum })
        const { pdf, schliessen } = await pdfOeffnen(await blob.arrayBuffer())
        if (this.zu) schliessen()
        else this.offen.push(schliessen)
        // Seite 1 ist immer die Deckfolie
        for (const a of los) a.gut({ pdf, nr: a.folie ? folien.indexOf(a) + 2 : 1 })
      } catch (e) {
        for (const a of los) a.schlecht(e)
      }
    }
    this.laeuft = false
  }
}

// Plan und Leinwand teilen sich die Bilder einer Probe: Beim Vorführen sind die Folien der Vorschau schon fertig
let zuletzt: { datum: string; bilder: Folienbilder } | null = null
export function folienbilder(datum: Date): Folienbilder {
  const d = datum.toDateString()
  if (zuletzt?.datum !== d) {
    zuletzt?.bilder.schliessen()
    zuletzt = { datum: d, bilder: new Folienbilder(datum) }
  }
  return zuletzt.bilder
}

/** Ein fertiges Bild auf das sichtbare Canvas abzeichnen */
export function abzeichnen(ziel: HTMLCanvasElement, bild: HTMLCanvasElement) {
  ziel.width = bild.width
  ziel.height = bild.height
  ziel.getContext('2d')?.drawImage(bild, 0, 0)
}

/** Farbe des Grunds, wie sie im Bild wirklich ankommt (das PDF rundet Farben) */
export function grundVon(bild: HTMLCanvasElement): string {
  const punkt = document.createElement('canvas')
  punkt.width = punkt.height = 1
  const stift = punkt.getContext('2d', { willReadFrequently: true })
  stift?.drawImage(bild, 2, 2, 1, 1, 0, 0, 1, 1)
  const [rot, gruen, blau] = stift?.getImageData(0, 0, 1, 1).data ?? [251, 250, 246]
  return `rgb(${rot}, ${gruen}, ${blau})`
}
