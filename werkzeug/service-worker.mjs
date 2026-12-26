// Vite-Erweiterung: schreibt beim Bauen sw.js mit der Liste aller Dateien, die die App ohne Verbindung braucht,
// und legt die Zusatzdateien von pdf.js (Entpacker für eingescannte Noten, Ersatzschriften) daneben.

import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const WURZEL = join(import.meta.dirname, '..')
const PDFJS = join(WURZEL, 'node_modules', 'pdfjs-dist')

/** Nicht vorab laden: ältere Schriftformate, nicht gebrauchte Zeichensätze und Teile von jsPDF, die die App nicht benutzt */
const UNNOETIG = /\.woff$|vietnamese|latin-ext|html2canvas|purify/

/** Nur diese Zusatzdateien von pdf.js: JBIG2 und JPEG 2000 stecken in Scans, die Schriften in PDFs ohne eingebettete Schrift */
const PDF_DATEIEN = /^(jbig2|openjpeg|qcms).*\.wasm$|\.(pfb|ttf)$|^LICENSE/
const pdfDateien = () =>
  ['wasm', 'standard_fonts'].flatMap((ordner) =>
    readdirSync(join(PDFJS, ordner)).filter((d) => PDF_DATEIEN.test(d)).map((name) => ({ ordner, name })),
  )

export function serviceWorker() {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_optionen, paket) {
      const dateien = Object.keys(paket).filter((d) => d !== 'index.html' && !UNNOETIG.test(d))
      for (const { ordner, name } of pdfDateien()) {
        const fileName = `pdfjs/${ordner}/${name}`
        this.emitFile({ type: 'asset', fileName, source: readFileSync(join(PDFJS, ordner, name)) })
        if (!name.startsWith('LICENSE')) dateien.push(fileName)
      }
      dateien.push('manifest.webmanifest', 'favicon.png', 'icons/icon-192.png')
      dateien.sort()
      const haupt = Object.values(paket).find((d) => d.type === 'chunk' && d.isEntry)?.fileName
      if (!haupt) throw new Error('Hauptdatei nicht gefunden')
      const vorlage = readFileSync(join(import.meta.dirname, 'sw.js'), 'utf8')
      const fassung = createHash('sha256').update(vorlage).update(dateien.join('\n')).digest('hex').slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: vorlage.replace('__FASSUNG__', fassung).replace('__HAUPT__', haupt).replace('__DATEIEN__', JSON.stringify(dateien, null, 1)),
      })
    },
  }
}
