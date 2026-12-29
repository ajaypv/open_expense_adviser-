import { App } from '@capacitor/app'
import { RiArrowDownSLine, RiArrowUpSLine, RiSmartphoneLine } from '@remixicon/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { ScreenTime, formatScreenTime, screenTimeSupported, type BeforeSleepNight } from '@/native/screenTime'
import type { SleepSession } from '../../../data/types'
import { DEMO } from '../../../core/util'
import { readSleep } from '../../../data/health'
import { bedtimeScreenGoal } from '../../../data/bedtimeScreenGoal'

export function BedtimeScreenTime({ sleep }: { sleep: SleepSession[] }) {
  const [open, setOpen] = useState(false)
  const Chevron = open ? RiArrowUpSLine : RiArrowDownSLine
  return (
    <section aria-label="Phone before sleep" className="rounded-3xl border border-border-button-default">
      <h2><Button variant="ghost" className="h-auto min-h-14 w-full justify-start gap-2 whitespace-normal rounded-3xl px-3 text-start text-body-2-medium text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring" aria-expanded={open} onClick={() => setOpen(!open)}>
        <RiSmartphoneLine aria-hidden="true" className="size-5 shrink-0" />
        {open ? 'Hide bedtime screen time' : 'View bedtime screen time'}
        <Chevron aria-hidden="true" className="ms-auto size-5 shrink-0" />
      </Button></h2>
      {open && <div className="px-4 pb-4"><BedtimeDetails sleep={sleep} /></div>}
    </section>
  )
}

function BedtimeDetails({ sleep }: { sleep: SleepSession[] }) {
  const supported = screenTimeSupported() && !DEMO
  const [access, setAccess] = useState<boolean | null>(null)
  const [result, setResult] = useState<{ nights: BeforeSleepNight[]; asOf: number } | null>(null)
  const [historyWarning, setHistoryWarning] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const generation = useRef(0)
  const mounted = useRef(false)
  const refresh = useCallback(async () => {
    if (!supported) return
    const id = ++generation.current
    setLoading(true)
    setResult(null)
    setHistoryWarning('')
    setError('')
    try {
      const status = await ScreenTime.status()
      if (!mounted.current || id !== generation.current) return
      setAccess(status.access)
      if (!status.supported) throw new Error('Screen time is unavailable in this Android build.')
      if (status.access) {
        const asOf = Date.now()
        let history: SleepSession[] = []
        try {
          history = await readSleep(new Date(asOf - 14 * 24 * 60 * 60_000), new Date(asOf))
        } catch (e) {
          if (mounted.current && id === generation.current) setHistoryWarning(`Could not read the previous two weeks of sleep: ${e instanceof Error ? e.message : 'check Health Connect access'}. Showing already loaded sleep instead.`)
        }
        if (!mounted.current || id !== generation.current) return
        const recent = [...history, ...sleep].map((session) => Date.parse(session.start))
          .filter((start) => Number.isFinite(start) && start <= asOf && start > asOf - 14 * 24 * 60 * 60_000)
          .sort((a, b) => b - a)
        const starts: number[] = []
        for (const start of recent) if (starts.every((other) => Math.abs(other - start) >= 60 * 60_000)) starts.push(start)
        if (!starts.length) throw new Error('No recent sleep starts are available. Connect sleep data and try again.')
        const data = await ScreenTime.readBeforeSleep({ sleepStarts: starts.slice(0, 14) })
        if (mounted.current && id === generation.current) setResult({ nights: data.nights, asOf })
      }
    } catch (e) {
      if (mounted.current && id === generation.current) setError(e instanceof Error ? e.message : 'Could not read bedtime screen time.')
    } finally {
      if (mounted.current && id === generation.current) setLoading(false)
    }
  }, [sleep, supported])
  useEffect(() => {
    mounted.current = true
    if (!supported) return () => { mounted.current = false }
    void refresh()
    const listener = App.addListener('appStateChange', ({ isActive }) => {
      if (!mounted.current) return
      if (isActive) void refresh()
      else { ++generation.current; setResult(null) }
    })
    void listener.catch((e: unknown) => {
      if (mounted.current) setError(e instanceof Error ? e.message : 'Could not watch Usage Access. Use Refresh.')
    })
    return () => {
      mounted.current = false
      ++generation.current
      void listener.then((handle) => handle.remove()).catch((e: unknown) => console.error('Screen time listener cleanup failed', e))
    }
  }, [refresh, supported])
  const summary = useMemo(() => result ? bedtimeScreenGoal(result.nights, result.asOf) : null, [result])
  const recentNights = result?.nights.filter((night) => night.sleepStart > result.asOf - 7 * 24 * 60 * 60_000) ?? []
  const known = recentNights.filter((night) => night.screenOnMs !== null).length
  const openSettings = async () => {
    setError('')
    setResult(null)
    try { await ScreenTime.openAccessSettings() }
    catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : 'Could not open Usage Access settings.') }
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption-1-regular text-text-secondary">Screen time in the hour before sleep. Read only while this view is open. App names and usage times are not saved, uploaded, or included in AI summaries or exports.</p>
      {!supported ? <p role="status" className="text-body-2-regular text-text-secondary">Available in the Android app outside demo mode; no sample usage is shown.</p>
        : <>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" className="min-h-11 text-body-2-medium" onClick={() => void openSettings()}>{access ? 'Manage Usage Access' : 'Allow Usage Access'}</Button>
              <Button variant="secondary" className="min-h-11 text-body-2-medium" disabled={loading} onClick={() => void refresh()}>Refresh</Button>
            </div>
            {access === false && <p className="text-body-2-regular text-text-secondary">Allow Usage Access in Android Settings, then return here.</p>}
            {loading && <p role="status" className="text-body-2-regular text-text-secondary">Reading Android usage…</p>}
            {error && <p role="alert" className="text-body-2-regular text-text-error-primary">{error}</p>}
            {historyWarning && <p role="status" className="text-caption-1-regular text-text-secondary">{historyWarning}</p>}
            {result && summary && <>
              <ul aria-label="Screen on before sleep" className="flex flex-col gap-2">
                {recentNights.map((night) => <li key={night.sleepStart} className="flex justify-between gap-3 text-body-2-regular text-text-primary"><span>{new Date(night.sleepStart).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span><span>{night.screenOnMs === null ? 'History unavailable' : formatScreenTime(night.screenOnMs)}</span></li>)}
              </ul>
              <p className="text-caption-1-regular text-text-secondary">{known} of {recentNights.length} recent sleep sessions have enough screen-state history. Android may retain only a few days; missing events can make estimates incomplete.</p>
              {summary.currentApps.length > 0 && <>
                <h3 className="text-body-2-semibold text-text-primary">Top apps before sleep</h3>
                <ol aria-label="Top bedtime apps" className="flex flex-col gap-2">{summary.currentApps.slice(0, 5).map(([id, app]) => <li key={id} className="flex justify-between gap-3 text-body-2-regular text-text-primary"><bdi>{app.label}</bdi><span>{formatScreenTime(app.durationMs)}</span></li>)}</ol>
              </>}
              <h3 className="text-body-2-semibold text-text-primary">Halve your top app</h3>
              {summary.goal ? <>
                <p className="text-body-2-regular text-text-secondary">Previous week: <bdi>{summary.goal.label}</bdi> averaged {formatScreenTime(summary.goal.baseline)} per recorded night. Suggested goal: at most {formatScreenTime(summary.goal.target)} per night.</p>
                <p role="status" className="text-body-2-regular text-text-primary">{summary.goal.currentUsage === null ? 'Current-week app history is unavailable, so progress cannot be calculated.' : `This week: ${formatScreenTime(summary.goal.currentUsage)} per recorded night — ${summary.goal.currentUsage <= summary.goal.target ? 'within' : 'above'} the suggested goal.`}</p>
                <p className="text-caption-1-regular text-text-secondary">Based on {summary.previous.length} previous-week and {summary.current.length} current-week nights with available app history. The goal and progress are recalculated on demand, not saved.</p>
              </> : <p className="text-body-2-regular text-text-secondary">Previous-week app history is unavailable, so there is no baseline to track. Android may not retain it long enough.</p>}
              <p className="text-caption-1-regular text-text-tertiary">Apps are estimated from foreground events; split-screen apps can overlap and missing events can affect the comparison.</p>
            </>}
          </>}
    </div>
  )
}
