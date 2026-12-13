import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Button } from '@/components/motion/button/base'
import { Loader } from '@/components/motion/loader'
import { RefreshButton } from '@/components/motion/refresh-button'
import { TextShimmer } from '@/components/motion/text-shimmer'
import { sounds } from '../../../core/sounds'
import { dayKey, DEMO } from '../../../core/util'
import { Journal } from '../../../data/journal/plugin'
import { useJournal } from '../../../data/journal/useJournal'
import { routeSvgPath } from '../../../data/journal/mapPath'
import type { JournalEntry, JournalRoutePoint } from '../../../data/journal/types'
import { fmtMinutes } from '../../../data/metrics'
import { Hypnogram } from '../sleep/Hypnogram'
import { JournalWalkRecorder } from './JournalWalkRecorder'
import type { JournalMapHandle } from '../../../ui/journalMap'

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const names: Record<string, string> = { walking: 'Walk', running: 'Run', biking: 'Bike ride', swimming: 'Swim', hiking: 'Hike', yoga: 'Yoga', workout: 'Workout' }

function title(entry: JournalEntry) {
  if (entry.kind === 'sleep') return 'Sleep'
  if (entry.kind === 'weight') return 'Weight'
  const hour = new Date(entry.start).getHours()
  const period = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening'
  return `${period} ${(names[entry.activityType ?? 'workout'] ?? 'Workout').toLowerCase()}`
}

function summary(entry: JournalEntry) {
  if (entry.kind === 'weight') return `${entry.value?.toLocaleString(undefined, { maximumFractionDigits: 1 }) ?? 'Unknown'} kg`
  if (entry.kind === 'sleep') return `${fmtMinutes(entry.value ?? 0)} asleep`
  return [
    fmtMinutes((entry.end - entry.start) / 60_000),
    entry.distanceM !== undefined ? `${(entry.distanceM / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} km` : null,
    entry.steps !== undefined ? `${entry.steps.toLocaleString()} steps` : null,
    entry.kcal !== undefined ? `${Math.round(entry.kcal)} kcal` : null,
  ].filter(Boolean).join(' · ')
}

function RouteSketch({ points }: { points: JournalRoutePoint[] }) {
  const path = routeSvgPath(points)
  if (!path) return null
  return (
    <svg aria-hidden="true" viewBox="0 0 100 48" className="h-32 w-full rounded-xl bg-background-secondary-default p-3 text-accent-500">
      <path d={path} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
    </svg>
  )
}

function JournalMap({ points, label }: { points: JournalRoutePoint[]; label: string }) {
  const element = useRef<HTMLDivElement>(null)
  const map = useRef<JournalMapHandle | null>(null)
  const [mapError, setMapError] = useState('')
  const [ready, setReady] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    void import('../../../ui/journalMap')
      .then(({ drawJournalMap }) => {
        if (active && element.current) map.current = drawJournalMap(element.current, points, {
          ready: () => { if (active) setReady(true) },
          error: (message) => { if (active) setMapError(message) },
        })
      })
      .catch((error: unknown) => {
        if (active) setMapError(error instanceof Error ? error.message : 'The route map could not be opened.')
      })
    return () => {
      active = false
      map.current?.remove()
      map.current = null
    }
  }, [points, attempt])
  return (
    <figure className="mt-3 grid gap-2">
      <div role="region" aria-label={label} data-expanded={expanded} className="relative isolate h-80 overflow-hidden rounded-3xl border border-border-button-default bg-background-secondary-default data-[expanded=true]:h-128">
        <div ref={element} className="size-full" />
        <div role="group" aria-label="Route map controls" className="absolute start-3 end-3 top-3 z-10 flex flex-wrap gap-2">
          <Button variant="secondary" aria-label="Zoom in" disabled={!ready} className="min-h-11 min-w-11 px-3 text-body-medium" onClick={() => map.current?.zoomIn()}>+</Button>
          <Button variant="secondary" aria-label="Zoom out" disabled={!ready} className="min-h-11 min-w-11 px-3 text-body-medium" onClick={() => map.current?.zoomOut()}>−</Button>
          <Button variant="secondary" disabled={!ready} className="min-h-11 px-3 text-body-2-medium" onClick={() => map.current?.fit()}>Fit route</Button>
          <Button variant="secondary" aria-pressed={expanded} className="min-h-11 px-3 text-body-2-medium" onClick={() => setExpanded((value) => !value)}>{expanded ? 'Shrink map' : 'Expand map'}</Button>
        </div>
        {!ready && !mapError && <p role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center text-body-regular text-text-secondary">Loading street map…</p>}
      </div>
      {mapError && <div role="alert" className="grid gap-2">
        <p className="text-body-2-regular text-text-error-primary">{mapError}</p>
        <RouteSketch points={points} />
        <Button variant="outline" className="min-h-11 justify-self-start" onClick={() => {
          setReady(false)
          setMapError('')
          setAttempt((value) => value + 1)
        }}>Retry map</Button>
      </div>}
      <figcaption className="text-caption-1-regular text-text-secondary">
        {label}. Start and Finish mark the recorded endpoints. Use two fingers to move the map on a phone.
        {' '}Street tiles: <a href="https://openfreemap.org" target="_blank" rel="noreferrer" className="underline">OpenFreeMap</a>,
        {' '}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap contributors</a>, OpenMapTiles.
      </figcaption>
    </figure>
  )
}

function EntryCard({ entry, previousWeight, native }: { entry: JournalEntry; previousWeight?: number; native: boolean }) {
  const [open, setOpen] = useState(false)
  const [routePoints, setRoutePoints] = useState<JournalRoutePoint[] | null>(null)
  const [routeBusy, setRouteBusy] = useState(false)
  const [routeRequested, setRouteRequested] = useState(false)
  const [actionError, setActionError] = useState('')
  const [changingType, setChangingType] = useState(false)
  const stages: Record<string, number> = {}
  for (const segment of entry.segments) stages[segment.stage] = (stages[segment.stage] ?? 0) + (segment.end - segment.start) / 60_000
  const change = entry.value !== undefined && previousWeight !== undefined ? entry.value - previousWeight : null
  const time = entry.kind === 'weight' ? timeFormat.format(entry.end) : `${timeFormat.format(entry.start)} – ${timeFormat.format(entry.end)}`
  const flagged = entry.kind !== 'weight' && ((entry.flags ?? 0) & 1) !== 0
  const routeAvailable = routePoints !== null && routePoints.length > 1
  const canRequestRoute = (native || DEMO) && ((entry.routePreview?.length ?? 0) > 1 || (entry.origin === 'health_connect' && !entry.inferred))

  async function showRoute() {
    setRouteBusy(true)
    setRouteRequested(true)
    setActionError('')
    if (routeAvailable) {
      setRouteBusy(false)
      return
    }
    try {
      const result = await Journal.getRoute({ id: entry.id })
      setRoutePoints(result.points)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'The route could not be read.')
    } finally {
      setRouteBusy(false)
    }
  }

  async function correct(options: { activity?: string; hidden?: boolean; dismiss?: boolean }) {
    setActionError('')
    try {
      await Journal.applyCorrection({ id: entry.id, ...options })
      setChangingType(false)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'The correction could not be saved.')
    }
  }

  async function deleteRoute() {
    if (!window.confirm('Delete the route stored on this device? The source record in Health Connect will remain.')) return
    setActionError('')
    try {
      await Journal.deleteRoute({ id: entry.id })
      setRoutePoints(null)
      setRouteRequested(false)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'The route could not be deleted.')
    }
  }

  async function deleteEntry() {
    if (!window.confirm('Delete this Journal entry from this device? Source data in Health Connect will remain.')) return
    setActionError('')
    try {
      await Journal.deleteEntry({ id: entry.id })
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'The entry could not be deleted.')
    }
  }
  return (
    <article data-journal-entry={entry.id} className="rounded-3xl border border-border-button-default bg-background-primary-default">
      <Button
        variant="ghost" sound={sounds.enabled()} onClick={() => setOpen(!open)}
        aria-expanded={open} aria-label={`${title(entry)}, ${dateFormat.format(entry.end)}, ${time}, ${summary(entry)}. Details`}
        className="h-auto min-h-11 w-full flex-col items-stretch gap-2 rounded-3xl p-4 text-start text-text-primary"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-headline-medium">{title(entry)}</span>
          <span className="flex items-center gap-2">
            <span className="text-caption-1-regular text-text-secondary">{time}</span>
          </span>
        </span>
        <span className="text-body-regular">{summary(entry)}</span>
        {entry.kind === 'weight' && change !== null && (
          <span className="text-caption-1-regular text-text-secondary">{change > 0 ? '+' : ''}{change.toFixed(1)} kg since previous reading</span>
        )}
        <span className="text-caption-1-regular text-text-secondary">
          {entry.origin === 'automatic' ? 'Automatically detected' : entry.origin === 'recorded' ? 'Recorded here' : entry.inferred ? 'Estimated from steps' : 'From Health Connect'} · {open ? 'Less detail' : 'Details'}
        </span>
      </Button>
      {entry.kind === 'activity' && (
        <div className="px-4 pb-4">
          {canRequestRoute ? <>
            {routeRequested && routeAvailable && routePoints ? <>
              <JournalMap points={routePoints} label={`${title(entry)} route`} />
              <Button variant="ghost" className="mt-2 min-h-11" onClick={() => setRouteRequested(false)}>Hide map</Button>
            </> : <Button variant="outline" className="h-auto min-h-11 w-full flex-col gap-2 rounded-3xl p-3" disabled={routeBusy} onClick={() => void showRoute()}>
              {entry.routePreview && <RouteSketch points={entry.routePreview} />}
              <span className="text-body-medium">{routeBusy ? 'Opening route…' : 'View route map'}</span>
            </Button>}
            <p className="mt-2 text-caption-1-regular text-text-secondary">Opening the map loads the same OpenFreeMap street tiles as expense Maps, revealing the viewed area to the tile provider.</p>
            {routeRequested && !routeBusy && !routeAvailable && !actionError && <p role="status" className="mt-2 text-body-2-regular text-text-secondary">No route was shared for this entry.</p>}
          </> : <p className="text-caption-1-regular text-text-secondary">No recorded route. Start a walk, run or ride with route recording to see it on the map.</p>}
          {actionError && !open && <p role="alert" className="mt-2 text-body-2-regular text-text-error-primary">{actionError}</p>}
        </div>
      )}
      {entry.kind === 'sleep' && entry.segments.length > 0 && (
        <div className="px-4 pb-4">
          <p className="text-caption-1-regular text-text-secondary">
            {Object.entries(stages).map(([stage, minutes]) => `${stage.replaceAll('_', ' ')} ${fmtMinutes(minutes)}`).join(' · ')}
          </p>
        </div>
      )}
      {open && (
        <div className="border-t border-separator-border p-4 text-body-regular text-text-secondary">
          <p className="break-words">Source: <bdi>{entry.sources.join(', ') || entry.source}</bdi></p>
          <p>{dateFormat.format(entry.start)}{dayKey(new Date(entry.start)) !== dayKey(new Date(entry.end)) ? ` to ${dateFormat.format(entry.end)}` : ''}</p>
          {entry.avgHr !== undefined && <p>Average heart rate: {entry.avgHr} bpm</p>}
          {entry.kind === 'sleep' && <Hypnogram session={{
            start: new Date(entry.start).toISOString(), end: new Date(entry.end).toISOString(),
            totalMinutes: (entry.end - entry.start) / 60_000, asleepMinutes: entry.value ?? 0,
            stages, segments: entry.segments, source: entry.source,
          }} />}
          {entry.origin === 'automatic'
            ? <p>Detected by Android activity recognition. This time-only estimate stays on this device and does not include a route or write a workout to Health Connect.</p>
            : entry.inferred && <p>This activity is estimated from sustained step counts, not a recorded workout.</p>}
          {flagged && (
            <div className="mt-3 rounded-2xl border border-border-button-default bg-background-secondary-default p-3">
              <p className="text-body-medium text-text-primary">Looks off: {entry.consistency || 'This entry may need a quick check.'}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="outline" className="min-h-11" onClick={() => void correct({ dismiss: true })}>Keep</Button>
                {entry.kind === 'activity' && <Button variant="outline" className="min-h-11" onClick={() => setChangingType((value) => !value)}>Change type</Button>}
                <Button variant="outline" className="min-h-11" onClick={() => void correct({ hidden: true, dismiss: true })}>Hide</Button>
              </div>
              {changingType && entry.kind === 'activity' && <div className="mt-2 flex flex-wrap gap-2" aria-label="Choose activity type">
                {['walking', 'running', 'biking', 'hiking', 'workout'].map((type) => (
                  <Button key={type} variant="ghost" className="min-h-11" onClick={() => void correct({ activity: type, dismiss: true })}>
                    {names[type] ?? 'Workout'}
                  </Button>
                ))}
              </div>}
            </div>
          )}
          {native && entry.kind === 'activity' && (
            <div className="mt-3">
              {(routeAvailable || (entry.routePreview?.length ?? 0) > 1) && (
                <Button variant="ghost" className="mt-2 min-h-11" onClick={() => void deleteRoute()}>Delete route from this device</Button>
              )}
            </div>
          )}
          {actionError && <p role="alert" className="mt-2 text-body-2-regular text-text-error-primary">{actionError}</p>}
          {native && <Button variant="ghost" className="mt-2 min-h-11" onClick={() => void deleteEntry()}>Delete entry</Button>}
        </div>
      )}
    </article>
  )
}

export default function JournalView() {
  const list = useRef<HTMLElement>(null)
  const anchor = useRef<{ id: string; top: number } | null>(null)
  const journal = useJournal(() => {
    const element = list.current
    const scroller = element?.closest('main')
    if (!element || !scroller || scroller.scrollTop === 0 || anchor.current) return
    const top = scroller.getBoundingClientRect().top
    const entry = [...element.querySelectorAll<HTMLElement>('[data-journal-entry]')]
      .find((entry) => entry.getBoundingClientRect().bottom > top)
    if (entry) anchor.current = { id: entry.dataset.journalEntry!, top: entry.getBoundingClientRect().top }
  })
  const sentinel = useRef<HTMLDivElement>(null)
  const { visible, hasMore, paging, pageError, loadMore } = journal
  const native = Capacitor.isNativePlatform()
  useLayoutEffect(() => {
    const saved = anchor.current
    anchor.current = null
    if (!saved || !list.current) return
    const entry = [...list.current.querySelectorAll<HTMLElement>('[data-journal-entry]')].find((entry) => entry.dataset.journalEntry === saved.id)
    const scroller = list.current.closest('main')
    if (entry && scroller) scroller.scrollTop += entry.getBoundingClientRect().top - saved.top
  }, [journal.entries])
  const groups = new Map<string, JournalEntry[]>()
  const previousWeights = new Map<string, number>()
  let previousWeight: number | undefined
  for (const entry of [...journal.entries].reverse()) {
    if (entry.kind !== 'weight' || entry.value === undefined) continue
    if (previousWeight !== undefined) previousWeights.set(entry.id, previousWeight)
    previousWeight = entry.value
  }
  for (const entry of journal.entries) {
    const day = dayKey(new Date(entry.end))
    const group = groups.get(day) ?? []
    group.push(entry)
    groups.set(day, group)
  }
  useEffect(() => {
    if (!visible || !hasMore || paging || pageError || typeof IntersectionObserver === 'undefined' || !sentinel.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void loadMore()
    }, { root: sentinel.current.closest('main'), rootMargin: '200px' })
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [visible, hasMore, paging, pageError, loadMore])

  const canRead = journal.status?.available && journal.status.granted.length > 0
  return (
    <section ref={list} aria-label="Journal" className="ai-scope mt-5 flex flex-col gap-4 text-text-primary">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-title-1-medium">Journal</h1>
          <p className="text-body-2-regular text-text-secondary">{DEMO ? 'Demo entries' : 'Your days, one activity at a time'}</p>
        </div>
        {journal.visible && <RefreshButton sound={sounds.enabled()} disabled={journal.refreshing} onRefresh={journal.refresh} className="min-h-11 shrink-0" />}
      </header>
      <p className="text-caption-1-regular text-text-secondary">
        Saved on this device. Other apps appear after they sync to Health Connect.
        {!journal.status?.history && ' Initial import covers the last 30 days; older cached entries stay available.'}
      </p>
      {journal.error && <div role="alert" className="rounded-3xl border border-border-button-default p-4">
        <p className="text-body-regular">Could not update Journal: {journal.error}. Saved entries are still shown.</p>
        <Button variant="outline" className="mt-3 min-h-11" onClick={() => { void journal.refresh().catch(() => { /* Error remains visible above. */ }) }}>Retry</Button>
      </div>}
      {native && <JournalWalkRecorder
        visible={visible}
        walk={journal.walk}
        error={journal.walkError}
        notice={journal.walkNotice}
        automaticDetection={journal.automaticDetection}
        automaticDetectionError={journal.automaticDetectionError}
        automaticDetectionBusy={journal.automaticDetectionBusy}
        onStart={journal.startWalk}
        onStop={journal.stopWalk}
        onToggleAutomaticDetection={journal.toggleAutomaticDetection}
      />}
      {journal.loading && journal.visible && <div className="flex items-center gap-3">
        <Loader size={24} label="Loading Journal" /><TextShimmer>Reading your journal...</TextShimmer>
      </div>}
      {!journal.loading && !canRead && journal.status && <div className="rounded-3xl border border-border-button-default bg-background-primary-default p-5">
        <h2 className="text-headline-medium">{journal.status.available ? 'Choose what Journal can read' : 'Health Connect is needed to sync'}</h2>
        <p className="mt-2 text-body-regular text-text-secondary">{journal.status.available
          ? 'Grant access to activity, sleep and weight. Denying access does not erase your saved entries.'
          : 'Use the Android app with Health Connect installed and updated. Saved entries remain available offline.'}</p>
        {journal.status.available && <Button className="mt-4 min-h-11" onClick={() => void journal.connect()}>Grant access to Health Connect</Button>}
      </div>}
      {!journal.loading && canRead && journal.entries.length === 0 && (
        <div className="rounded-3xl border border-border-button-default bg-background-primary-default p-5">
          <h2 className="text-headline-medium">Your journal starts here</h2>
          <p className="mt-2 text-body-regular text-text-secondary">Take a walk, record sleep or add a weight in an app connected to Health Connect. It will show up here after that app syncs.</p>
        </div>
      )}
      {canRead && <Button variant="ghost" className="min-h-11 self-start" onClick={() => void journal.connect()}>Manage Journal access</Button>}
      {native && canRead && !journal.status?.background && (
        <div className="rounded-3xl border border-border-button-default bg-background-primary-default p-4">
          <p className="text-body-regular">Background refresh is optional. Health Connect and Android may update saved entries about every 15 minutes while the app is closed.</p>
          <Button variant="outline" className="mt-3 min-h-11" onClick={() => void journal.enableBackgroundRefresh()}>
            Allow background refresh
          </Button>
        </div>
      )}
      {[...groups].map(([day, entries]) => <section key={day} aria-label={dateFormat.format(entries[0].end)} className="flex flex-col gap-3">
        <h2 className="sticky top-0 z-10 bg-background-secondary-default py-2 text-body-medium">{dateFormat.format(entries[0].end)}</h2>
        {entries.map((entry) => <EntryCard key={entry.id} entry={entry} previousWeight={previousWeights.get(entry.id)} native={native} />)}
      </section>)}
      <div ref={sentinel} className="flex min-h-11 flex-col items-center gap-2">
        {journal.pageError && <p role="alert" className="text-body-regular">Could not load older entries: {journal.pageError}</p>}
        {journal.hasMore && <Button variant="outline" className="min-h-11" disabled={journal.paging} onClick={() => void journal.loadMore()}>
          {journal.paging ? 'Loading older entries...' : journal.pageError ? 'Retry older entries' : 'Load older entries'}
        </Button>}
        {!journal.loading && !journal.hasMore && journal.entries.length > 0 && <p className="text-body-2-regular text-text-secondary">That's everything so far</p>}
      </div>
    </section>
  )
}
