import { useSyncExternalStore } from 'react'
import { liveWalk } from '../data/liveWalk'
import type { LiveSnapshot } from '../data/liveWalk'

/** The live walk as it is right now; the screen redraws whenever a step arrives or the pace changes. */
export function useLiveWalk(): LiveSnapshot {
  return useSyncExternalStore(liveWalk.subscribe, liveWalk.getSnapshot)
}
