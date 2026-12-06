import { useEffect, useState } from 'react'
import { readLiveHeart, type LiveHeart } from '../../data/heartAlert'

/** How often the page looks again while it is open: the watch only writes to Health Connect when it syncs, so faster than this finds nothing new. */
const LOOK_MS = 30_000

/** How far back a reading still counts as "your heart rate now": after this the page says it has none and shows the resting rate. */
export const CURRENT_WINDOW_MS = 3 * 3_600_000

/**
 * The newest heart rate reading in Health Connect (from the last three hours), looked at again every 30 seconds while the page is open and the
 * app is in front, and at once when the app comes back in front. `heart` is null until there is one; `now` moves with each look, so "2 min ago"
 * stays true. The watch writes to Health Connect when it syncs, so this is as current as the watch's last sync, and the page says how old it is.
 */
export function useCurrentHeart(): { heart: LiveHeart | null; now: number; looked: boolean } {
  const [state, setState] = useState<{ heart: LiveHeart | null; now: number; looked: boolean }>({ heart: null, now: Date.now(), looked: false })
  useEffect(() => {
    let alive = true
    const look = async () => {
      if (typeof document !== 'undefined' && document.hidden) return
      const at = Date.now()
      const heart = await readLiveHeart(at, CURRENT_WINDOW_MS)
      if (alive) setState({ heart, now: at, looked: true })
    }
    void look()
    const id = window.setInterval(() => void look(), LOOK_MS)
    document.addEventListener('visibilitychange', look)
    return () => {
      alive = false
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  return state
}
