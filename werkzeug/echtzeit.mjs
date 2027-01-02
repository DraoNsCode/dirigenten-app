// Echtzeit-Verbindung des Demo-Backends: gerade so viel von Supabase Realtime, dass mehrere Geräte einander über Kanäle
// Nachrichten schicken können (Broadcast). Ohne Zusatzpaket: WebSocket nach RFC 6455, Nachrichten nach Phoenix (vsn 2.0.0).

import { createHash } from 'node:crypto'
import { Buffer } from 'node:buffer'

const PFAD = '/demo/realtime/v1/websocket'
const TEXT = 1, BINAER = 2, ENDE = 8, PING = 9, PONG = 10

function rahmen(art, inhalt) {
  const n = inhalt.length
  const kopf = n < 126 ? Buffer.from([0x80 | art, n]) : n < 65536 ? Buffer.from([0x80 | art, 126, n >> 8, n & 255]) : Buffer.alloc(10)
  if (n >= 65536) {
    kopf[0] = 0x80 | art
    kopf[1] = 127
    kopf.writeBigUInt64BE(BigInt(n), 2)
  }
  return Buffer.concat([kopf, inhalt])
}

/** Hängt die Verbindung an den Server; zurück kommt eine Funktion, die alle Verbindungen kappt (Netzausfall) */
export function echtzeit(server, gesperrt) {
  /** Verbindung → Kanäle, in denen sie ist (Kanal → join_ref) */
  const offen = new Map()
  /** Wie der echte Server nach einer Pause von ein paar Tagen: Der allererste Beitritt scheitert, der nächste Versuch gelingt */
  let geweckt = false
  const senden = (s, nachricht) => s.writable && s.write(rahmen(TEXT, Buffer.from(JSON.stringify(nachricht))))

  function verteilen(von, topic, event, payload) {
    for (const [s, kanaele] of offen) if (s !== von && kanaele.has(topic)) senden(s, [null, null, topic, 'broadcast', { type: 'broadcast', event, payload }])
  }

  function verarbeiten(s, art, daten) {
    if (art === BINAER) {
      // [Art 3, Längen von join_ref, ref, Kanal, Ereignis, Zusatz, Kodierung], dann die Teile, dann der Inhalt als JSON
      if (daten[0] !== 3) return
      let ort = 7
      const [, , topic, event] = [1, 2, 3, 4, 5].map((i) => daten.subarray(ort, (ort += daten[i])).toString())
      return verteilen(s, topic, event, JSON.parse(daten.subarray(ort).toString()))
    }
    const [joinRef, ref, topic, event, payload] = JSON.parse(daten.toString())
    const gut = (response = {}) => senden(s, [joinRef, ref, topic, 'phx_reply', { status: 'ok', response }])
    if (event === 'phx_join') {
      if (!geweckt) {
        geweckt = true
        const reason = 'MissingPartition: Realtime was unable to find the expected messages partition'
        return senden(s, [joinRef, ref, topic, 'phx_reply', { status: 'error', response: { reason } }])
      }
      offen.get(s)?.set(topic, joinRef)
      return gut({ postgres_changes: [] })
    }
    if (event === 'phx_leave') offen.get(s)?.delete(topic)
    if (event === 'broadcast') verteilen(s, topic, payload.event, payload.payload)
    if (event === 'phx_leave' || event === 'heartbeat' || event === 'broadcast') gut()
  }

  server?.on('upgrade', (req, s) => {
    if (!req.url?.startsWith(PFAD)) return
    if (gesperrt()) return s.destroy()
    const schluessel = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${schluessel}\r\n\r\n`)
    offen.set(s, new Map())
    let rest = Buffer.alloc(0)
    s.on('data', (stueck) => {
      rest = Buffer.concat([rest, stueck])
      for (;;) {
        if (rest.length < 2) return
        let n = rest[1] & 127
        let ort = 2
        if (n === 126) {
          if (rest.length < 4) return
          n = rest.readUInt16BE(2)
          ort = 4
        } else if (n === 127) {
          if (rest.length < 10) return
          n = Number(rest.readBigUInt64BE(2))
          ort = 10
        }
        if (rest.length < ort + 4 + n) return
        const maske = rest.subarray(ort, ort + 4)
        const daten = Buffer.from(rest.subarray(ort + 4, ort + 4 + n).map((b, i) => b ^ maske[i % 4]))
        const art = rest[0] & 15
        rest = rest.subarray(ort + 4 + n)
        if (art === ENDE) return s.end(rahmen(ENDE, daten))
        if (art === PING) s.write(rahmen(PONG, daten))
        else if (art === TEXT || art === BINAER) verarbeiten(s, art, daten)
      }
    })
    const weg = () => offen.delete(s)
    s.on('close', weg)
    s.on('error', weg)
  })

  return () => {
    for (const s of offen.keys()) s.destroy()
  }
}
