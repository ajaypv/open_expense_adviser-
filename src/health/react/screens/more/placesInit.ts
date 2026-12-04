import { useEffect, useState } from 'react'
import { requestRefresh } from '../../../core/events'
import { toast } from '../../../core/notify'
import { initPlaces } from '../../../data/places'

/** Loads the saved places (and resumes tracking if it was on) the first time anything that shows them is opened. Does nothing after that. */
export const ensurePlaces = () => initPlaces(requestRefresh, (m) => toast(m))

/** The time now, read again every minute, for "since 9:40 · 2h 5m". */
export function useMinute(): number {
  const [now, setNow] = useState(() => new Date().getTime())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date().getTime()), 60_000)
    return () => window.clearInterval(t)
  }, [])
  return now
}
