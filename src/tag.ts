import { useEffect, useState } from 'react'
import { heute, iso, istNachmittag } from './kalender'

/** Der heutige Tag (JJJJ-MM-TT). Wechselt mit, wenn die App über Mitternacht offen bleibt oder nach Tagen wieder nach vorn kommt.
 *  Auch zum Nachmittag wird neu gezeichnet: Dann ist im Wochenplan der nächste Gottesdienst dran. */
export function useTag(): string {
  const [tag, setTag] = useState(() => iso(heute()))
  const [, setNachmittag] = useState(() => istNachmittag(new Date()))
  useEffect(() => {
    const pruefen = () => {
      setTag(iso(heute()))
      setNachmittag(istNachmittag(new Date()))
    }
    const uhr = window.setInterval(pruefen, 30_000)
    document.addEventListener('visibilitychange', pruefen)
    return () => {
      window.clearInterval(uhr)
      document.removeEventListener('visibilitychange', pruefen)
    }
  }, [])
  return tag
}
