import { useEffect, useState } from 'react'
import { heute, iso } from './kalender'

/** Der heutige Tag (JJJJ-MM-TT). Wechselt mit, wenn die App über Mitternacht offen bleibt oder nach Tagen wieder nach vorn kommt. */
export function useTag(): string {
  const [tag, setTag] = useState(() => iso(heute()))
  useEffect(() => {
    const pruefen = () => setTag(iso(heute()))
    const uhr = window.setInterval(pruefen, 30_000)
    document.addEventListener('visibilitychange', pruefen)
    return () => {
      window.clearInterval(uhr)
      document.removeEventListener('visibilitychange', pruefen)
    }
  }, [])
  return tag
}
