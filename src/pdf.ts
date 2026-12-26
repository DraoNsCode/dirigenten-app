// pdf.js (Mozilla) zeichnet PDFs in der App. Es wird erst beim ersten Gebrauch geladen (legacy-Ausgabe, auch für ältere iPhones).

type Pdfjs = typeof import('pdfjs-dist/legacy/build/pdf.mjs')
export type Pdf = Awaited<ReturnType<Pdfjs['getDocument']>['promise']>

// Zusatzdateien: Entpacker für eingescannte Seiten (JBIG2, JPEG 2000) und Ersatz für nicht eingebettete Schriften
const ZUSATZ = import.meta.env.PROD ? `${import.meta.env.BASE_URL}pdfjs/` : `${import.meta.env.BASE_URL}node_modules/pdfjs-dist/`

let laden: Promise<Pdfjs> | null = null
function ladePdfjs(): Promise<Pdfjs> {
  laden ??= (async () => {
    const [pdfjs, worker] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ])
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    return pdfjs
  })()
  laden.catch(() => (laden = null))
  return laden
}

/** Öffnet eine PDF. `daten` wird dabei verbraucht (an den Hintergrundprozess übergeben) – bei Bedarf vorher kopieren. */
export async function pdfOeffnen(daten: ArrayBuffer): Promise<{ pdf: Pdf; schliessen: () => void }> {
  const pdfjs = await ladePdfjs()
  const aufgabe = pdfjs.getDocument({
    data: new Uint8Array(daten),
    wasmUrl: new URL(`${ZUSATZ}wasm/`, window.location.origin).href,
    standardFontDataUrl: new URL(`${ZUSATZ}standard_fonts/`, window.location.origin).href,
  })
  return { pdf: await aufgabe.promise, schliessen: () => void aufgabe.destroy() }
}
