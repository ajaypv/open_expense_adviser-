/**
 * The health side's controller, as a React provider. It is the old `main.ts` of the Health to AI app (check Health Connect, ask for
 * access, read the data, read it again on coming back to the app) without the DOM: the screens read what it holds through `useHealth()`.
 * The shared `app` store is still kept up to date, because the health logic in `../data` and `../core` reads it.
 */
import { App as CapApp } from '@capacitor/app'
import type { HealthDataType } from '@capgo/capacitor-health'
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { useToast } from '../../ui/toast'
import { ACCESS_EVENT, REFRESH_EVENT, requestRefresh } from '../core/events'
import { haptics } from '../core/haptics'
import { setNotifier, toast } from '../core/notify'
import { initReminders, syncReminders } from '../core/reminders'
import { app } from '../core/store'
import { DEMO, errText } from '../core/util'
import { Health, READ_TYPES, fetchAll, type AppData } from '../data/health'
import { syncVoiceReminders } from '../data/voiceReminders'
import { syncOvernight } from '../data/overnight'
import { startHeartWatch } from '../data/heartAlert'
import { applyTodayWalking, loadWalking } from '../data/walking'
import { loadWeek } from '../data/week'
import { makeExport } from '../data/makeExport'
import { initPlaces } from '../data/places'

export type HealthStatus =
  /** Asking Health Connect what it can do. */
  | 'starting'
  /** This phone has no Health Connect (or it is a browser). */
  | 'unavailable'
  /** Health Connect is there, but nothing is allowed yet. */
  | 'needs-access'
  /** Reading the data. */
  | 'syncing'
  | 'ready'
  | 'error'

export interface HealthApi {
  status: HealthStatus
  /** A sentence about the status, for the person: why it is unavailable, what went wrong, or when it was last read. */
  message: string
  data: AppData | null
  /** How many days the screens cover. */
  days: number
  setDays: (days: number) => void
  /** Asks Health Connect for the data the app reads. */
  connect: () => Promise<void>
  /** Reads everything again. */
  refresh: () => Promise<void>
  /** Looks again at whether Health Connect is installed and allowed (after the person installed it or switched access on). */
  recheck: () => Promise<void>
  /** Counts up when what is shown by the health screens should be drawn again (a meal was added, a place was named). */
  version: number
  demo: boolean
}

const HealthContext = createContext<HealthApi | null>(null)

export function useHealth(): HealthApi {
  const ctx = useContext(HealthContext)
  if (!ctx) throw new Error('useHealth is used outside HealthProvider')
  return ctx
}

/** Back in front after this long, the data is read again (it was 5 minutes, which left steps and distance looking stuck). */
const RECHECK_AFTER_MS = 60_000
/** While the app is open and in front, the data is read again this often, without the "Syncing…" notice, so steps and distance keep moving. */
const LIVE_REFRESH_MS = 180_000

export function HealthProvider({ children }: { children: ReactNode }) {
  const notify = useToast()
  const [status, setStatus] = useState<HealthStatus>('starting')
  const [message, setMessage] = useState('')
  const [data, setData] = useState<AppData | null>(null)
  const [days, setDaysState] = useState(app.days)
  const [version, bump] = useReducer((n: number) => n + 1, 0)
  const loading = useRef(false)
  const lastLoadedAt = useRef(0)

  // The health logic shows its messages through the app's own pop-up.
  useEffect(() => {
    setNotifier(notify)
    return () => setNotifier(() => {})
  }, [notify])

  const loadAll = useCallback(async (quiet = false) => {
    if (loading.current) return
    loading.current = true
    if (!quiet) {
      setStatus('syncing')
      setMessage('Syncing…')
    }
    try {
      const [d] = await Promise.all([fetchAll(app.allowed, app.days), loadWeek(app.allowed), loadWalking(app.allowed)])
      // Today's steps and distance as the walking page settled them, so the rings, score and plan show the same number.
      applyTodayWalking(d)
      app.data = d
      app.exportData = makeExport(d)
      setData(d)
      // The timed nudges are set from what was just read (the usual day, what is done today).
      void syncReminders(d)
      // The voice reminders: the next day is planned again from this read (does nothing when they are off or there are enough still set).
      void syncVoiceReminders(d)
      // The overnight beta: hands Android the newest question for tonight's run (does nothing unless the person turned it on).
      void syncOvernight(d)
      lastLoadedAt.current = Date.now()
      setStatus('ready')
      setMessage(`Updated ${d.now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${DEMO ? ' · demo data' : ''}`)
    } catch (e) {
      // A quiet look that fails leaves what is on screen alone.
      if (!quiet) {
        setStatus('error')
        setMessage(errText(e))
      }
    } finally {
      loading.current = false
    }
  }, [])

  /** What Health Connect says is allowed has changed: remember it, and read the data if there is anything to read. */
  const afterAuth = useCallback(async (readAuthorized: HealthDataType[]) => {
    app.allowed = new Set(readAuthorized)
    if (app.allowed.size === 0) {
      setStatus('needs-access')
      setMessage('Not connected yet')
      return false
    }
    await loadAll()
    return true
  }, [loadAll])

  const connect = useCallback(async () => {
    try {
      const result = await Health.requestAuthorization({ read: READ_TYPES, write: [] })
      if (!(await afterAuth(result.readAuthorized))) toast('Nothing was allowed. Tap Connect and allow the data you want.')
      else if (result.readAuthorized.length < READ_TYPES.length) toast('Some data is still off. Tap Open Health Connect to switch it on.')
    } catch (e) {
      setStatus('error')
      setMessage(errText(e))
    }
  }, [afterAuth])

  const refresh = useCallback(async () => {
    haptics.tap()
    await loadAll()
  }, [loadAll])

  const setDays = useCallback((n: number) => {
    if (n === app.days) return
    haptics.select()
    app.days = n
    setDaysState(n)
    void loadAll()
  }, [loadAll])

  const statusRef = useRef(status)
  statusRef.current = status
  const recheck = useCallback(async () => {
    try {
      const availability = await Health.isAvailable()
      if (!availability.available) {
        setStatus('unavailable')
        setMessage(availability.reason ?? 'Health Connect is not available on this device.')
        return
      }
      const result = await Health.checkAuthorization({ read: READ_TYPES, write: [] })
      await afterAuth(result.readAuthorized)
    } catch (e) {
      setStatus('error')
      setMessage(errText(e))
    }
  }, [afterAuth])

  // Start: is Health Connect there, and was access already given on an earlier run?
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        void initReminders()
        startHeartWatch()
        // Place tracking resumes from the start if it was on, and the screens redraw as places are named.
        initPlaces(requestRefresh, toast)
        const availability = await Health.isAvailable()
        if (cancelled) return
        if (!availability.available) {
          setStatus('unavailable')
          setMessage(availability.reason ?? 'Health Connect is not available on this device.')
          return
        }
        const result = await Health.checkAuthorization({ read: READ_TYPES, write: [] })
        if (!cancelled) await afterAuth(result.readAuthorized)
      } catch (e) {
        if (!cancelled) {
          setStatus('error')
          setMessage(errText(e))
        }
      }
    })()
    return () => { cancelled = true }
  }, [afterAuth])

  // Other parts of the health logic ask for a redraw (a meal added, a place named) or for access (a card that needs more data).
  useEffect(() => {
    let queued = false
    const onRefresh = () => {
      if (queued) return
      queued = true
      // Location fixes can arrive often, so redraws are coalesced to one a frame.
      requestAnimationFrame(() => { queued = false; bump() })
    }
    const onAccess = () => { void connect() }
    document.addEventListener(REFRESH_EVENT, onRefresh)
    document.addEventListener(ACCESS_EVENT, onAccess)
    return () => {
      document.removeEventListener(REFRESH_EVENT, onRefresh)
      document.removeEventListener(ACCESS_EVENT, onAccess)
    }
  }, [connect])

  // Back from Health Connect's settings (or after a while away): pick up any permission just switched on, or read again.
  useEffect(() => {
    let handle: { remove: () => Promise<void> } | undefined
    let gone = false
    CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) return
      // Back from the Play Store or from Health Connect's settings with nothing read yet: look again.
      if (!app.data) {
        if (statusRef.current === 'unavailable' || statusRef.current === 'needs-access') void recheck()
        return
      }
      void (async () => {
        try {
          const result = await Health.checkAuthorization({ read: READ_TYPES, write: [] })
          if (result.readAuthorized.length !== app.allowed.size) await afterAuth(result.readAuthorized)
          else if (Date.now() - lastLoadedAt.current > RECHECK_AFTER_MS) await loadAll()
        } catch (e) {
          setMessage(errText(e))
        }
      })()
    }).then((h) => { if (gone) void h.remove(); else handle = h }).catch(() => { /* not available in a browser */ })
    return () => { gone = true; void handle?.remove() }
  }, [afterAuth, loadAll, recheck])

  // While the app is open and in front, read again now and then so the steps, distance and rings follow the watch.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden || !app.data || app.allowed.size === 0) return
      if (Date.now() - lastLoadedAt.current < LIVE_REFRESH_MS - 1000) return
      void loadAll(true)
    }, LIVE_REFRESH_MS)
    return () => window.clearInterval(id)
  }, [loadAll])

  // A meal or place changed: the text the AI summary and "Copy for AI" are built from is made again (once the data has been read).
  useEffect(() => {
    if (app.data && app.exportData) app.exportData = makeExport(app.data)
  }, [version])

  const api = useMemo<HealthApi>(
    () => ({ status, message, data, days, setDays, connect, refresh, recheck, version, demo: DEMO }),
    [status, message, data, days, setDays, connect, refresh, recheck, version],
  )
  return <HealthContext.Provider value={api}>{children}</HealthContext.Provider>
}
