import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { errText } from '../../core/util'
import { Journal, requestJournalPermissions } from './plugin'
import type { JournalEntry, JournalStatus, LiveWalk, WalkEvent } from './types'
import { newestFirst } from './types'

const PAGE_SIZE = 20

export function useJournal(beforeEntriesChange?: () => void) {
  const [entries, setEntries] = useState<JournalEntry[]>([])
  const [status, setStatus] = useState<JournalStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [paging, setPaging] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const [pageError, setPageError] = useState('')
  const [walk, setWalk] = useState<LiveWalk | null>(null)
  const [walkError, setWalkError] = useState('')
  const [walkNotice, setWalkNotice] = useState('')
  const [automaticDetection, setAutomaticDetection] = useState(false)
  const [automaticDetectionError, setAutomaticDetectionError] = useState('')
  const [automaticDetectionBusy, setAutomaticDetectionBusy] = useState(false)
  const [visible, setVisible] = useState(!document.hidden)
  const mounted = useRef(false)
  const busy = useRef(false)
  const pageBusy = useRef(false)
  const generation = useRef(0)
  const rows = useRef(entries)
  const firstIds = useRef(new Set<string>())
  const reread = useRef<Promise<void> | null>(null)
  const dirty = useRef(false)
  const beforeChange = useRef(beforeEntriesChange)
  useEffect(() => { beforeChange.current = beforeEntriesChange }, [beforeEntriesChange])

  const readFirst = useCallback(() => {
    if (reread.current) {
      dirty.current = true
      return reread.current
    }
    const task = (async () => {
      try {
        do {
          dirty.current = false
          const page = await Journal.getEntries({ offset: 0, limit: PAGE_SIZE })
          if (!mounted.current) return
          generation.current++
          const headIds = new Set(page.entries.map((entry) => entry.id))
          const tail = rows.current.filter((entry) => !firstIds.current.has(entry.id) && !headIds.has(entry.id))
          // Entries displaced off page one remain loaded rather than disappearing under the reader.
          const boundary = page.entries.at(-1)
          const displaced = rows.current.filter((entry) => firstIds.current.has(entry.id) && !headIds.has(entry.id) &&
            boundary && (entry.end < boundary.end || (entry.end === boundary.end && entry.id > boundary.id)))
          rows.current = [...page.entries, ...displaced, ...tail].sort(newestFirst)
          firstIds.current = headIds
          beforeChange.current?.()
          setEntries(rows.current)
          setHasMore(rows.current.length < page.total)
          setPageError('')
        } while (dirty.current && mounted.current)
      } catch (e) {
        if (mounted.current) setError(errText(e))
        throw e
      } finally {
        if (mounted.current) setLoading(false)
      }
    })()
    reread.current = task
    void task.finally(() => { reread.current = null }).catch(() => { /* Error is exposed above. */ })
    return task
  }, [])

  const readWalk = useCallback(async () => {
    if (!Capacitor.isNativePlatform()) return
    const current = await Journal.walkStatus()
    if (mounted.current) setWalk(current.active ? current : null)
  }, [])

  const readAutomaticDetection = useCallback(async () => {
    if (!Capacitor.isNativePlatform()) return
    const current = await Journal.automaticActivityStatus()
    if (mounted.current) setAutomaticDetection(current.enabled)
  }, [])

  const toggleAutomaticDetection = useCallback(async () => {
    if (automaticDetectionBusy) return
    setAutomaticDetectionBusy(true)
    setAutomaticDetectionError('')
    try {
      const current = await Journal.setAutomaticActivityDetection({ enabled: !automaticDetection })
      if (mounted.current) setAutomaticDetection(current.enabled)
    } catch (e) {
      if (mounted.current) setAutomaticDetectionError(errText(e))
    } finally {
      if (mounted.current) setAutomaticDetectionBusy(false)
    }
  }, [automaticDetection, automaticDetectionBusy])

  const refresh = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setRefreshing(true)
    try {
      const next = await Journal.status()
      if (!mounted.current) return
      setStatus(next)
      if (next.available && next.granted.length) await Journal.refresh({ scope: 'recent' })
      await readFirst()
      if (mounted.current) setError('')
    } catch (e) {
      if (mounted.current) setError(errText(e))
      throw e
    } finally {
      busy.current = false
      if (mounted.current) setRefreshing(false)
    }
  }, [readFirst])

  const startWalk = useCallback(async (activity: 'walking' | 'running' | 'biking') => {
    setWalkError('')
    let notice = ''
    try {
      const permissions = await Journal.requestHealthPermissions({ permissions: ['writeRoute'] })
      if (!permissions.canWriteExercise || !permissions.canWriteRoute) {
        notice = 'Health Connect write access was not granted; the route will only be saved on this device.'
      }
    } catch (e) {
      notice = `Health Connect could not be reached. The route will still be saved on this device. ${errText(e)}`
    }
    try {
      await Journal.startWalk({ activity })
      if (mounted.current) {
        setWalkNotice(notice || 'Your route stays on this device unless Health Connect route access is granted.')
        await readWalk()
      }
    } catch (e) {
      if (mounted.current) setWalkError(errText(e))
      throw e
    }
  }, [readWalk])

  const stopWalk = useCallback(async () => {
    setWalkError('')
    try {
      await Journal.stopWalk()
    } catch (e) {
      if (mounted.current) setWalkError(errText(e))
      throw e
    }
  }, [])

  const connect = useCallback(async () => {
    try {
      const next = await requestJournalPermissions()
      if (!mounted.current) return
      setStatus(next)
      await refresh()
    } catch (e) {
      if (mounted.current) setError(errText(e))
    }
  }, [refresh])

  const enableBackgroundRefresh = useCallback(async () => {
    try {
      await Journal.requestHealthPermissions({ permissions: ['background'] })
      const next = await Journal.status()
      if (mounted.current) {
        setStatus(next)
        if (!next.background) setError('Health Connect background-read permission was not granted; foreground refresh still works.')
      }
    } catch (e) {
      if (mounted.current) setError(errText(e))
    }
  }, [])

  const loadMore = useCallback(async () => {
    if (pageBusy.current || reread.current || !hasMore) return
    pageBusy.current = true
    setPaging(true)
    const version = generation.current
    try {
      const page = await Journal.getEntries({ offset: rows.current.length, limit: PAGE_SIZE, afterId: rows.current.at(-1)?.id })
      if (!mounted.current || version !== generation.current) return
      const ids = new Set(rows.current.map((entry) => entry.id))
      rows.current = [...rows.current, ...page.entries.filter((entry) => !ids.has(entry.id))]
      setEntries(rows.current)
      setHasMore(page.hasMore)
      setPageError('')
    } catch (e) {
      if (mounted.current) setPageError(errText(e))
    } finally {
      pageBusy.current = false
      if (mounted.current) setPaging(false)
    }
  }, [hasMore])

  useEffect(() => {
    mounted.current = true
    const report = (e: unknown) => { if (mounted.current) setError(errText(e)) }
    // Cache read and remote refresh are independent, so a slow source never gates the list.
    void readFirst().catch(report)
    if (!document.hidden) void refresh().catch(report)
    if (!document.hidden) void readWalk().catch(report)
    if (!document.hidden) void readAutomaticDetection().catch(report)
    const listener = Journal.addListener('journalChanged', ({ updated, removedIds }) => {
      if (!mounted.current) return
      const removed = new Set(removedIds)
      const changedIds = new Set(updated.map((entry) => entry.id))
      const oldest = rows.current.at(-1)
      const unchanged = rows.current.filter((entry) => !removed.has(entry.id) && !changedIds.has(entry.id))
      // Include newly imported rows inside the loaded time span, not just changes to known IDs.
      const inWindow = updated.filter((entry) => oldest && newestFirst(entry, oldest) <= 0)
      rows.current = [...unchanged, ...inWindow].sort(newestFirst)
      generation.current++
      beforeChange.current?.()
      setEntries(rows.current)
      void readFirst().catch(report)
    })
    void listener.catch(report)
    const walkListener = Journal.addListener('walkEvent', (event: WalkEvent) => {
      if (!mounted.current || document.hidden) return
      if (event.event === 'walkTick') {
        setWalk((current) => {
          const point = event.lat !== undefined && event.lng !== undefined && event.entryId
            ? { tMs: event.tMs ?? Date.now(), lat: event.lat, lng: event.lng }
            : null
          const sameWalk = current !== null && current.entryId === event.entryId
          const points = sameWalk ? [...(current?.points ?? []), ...(point ? [point] : [])] : point ? [point] : []
          return {
            active: true,
            entryId: event.entryId ?? current?.entryId,
            activity: event.activity ?? current?.activity,
            startedAt: event.startedAt ?? current?.startedAt,
            steps: event.steps ?? current?.steps,
            distanceM: event.distanceM ?? current?.distanceM,
            points,
          }
        })
      } else if (event.event === 'walkStopped') {
        setWalk(null)
        void refresh().catch(report)
        void readFirst().catch(report)
      } else if (event.event === 'walkError') {
        setWalkError(event.message || 'Walk recording stopped unexpectedly.')
      }
    })
    void walkListener.catch(report)
    let foreground = !document.hidden
    const visibility = () => {
      foreground = !document.hidden
      setVisible(foreground)
      if (foreground) {
        void refresh().catch(report)
        void readWalk().catch(report)
        void readAutomaticDetection().catch(report)
      }
    }
    document.addEventListener('visibilitychange', visibility)
    const appListener = Capacitor.isNativePlatform() ? App.addListener('appStateChange', ({ isActive }) => {
      foreground = isActive && !document.hidden
      setVisible(foreground)
      if (foreground) {
        void refresh().catch(report)
        void readWalk().catch(report)
      }
    }) : null
    if (appListener) void appListener.catch(report)
    const timer = window.setInterval(() => {
      if (foreground && !document.hidden) void refresh().catch(report)
    }, 15_000)
    return () => {
      mounted.current = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', visibility)
      void listener.then((handle) => handle.remove()).catch((e) => console.error('Journal listener cleanup failed', e))
      void walkListener.then((handle) => handle.remove()).catch((e) => console.error('Journal walk listener cleanup failed', e))
      if (appListener) void appListener.then((handle) => handle.remove()).catch((e) => console.error('Journal app listener cleanup failed', e))
    }
  }, [readAutomaticDetection, readFirst, readWalk, refresh])

  return {
    entries, status, loading, refreshing, paging, hasMore, error, pageError, visible,
    walk, walkError, walkNotice, automaticDetection, automaticDetectionError, automaticDetectionBusy,
    refresh, connect, loadMore, startWalk, stopWalk, toggleAutomaticDetection, enableBackgroundRefresh,
  }
}
