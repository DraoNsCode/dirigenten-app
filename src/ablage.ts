import { lies, schreib } from './geraet'
import { supabase } from './supabase'

// Dateien aus dem Speicher „uebungen“ (Themen, Sammlung, Logo). Jede geladene Datei bleibt auf dem Gerät,
// damit Übungen und Folien auch ohne Verbindung gehen.

const SPEICHER = 'uebungen'
const schluessel = (pfad: string) => `datei:${pfad}`

/** Zuletzt geladene Fassung vom Gerät */
export const ausGeraet = (pfad: string) => lies<ArrayBuffer>('daten', schluessel(pfad))

export async function ausNetz(pfad: string): Promise<ArrayBuffer> {
  const { data, error } = await supabase.storage.from(SPEICHER).download(pfad)
  if (error) throw error
  const bytes = await data.arrayBuffer()
  await schreib('daten', schluessel(pfad), bytes)
  return bytes
}

export const alsJson = <T>(bytes: ArrayBuffer) => JSON.parse(new TextDecoder().decode(bytes)) as T
