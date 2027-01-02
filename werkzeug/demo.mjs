// Demo-Backend: ersetzt Supabase beim Entwickeln durch erfundene Daten im Arbeitsspeicher.
//
//   npm run demo           App mit Demo-Daten starten (Anmeldung: demo@example.org / demo)
//   npm run demo:fertig    dasselbe mit der gebauten App, samt Service Worker (Offline-Betrieb)
//   npm run demo -- --host auch für andere Geräte im selben WLAN, etwa um Handy und Laptop beim Vorführen zu verbinden
//
// Die Übungen sind eine sehr kleine erfundene Auswahl. Liegen dirigenten-inhalt.json und logo-gemeinde.png im Ordner
// „uebungen.local“ (nicht im Repository, siehe .gitignore), nimmt das Backend diese.
//
// Nichts davon gelangt in die veröffentlichte App. Alle Änderungen sind nach dem Beenden weg.
// Ein Netzausfall lässt sich nachstellen: POST /demo/netz?aus=1 (und wieder an: ?aus=0).

import { Buffer } from 'node:buffer'
import { existsSync, readFileSync } from 'node:fs'
import { echtzeit } from './echtzeit.mjs'

const PFAD = '/demo'
const KONTO = { email: 'demo@example.org', passwort: 'demo' }

const pad = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

// ---------- Erfundene Daten ----------

const THEMEN = ['Gebet', 'Beginn des Gottesdienstes', 'Abschluss des Gottesdienstes', 'Abendmahl', 'Lob', 'Trost', 'Weihnachten', 'Ostern', 'Erntedank', 'Sonstiges']
const D_TITEL = [
  'Morgenlicht über den Hügeln', 'Ein Lied am Anfang', 'Stille vor dem Tag', 'Wer singt, der hofft', 'Danket mit Freuden',
  'Unter weitem Himmel', 'Komm in unsre Mitte', 'Abend senkt sich leise', 'Fröhlich soll es klingen', 'Du trägst uns alle',
  'Licht in dunkler Nacht', 'Brich mit uns das Brot', 'Aus der Tiefe rufen wir', 'Gib uns deinen Frieden', 'Singt ein neues Lied zusammen',
  'Bäume tragen reiche Frucht', 'Große Güte, stiller Grund', 'Hirten auf dem Felde', 'Der Stein ist weggerollt', 'Wie ein Strom so tief',
  'Segne unsern Weg nach Haus', 'Füße auf festem Boden', 'Wenn die Glocken läuten', 'Hoffnung geht voran', 'Mit offenen Händen',
  'Im Garten früh am Morgen', 'Bleib bei uns', 'Ein Funke genügt', 'Heute und morgen', 'Weit ist das Land',
]
const R_TITEL = [
  'Утренняя песня', 'Тихий вечер', 'Свет в окне', 'Песня надежды', 'Далёкий берег', 'Радость приходит утром', 'Зимняя ночь',
  'Благодарим сегодня', 'Дорога домой', 'Под широким небом', 'Весенний сад', 'Хлеб и вино', 'Слушай тишину', 'Новая песня', 'Река течёт',
]

function datenAnlegen() {
  const heute = new Date()
  const montag = plus(heute, -((heute.getDay() + 6) % 7))
  let id = 0
  const lied = (sprache, nummer, titel, i, imBuch = true) => ({
    id: ++id,
    sprache,
    kuerzel: imBuch ? sprache : `Z${sprache}`,
    nummer,
    titel,
    schwierigkeit: (i % 5) + 1,
    status: i % 9 === 4 ? 'in_arbeit' : i % 3 === 2 ? 'unbekannt' : 'erlernt',
    kategorie_id: (i % THEMEN.length) + 1,
    im_buch: imBuch,
    buchseite_von: imBuch ? i * 3 + 1 : null,
    buchseite_bis: imBuch ? i * 3 + 1 + (i % 3) : null,
    noten_pfad: imBuch ? `${sprache}/${sprache}${String(nummer).padStart(3, '0')}.pdf` : i % 2 ? null : `zettel/Z${sprache}${String(nummer).padStart(3, '0')}-1.pdf`,
    dirigent_id: i % 3 === 2 ? null : (i % 3) + 1,
    klavierspieler_id: i % 3 === 2 ? null : (i % 2) + 1,
    erstellt_am: heute.toISOString(),
    geaendert_am: heute.toISOString(),
  })
  const lieder = [
    ...D_TITEL.map((t, i) => lied('D', i * 3 + 2, t, i)),
    ...R_TITEL.map((t, i) => lied('R', i * 2 + 1, t, i)),
    lied('D', 1, 'Zum Jubiläum', 0, false),
    lied('D', 2, 'Kanon für den Ausflug', 1, false),
  ]
  const erlernt = lieder.filter((l) => l.status === 'erlernt')
  const uebrige = lieder.filter((l) => l.status !== 'erlernt')

  let eid = 0
  const eintraege = []
  const eintragen = (datum, termin, lied_id, reihenfolge) =>
    eintraege.push({ id: ++eid, datum: iso(datum), termin, lied_id, reihenfolge, erstellt_am: plus(datum, -2).toISOString() })
  // 60 Wochen zurück bis nächste Woche; über den Jahreswechsel hinweg
  for (let w = -60; w <= 1; w++) {
    const mo = plus(montag, w * 7)
    const nimm = (n, versatz) => Array.from({ length: n }, (_, k) => erlernt[(((w + 60) * 5 + k * 7 + versatz) * 3) % erlernt.length])
    const einmalig = (liste) => [...new Set(liste)]
    if (w <= 0) einmalig([...nimm(3, 0), uebrige[(w + 60) % uebrige.length]]).forEach((l, i) => eintragen(plus(mo, 3), 'pr', l.id, i))
    const vormittags = einmalig(nimm(3, 0))
    vormittags.forEach((l, i) => eintragen(plus(mo, 6), 'vm', l.id, i))
    if (w % 2 === 0) einmalig(nimm(2, 11)).filter((l) => !vormittags.includes(l)).forEach((l, i) => eintragen(plus(mo, 6), 'nm', l.id, i))
  }
  // Einsingen der letzten zehn Proben, wechselnd durch alle Familien; für die nächste Probe ist noch nichts geplant
  const einsingen = []
  const ohneProbe = ['12-24', '12-25', '12-26', '12-31', '01-01']
  for (let w = -12; w <= 0; w++) {
    const tag = plus(montag, w * 7 + 3)
    if (tag >= plus(heute, 0) || ohneProbe.includes(iso(tag).slice(5))) continue
    const familien = INHALT.familien.filter((_, i) => INHALT.familien.length < 8 || (i + w + 12) % 3 === 0)
    einsingen.push({ datum: iso(tag), einheiten: familien.flatMap((f, i) => (i % 3 === 1 && f.stufen.length ? [`${f.id}/grund`, `${f.id}/${f.stufen[0].id}`] : [`${f.id}/grund`])) })
  }

  let hid = 0
  const hinweis = (lied_id, art, text, tage, geschlossen = false) => ({
    id: ++hid, lied_id, art, text, datum: iso(plus(heute, -tage)), geschlossen,
    erstellt_am: plus(heute, -tage).toISOString(), geaendert_am: plus(heute, -tage).toISOString(),
  })
  const dieseWoche = eintraege.filter((e) => e.datum >= iso(montag) && e.datum <= iso(plus(montag, 6)))
  const h1 = dieseWoche[0]?.lied_id ?? 1
  const h2 = dieseWoche[1]?.lied_id ?? 2
  return {
    lieder,
    eintraege,
    einsingen,
    kategorien: THEMEN.map((name, i) => ({ id: i + 1, name, ist_fest: i >= 6 && i <= 8, reihenfolge: i })),
    dirigenten: ['Anna', 'Bernd', 'Clara'].map((name, i) => ({ id: i + 1, name, reihenfolge: i })),
    klavierspieler: ['Emil', 'Frieda'].map((name, i) => ({ id: i + 1, name, reihenfolge: i })),
    hinweise: [
      hinweis(h1, 'problem', 'Tenor setzt in Takt 12 zu früh ein – Einsatz deutlich geben.', 9),
      hinweis(h1, 'notiz', 'Zweite Strophe leiser beginnen.', 3),
      hinweis(h2, 'uebeansatz', 'Alt und Bass zuerst allein, dann zusammen.', 16),
      hinweis(h2, 'notiz', 'Tempo war zu langsam.', 40, true),
    ],
  }
}

// ---------- Übungen (sehr kleine Auswahl, nur damit alle Ansichten etwas zeigen) ----------

const noten = (k, m, melodie, worte) => `X:1\nM:${m}\nL:1/4\nQ:1/4=84\nK:${k}\n${melodie}\nw:${worte}`
const familie = (id, name, phase, thema, abc, stufen = []) => ({
  id, name, phase, thema,
  grund: {
    id: 'grund', name, ziel: `${name}: ruhig beginnen und auf einen gemeinsamen Klang achten.`,
    ansage: 'Wir atmen gemeinsam ein und singen auf „no“.', gelingt: ['Alle setzen zusammen ein.', 'Der Ton bleibt bis zum Ende ruhig.'],
    fehler: 'Der Einsatz kommt verstreut.', korrektur: 'Gemeinsam einatmen, dann erst einsetzen.', folie: { titel: name }, noten: abc,
  },
  stufen,
})
const EIGENE = (name) => new URL(`../uebungen.local/${name}`, import.meta.url)
const MINI = {
  format: 1,
  phasen: ['Atem', 'Stimme', 'Rhythmus'],
  themen: [
    { id: 'atem', name: 'Atem', kern: 'Ein ruhiger Atem trägt die ganze Phrase.', familien: ['langer-atem'], erkennen: [{ zeichen: 'Phrasen brechen am Ende ab.', familie: 'langer-atem' }], abschnitte: [{ titel: 'Warum', text: 'Demo-Text.\n\nZweiter Absatz.' }] },
    { id: 'stimme', name: 'Stimme', kern: 'Leicht beginnen, dann erst lauter werden.', familien: ['fuenf-toene', 'dreiklang'] },
    { id: 'rhythmus', name: 'Rhythmus', kern: 'Genaue Längen, gemeinsam.', familien: ['viertel-achtel'] },
    { id: 'probe', name: 'Aufbau einer Probe', kern: 'Hintergrund zum Lesen.', familien: [], abschnitte: [{ titel: 'Beginn', text: 'Demo-Text zum Lesen.' }] },
  ],
  familien: [
    familie('langer-atem', 'Langer Atem', 'Atem', 'atem', undefined, [{ id: 'zwoelf', name: 'Zwölf Schläge', aenderung: 'Zwölf statt acht Schläge halten.', folie: { titel: 'Langer Atem', text: ['einatmen', 'zwölf Schläge halten', 'lösen'] } }]),
    familie('fuenf-toene', 'Fünf Töne', 'Stimme', 'stimme', noten('C', '4/4', 'C D E F | G F E D | C4 |]', 'no no no no no no no no no'), [{ id: 'legato', name: 'Gebunden', aenderung: 'Alles auf einem Atem.' }]),
    familie('dreiklang', 'Dreiklang', 'Stimme', 'stimme', noten('G', '3/4', 'G B d | B G2 |]', 'ma me mi me ma')),
    familie('viertel-achtel', 'Viertel und Achtel', 'Rhythmus', 'rhythmus', 'X:1\nM:4/4\nL:1/4\nQ:1/4=80\nK:C clef=perc\nB B/B/ B B | B/B/ B B2 |]'),
  ],
}
for (const f of MINI.familien) if (!f.grund.noten) { delete f.grund.noten; f.grund.folie.text = 'Acht Schläge halten' }
const INHALT = existsSync(EIGENE('dirigenten-inhalt.json')) ? JSON.parse(readFileSync(EIGENE('dirigenten-inhalt.json'), 'utf8')) : MINI

const SAMMLUNG = {
  format: 'muster-1',
  erzeugt: '2026-01-01',
  gruppen: [{ id: 'A', name: 'Stimme', bereiche: [{ id: 'klang', nr: 1, name: 'Klang' }] }],
  uebungen: [{ id: 'demo-1', titel: 'Summen', stand: 'entwurf', bereiche: ['klang'], fassung: 'demo', ziel: 'Gemeinsamer Klang.', ablauf: ['Summen', 'Öffnen'], schwierigkeit: 1, noten: [{ abc: noten('F', '4/4', 'F G A G | F4 |]', 'm m m m m'), tempo: 72 }] }],
  erklaerungen: [{ id: 'demo-e', titel: 'Resonanz', stand: 'entwurf', bereiche: ['klang'], fassung: 'demo', kern: 'Klang entsteht im Raum.', text: 'Demo-Text.' }],
  familien: {},
}

// ---------- Noten-PDF: ein paar leere Notensysteme mit Titel ----------

const pdfs = new Map()
async function notenPdf(pfad, daten) {
  if (pdfs.has(pfad)) return pdfs.get(pfad)
  const { jsPDF } = await import('jspdf')
  const l = daten.lieder.find((x) => x.noten_pfad === pfad)
  const seiten = l ? (l.id % 3) + 1 : 1
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  for (let s = 0; s < seiten; s++) {
    if (s) doc.addPage()
    doc.setFontSize(18)
    // Die eingebauten PDF-Schriften kennen kein Kyrillisch: dort nur die Kennung
    if (!s) doc.text(l ? `${l.kuerzel} ${l.nummer}${l.sprache === 'D' ? '  ' + l.titel : ''}` : pfad, 105, 32, { align: 'center' })
    doc.setFontSize(9)
    doc.text(`${s + 1}`, 105, 278, { align: 'center' })
    doc.setLineWidth(0.2)
    for (let y = s ? 32 : 46; y < 255; y += 34) {
      for (const versatz of [0, 14]) for (let i = 0; i < 5; i++) doc.line(25, y + versatz + i * 1.8, 185, y + versatz + i * 1.8)
      for (const x of [25, 65, 105, 145, 185]) doc.line(x, y, x, y + 21.2)
      for (let n = 0; n < 16; n++) {
        const nx = 31 + n * 9.8
        const ny = y + ((n * 7 + s * 3 + (l?.id ?? 0)) % 5) * 1.8
        doc.ellipse(nx, ny, 1.2, 0.9, 'F')
        doc.line(nx + 1.1, ny, nx + 1.1, ny - 6)
        doc.ellipse(nx, ny + 14, 1.2, 0.9, 'F')
        doc.line(nx - 1.1, ny + 14, nx - 1.1, ny + 20)
      }
    }
  }
  const bytes = Buffer.from(doc.output('arraybuffer'))
  pdfs.set(pfad, bytes)
  return bytes
}

// ---------- Server ----------

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const nutzer = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: KONTO.email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
function sitzung(sekunden) {
  const ablauf = Math.floor(Date.now() / 1000) + sekunden
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: nutzer.id, role: 'authenticated', exp: ablauf })}.demo`,
    token_type: 'bearer', expires_in: sekunden, expires_at: ablauf, refresh_token: `demo-${Date.now()}`, user: nutzer,
  }
}

const lesen = (req) =>
  new Promise((fertig) => {
    const teile = []
    req.on('data', (t) => teile.push(t))
    req.on('end', () => fertig(Buffer.concat(teile)))
  })

export function demoBackend() {
  const daten = datenAnlegen()
  let trennen = () => {}
  const dateien = new Map() // hochgeladene Noten
  let netzAus = false
  let sitzungsdauer = 3600

  const antworten = (res, status, inhalt, kopf = {}) => {
    res.statusCode = status
    for (const [k, v] of Object.entries(kopf)) res.setHeader(k, v)
    if (Buffer.isBuffer(inhalt)) return res.end(inhalt)
    res.setHeader('content-type', 'application/json')
    res.end(inhalt === undefined ? '' : JSON.stringify(inhalt))
  }

  function auswahl(tabelle, q) {
    let zeilen = daten[tabelle]
    for (const [k, v] of q) {
      const m = /^eq\.(.*)$/.exec(v)
      if (m) zeilen = zeilen.filter((z) => String(z[k]) === m[1])
    }
    const ordnung = (q.get('order') ?? '').split(',').filter(Boolean).map((t) => t.split('.'))
    if (ordnung.length)
      zeilen = [...zeilen].sort((a, b) => {
        for (const [spalte, richtung] of ordnung) {
          const c = a[spalte] < b[spalte] ? -1 : a[spalte] > b[spalte] ? 1 : 0
          if (c) return richtung === 'desc' ? -c : c
        }
        return 0
      })
    return zeilen
  }

  function einfuegen(tabelle, neu) {
    const jetzt = new Date().toISOString()
    const id = Math.max(0, ...daten[tabelle].map((z) => z.id)) + 1
    if (tabelle === 'eintraege') {
      const hier = daten.eintraege.filter((e) => e.datum === neu.datum && e.termin === neu.termin)
      if (hier.some((e) => e.lied_id === neu.lied_id)) return { fehler: { code: '23505', message: 'duplicate key value' } }
      neu = { reihenfolge: Math.max(-1, ...hier.map((e) => e.reihenfolge)) + 1, ...neu }
    }
    if (tabelle === 'lieder') {
      const kuerzel = `Z${neu.sprache}`
      neu = { ...neu, kuerzel, nummer: Math.max(0, ...daten.lieder.filter((l) => l.kuerzel === kuerzel).map((l) => l.nummer)) + 1, im_buch: false, buchseite_von: null, buchseite_bis: null, noten_pfad: null }
    }
    const zeile = { id, erstellt_am: jetzt, geaendert_am: jetzt, ...(tabelle === 'hinweise' ? { geschlossen: false } : {}), ...neu }
    daten[tabelle].push(zeile)
    return { zeile }
  }

  async function bearbeiten(req, res) {
    const url = new URL(req.url, 'http://demo')
    const pfad = url.pathname.slice(PFAD.length)
    const q = url.searchParams

    if (pfad === '/netz') {
      netzAus = q.get('aus') === '1'
      if (netzAus) trennen()
      if (q.has('sitzung')) sitzungsdauer = Number(q.get('sitzung'))
      return antworten(res, 200, { netzAus, sitzungsdauer })
    }
    // Netzausfall: Verbindung kappen, der Browser meldet „Failed to fetch“
    if (netzAus) return req.socket.destroy()

    const rumpf = await lesen(req)
    const json = () => (rumpf.length ? JSON.parse(rumpf.toString()) : {})

    if (pfad.startsWith('/auth/v1/token')) {
      const d = json()
      if (q.get('grant_type') === 'password' && (d.email !== KONTO.email || d.password !== KONTO.passwort))
        return antworten(res, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, { 'x-supabase-api-version': '2024-01-01' })
      return antworten(res, 200, sitzung(sitzungsdauer))
    }
    if (pfad.startsWith('/auth/v1/logout')) return antworten(res, 204)
    if (pfad.startsWith('/auth/v1/user')) return antworten(res, 200, nutzer)

    if (pfad.startsWith('/rest/v1/rpc/')) {
      const d = json()
      if (pfad.endsWith('/eintrag_ablegen')) {
        const e = daten.eintraege.find((x) => x.datum === d.von_datum && x.termin === d.von_termin && x.lied_id === d.lied)
        if (!e) return antworten(res, 400, { code: 'P0002', message: 'Eintrag nicht gefunden' })
        Object.assign(e, { datum: d.nach_datum, termin: d.nach_termin })
        for (const x of daten.eintraege.filter((y) => y.datum === d.nach_datum && y.termin === d.nach_termin)) {
          const i = d.lieder.indexOf(x.lied_id)
          x.reihenfolge = i >= 0 ? i : d.lieder.length + x.reihenfolge
        }
        return antworten(res, 204)
      }
      if (pfad.endsWith('/lied_loeschen')) {
        const l = daten.lieder.find((x) => x.id === d.lied && !x.im_buch)
        if (!l) return antworten(res, 400, { code: 'P0002', message: 'nicht gefunden' })
        for (const t of ['eintraege', 'hinweise']) daten[t] = daten[t].filter((x) => x.lied_id !== d.lied)
        daten.lieder = daten.lieder.filter((x) => x !== l)
        return antworten(res, 200, l.noten_pfad)
      }
    }

    const tabelle = /^\/rest\/v1\/(\w+)$/.exec(pfad)?.[1]
    if (tabelle && daten[tabelle]) {
      const zeilen = auswahl(tabelle, q)
      const einzeln = (req.headers.accept ?? '').includes('vnd.pgrst.object')
      if (req.method === 'GET' || req.method === 'HEAD') {
        const von = Number(q.get('offset') ?? 0)
        const teil = zeilen.slice(von, von + Math.min(1000, Number(q.get('limit') ?? 1000)))
        const kopf = { 'content-range': `${teil.length ? `${von}-${von + teil.length - 1}` : '*'}/${zeilen.length}` }
        return req.method === 'HEAD' ? antworten(res, 200, undefined, kopf) : antworten(res, 200, teil, kopf)
      }
      if (req.method === 'POST') {
        const neu = [json()].flat()
        const fertig = []
        for (const n of neu) {
          // Einfügen oder ersetzen (upsert)
          const nach = q.get('on_conflict')
          const da = nach && daten[tabelle].find((z) => z[nach] === n[nach])
          if (da) {
            fertig.push(Object.assign(da, n))
            continue
          }
          const r = einfuegen(tabelle, n)
          if (r.fehler) {
            daten[tabelle] = daten[tabelle].filter((z) => !fertig.includes(z))
            return antworten(res, 409, r.fehler)
          }
          fertig.push(r.zeile)
        }
        return antworten(res, 201, einzeln ? fertig[0] : fertig)
      }
      if (req.method === 'PATCH') {
        for (const z of zeilen) Object.assign(z, json())
        return antworten(res, 200, einzeln ? zeilen[0] : zeilen)
      }
      if (req.method === 'DELETE') {
        daten[tabelle] = daten[tabelle].filter((z) => !zeilen.includes(z))
        return antworten(res, 200, zeilen)
      }
    }

    const speicher = /^\/storage\/v1\/object\/(?:(sign|list|authenticated)\/)?(noten|uebungen)(?:\/(.*))?$/.exec(pfad)
    if (speicher) {
      const [, art, eimer, name = ''] = speicher
      const datei = decodeURIComponent(name)
      if (art === 'sign' && req.method === 'POST') return antworten(res, 200, { signedURL: `/object/sign/${eimer}/${name}?token=demo` })
      if (art === 'list') {
        const praefix = json().prefix ?? ''
        const liste = daten.lieder.filter((l) => l.noten_pfad?.startsWith(praefix + '/')).map((l) => ({
          id: l.noten_pfad, name: l.noten_pfad.slice(praefix.length + 1), updated_at: '2026-01-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z', metadata: { eTag: '"demo"', size: 6000 },
        }))
        return antworten(res, 200, liste)
      }
      if (req.method === 'GET') {
        if (eimer === 'noten') {
          const bytes = dateien.get(datei) ?? (await notenPdf(datei, daten))
          return antworten(res, 200, bytes, { 'content-type': 'application/pdf' })
        }
        if (datei === 'dirigenten-inhalt.json') return antworten(res, 200, INHALT)
        if (datei === 'logo-gemeinde.png' && existsSync(EIGENE(datei))) return antworten(res, 200, readFileSync(EIGENE(datei)), { 'content-type': 'image/png' })
        if (datei === 'uebungen.json') return antworten(res, 200, SAMMLUNG)
        if (datei === 'grafiken.json') return antworten(res, 200, {})
        return antworten(res, 404, { statusCode: '404', error: 'not_found', message: 'Object not found' })
      }
      if (req.method === 'POST') {
        // Mehrteiliges Formular: die PDF steht zwischen %PDF und %%EOF
        const a = rumpf.indexOf('%PDF')
        const e = rumpf.lastIndexOf('%%EOF')
        dateien.set(datei, a >= 0 ? rumpf.subarray(a, e + 5) : rumpf)
        return antworten(res, 200, { Id: datei, Key: `${eimer}/${datei}` })
      }
      if (req.method === 'DELETE') return antworten(res, 200, [])
    }
    antworten(res, 404, { message: `Demo kennt ${req.method} ${pfad} nicht` })
  }

  const einhaengen = (server) => {
    trennen = echtzeit(server.httpServer, () => netzAus)
    server.middlewares.use((req, res, weiter) => {
      if (!req.url?.startsWith(PFAD + '/')) return weiter()
      bearbeiten(req, res).catch((e) => antworten(res, 500, { message: String(e) }))
    })
  }
  return { name: 'demo-backend', configureServer: einhaengen, configurePreviewServer: einhaengen }
}
