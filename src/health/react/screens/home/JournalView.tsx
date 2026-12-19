import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Button } from '@/components/motion/button/base'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { Card } from '@/components/ui/card'
import { cx } from '@/utils/cx'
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
import { RiPulseLine as Activity, RiRidingLine as Bike, RiBoxingLine as Dumbbell, RiFootprintLine as Footprints, RiFocus3Line as LocateFixed, RiFullscreenLine as Maximize2, RiFullscreenExitLine as Minimize2, RiSubtractLine as Minus, RiMoonLine as Moon, RiLandscapeLine as Mountain, RiRunLine as PersonStanding, RiAddLine as Plus, RiScales2Line as Scale } from '@remixicon/react'
import { HSheet } from '../../ui'
import type { JournalMapHandle } from '../../../ui/journalMap'
import './overview.css'

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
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
  // Full screen: the page that holds the map is itself full screen and slides in with a translate, which makes a fixed child sit inside it, not on the
  // phone's screen. So while the map is expanded the page is scrolled to its top and stops scrolling, and the map fills it.
  useEffect(() => {
    if (!expanded) return
    const page = element.current?.closest('dialog')
    if (!page) return
    const top = page.scrollTop
    page.scrollTop = 0
    const overflow = page.style.overflowY
    page.style.overflowY = 'hidden'
    return () => {
      page.style.overflowY = overflow
      page.scrollTop = top
    }
  }, [expanded])
  const ctl = 'size-11 rounded-full shadow-md'
  return (
    <figure className={expanded ? 'fixed inset-0 z-[90] m-0 bg-background-primary-default' : 'mt-3 grid gap-2'}>
      <div role="region" aria-label={label} data-expanded={expanded} className={cx('relative isolate overflow-hidden bg-background-secondary-default', expanded ? 'h-dvh w-full' : 'h-80 rounded-3xl border border-border-button-default')}>
        <div ref={element} className="size-full" />
        <div role="group" aria-label="Route map controls" className={cx('absolute end-3 z-10 flex flex-col gap-2', expanded ? 'top-[max(0.75rem,env(safe-area-inset-top))]' : 'top-3')}>
          <Button variant="secondary" size="icon" aria-label={expanded ? 'Shrink map' : 'Expand map'} aria-pressed={expanded} className={ctl} onClick={() => setExpanded((value) => !value)}>
            {expanded ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}
          </Button>
          <Button variant="secondary" size="icon" aria-label="Zoom in" disabled={!ready} className={ctl} onClick={() => map.current?.zoomIn()}><Plus size={18} aria-hidden="true" /></Button>
          <Button variant="secondary" size="icon" aria-label="Zoom out" disabled={!ready} className={ctl} onClick={() => map.current?.zoomOut()}><Minus size={18} aria-hidden="true" /></Button>
          <Button variant="secondary" size="icon" aria-label="Fit route" disabled={!ready} className={ctl} onClick={() => map.current?.fit()}><LocateFixed size={18} aria-hidden="true" /></Button>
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
    </figure>
  )
}

const stageOrder = ['awake', 'rem', 'light', 'deep']
const stageName = (stage: string) => {
  const k = stage.toLowerCase()
  if (k.includes('rem')) return 'rem'
  if (k.includes('deep')) return 'deep'
  if (k.includes('awake') || k.includes('out_of_bed')) return 'awake'
  return 'light'
}
const stageLabel: Record<string, string> = { awake: 'Awake', rem: 'REM', light: 'Light', deep: 'Deep' }

function kindIcon(entry: JournalEntry, size = 16) {
  if (entry.kind === 'sleep') return <Moon size={size} aria-hidden="true" />
  if (entry.kind === 'weight') return <Scale size={size} aria-hidden="true" />
  switch (entry.activityType) {
    case 'running': return <PersonStanding size={size} aria-hidden="true" />
    case 'biking': return <Bike size={size} aria-hidden="true" />
    case 'hiking': return <Mountain size={size} aria-hidden="true" />
    case 'workout': return <Dumbbell size={size} aria-hidden="true" />
    case 'walking': return <Footprints size={size} aria-hidden="true" />
    default: return <Activity size={size} aria-hidden="true" />
  }
}

/** A route preview, or a neutral icon when the record has no route. */
function Thumb({ entry }: { entry: JournalEntry }) {
  const path = entry.kind === 'activity' && entry.routePreview ? routeSvgPath(entry.routePreview, 100, 100) : ''
  const tone = entry.kind === 'sleep' ? 'var(--h-sleep)' : entry.kind === 'weight' ? 'var(--h-body)' : 'var(--h-water)'
  return (
    <span aria-hidden="true" className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-background-secondary-default" style={{ color: tone }}>
      {path ? (
        <svg viewBox="0 0 100 100" className="size-full p-2">
          <path d={path} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5" />
        </svg>
      ) : (
        kindIcon(entry, 22)
      )}
    </span>
  )
}

function Row({ entry, onOpen }: { entry: JournalEntry; onOpen: () => void }) {
  const time = entry.kind === 'weight' ? timeFormat.format(entry.end) : `${timeFormat.format(entry.start)} – ${timeFormat.format(entry.end)}`
  const flagged = entry.kind !== 'weight' && ((entry.flags ?? 0) & 1) !== 0
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={() => { if (sounds.enabled()) sounds.preview(); onOpen() }}
      aria-label={`${title(entry)}, ${dateFormat.format(entry.end)}, ${time}, ${summary(entry)}. Details`}
      className="h-auto min-h-20 w-full items-center justify-start gap-3 whitespace-normal rounded-xl px-1 py-3 text-start hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-body-2-semibold text-text-primary">{title(entry)}</span>
        <span className="mt-1 block text-caption-1-regular text-text-secondary">{time}</span>
        <span className="mt-1 block text-caption-1-regular text-text-secondary">{summary(entry)}</span>
        <span className="mt-1 block truncate text-caption-2-regular text-text-tertiary"><bdi>{entry.source}</bdi></span>
        {flagged && <span className="mt-1 block text-caption-1-medium text-text-secondary">Looks off, tap to check</span>}
      </span>
      <Thumb entry={entry} />
    </Button>
  )
}

function Fact({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string; note?: string }) {
  return (
    <div className="flex items-start gap-4 py-3">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center text-text-secondary">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-body-2-medium text-text-primary">{label}</span>
        {note && <span className="block text-caption-1-regular text-text-secondary">{note}</span>}
      </span>
      <span className="shrink-0 text-end text-body-2-semibold text-text-primary tabular-nums">{value}</span>
    </div>
  )
}

/** A 12-hour clock face with the night drawn as an arc from bed to waking, the time asleep in the middle. */
function SleepDial({ entry }: { entry: JournalEntry }) {
  const angle = (ms: number) => {
    const d = new Date(ms)
    return (((d.getHours() % 12) + d.getMinutes() / 60) / 12) * 360
  }
  const polar = (a: number, r: number) => [100 + r * Math.sin((a * Math.PI) / 180), 100 - r * Math.cos((a * Math.PI) / 180)]
  const a0 = angle(entry.start)
  const span = Math.min(((entry.end - entry.start) / 3_600_000 / 12) * 360, 359.9)
  const [x0, y0] = polar(a0, 88)
  const [x1, y1] = polar(a0 + span, 88)
  const arc = `M${x0.toFixed(2)} ${y0.toFixed(2)} A88 88 0 ${span > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
  const asleep = entry.value ?? 0
  const h = Math.floor(asleep / 60)
  const m = Math.round(asleep % 60)
  return (
    <div className="mx-auto w-64">
      <svg viewBox="0 0 200 200" role="img" aria-label={`${h} hours ${m} minutes asleep`} className="w-full">
        <circle cx="100" cy="100" r="96" className="fill-surface-2" />
        {Array.from({ length: 60 }, (_, i) => {
          const [ax, ay] = polar(i * 6, 93)
          const [bx, by] = polar(i * 6, i % 5 === 0 ? 87 : 90)
          return <line key={i} x1={ax} y1={ay} x2={bx} y2={by} className="stroke-text-secondary" strokeWidth={i % 5 === 0 ? 1.4 : 0.6} opacity={0.6} />
        })}
        {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => {
          const [tx, ty] = polar((n % 12) * 30, 72)
          return <text key={n} x={tx} y={ty + 3.5} textAnchor="middle" className="fill-text-secondary" fontSize="10">{n}</text>
        })}
        <path d={arc} fill="none" stroke="var(--h-sleep)" strokeWidth="10" strokeLinecap="round" opacity="0.9" />
        <text x="100" y="108" textAnchor="middle" className="fill-text-primary" fontSize="30" fontWeight="600">
          {h}<tspan fontSize="16">h </tspan>{m}<tspan fontSize="16">m</tspan>
        </text>
      </svg>
      <p className="mt-2 flex justify-center gap-5 text-body-2-regular text-text-secondary">
        <span className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full border-2 border-current" />In bed</span>
        <span className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full bg-current" />Asleep</span>
      </p>
    </div>
  )
}

function StageLanes({ entry }: { entry: JournalEntry }) {
  const total = entry.end - entry.start || 1
  const lanes = stageOrder.filter((k) => entry.segments.some((seg) => stageName(seg.stage) === k))
  return (
    <div className="grid gap-4">
      {lanes.map((k) => (
        <div key={k}>
          <div className="relative h-3 rounded-full bg-surface-2" aria-hidden="true">
            {entry.segments.filter((seg) => stageName(seg.stage) === k).map((seg, i) => (
              <span
                key={i}
                className="absolute top-0 h-3 min-w-[3px] rounded-full"
                style={{ background: 'var(--h-sleep)', left: `${((seg.start - entry.start) / total) * 100}%`, width: `${Math.max(((seg.end - seg.start) / total) * 100, 0.6)}%` }}
              />
            ))}
          </div>
          <p className="mt-1 text-text-secondary">{stageLabel[k]}</p>
        </div>
      ))}
    </div>
  )
}

function EntryDetail({ entry, previousWeight, native, onClose }: { entry: JournalEntry; previousWeight?: number; native: boolean; onClose: () => void }) {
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
  const sketch = routePoints && routePoints.length > 1 ? routePoints : entry.routePreview
  const inBedMin = (entry.end - entry.start) / 60_000
  const duration = fmtMinutes(inBedMin)
  const pace = entry.distanceM && entry.distanceM > 0 ? (inBedMin * 1000) / entry.distanceM : null
  const paceText = pace ? `${Math.floor(pace)}:${String(Math.round((pace % 1) * 60)).padStart(2, '0')}/km` : null
  // The street map is the first thing on a walk: the route is read as the page opens.
  useEffect(() => {
    if (entry.kind === 'activity' && canRequestRoute) void showRoute()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.id])
  return (
    <HSheet open onClose={onClose} title={title(entry)} variant="page">
      <article data-journal-entry-detail={entry.id} className="ai-scope pb-10 text-body-2-regular text-text-primary">
        <p className="flex items-start gap-2 text-caption-1-regular text-text-secondary">
          {kindIcon(entry)}
          <span>{dateFormat.format(entry.start)}, {time}</span>
        </p>

        {entry.kind === 'activity' && (
          <div className="mt-4">
            {routeAvailable && routePoints ? <JournalMap points={routePoints} label={`${title(entry)} route`} /> : <>
              {sketch && sketch.length > 1 && <RouteSketch points={sketch} />}
              {routeRequested && !routeBusy && !routeAvailable && <Button variant="outline" className="mt-3 min-h-11 w-full rounded-full" onClick={() => void showRoute()}>View route map</Button>}
            </>}
            {routeBusy && <p role="status" className="mt-2 text-body-2-regular text-text-secondary">Opening the route…</p>}
            {routeRequested && !routeBusy && !routeAvailable && !actionError && <p role="status" className="mt-2 text-body-2-regular text-text-secondary">No route was shared for this entry.</p>}
            {!canRequestRoute && !sketch && <p className="text-caption-1-regular text-text-secondary">No recorded route. Start a walk, run or ride with route recording to see it on the map.</p>}

            {entry.steps !== undefined && <p className="mt-6 flex items-baseline justify-center gap-2 text-title-1-bold tabular-nums"><Footprints size={24} className="self-center text-foreground-icon-secondary" aria-hidden="true" />{entry.steps.toLocaleString()}<span className="text-caption-1-regular text-text-secondary">steps</span></p>}
            <div className="mt-4 divide-y divide-separator-border rounded-3xl border border-border-button-default px-4">
              <Fact icon={<Activity size={22} aria-hidden="true" />} label="Duration" value={duration} />
              {entry.distanceM !== undefined && <Fact icon={<Mountain size={22} aria-hidden="true" />} label="Distance" value={`${(entry.distanceM / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} km`} />}
              {entry.kcal !== undefined && <Fact icon={<Dumbbell size={22} aria-hidden="true" />} label="Energy expended" value={`${Math.round(entry.kcal)} Cal`} />}
              {entry.avgHr !== undefined && <Fact icon={<Activity size={22} aria-hidden="true" />} label="Heart rate" note="Average" value={`${entry.avgHr} bpm`} />}
              {paceText && <Fact icon={<Footprints size={22} aria-hidden="true" />} label="Pace" note="Average" value={paceText} />}
            </div>
          </div>
        )}

        {entry.kind === 'sleep' && (
          <div className="mt-6">
            <SleepDial entry={entry} />
            <h3 className="mt-8 text-body-semibold">Duration</h3>
            <div className="mt-1 divide-y divide-line">
              <Fact icon={<Moon size={22} aria-hidden="true" />} label="Asleep" note="People usually need 7–9 hours" value={fmtMinutes(entry.value ?? 0)} />
              <Fact icon={<Activity size={22} aria-hidden="true" />} label="In bed" value={duration} />
              {inBedMin > 0 && <Fact icon={<Activity size={22} aria-hidden="true" />} label="Efficiency" note="Time in bed asleep. Aim for 85–95%." value={`${Math.min(100, Math.round(((entry.value ?? 0) / inBedMin) * 100))}%`} />}
            </div>
            <h3 className="mt-8 text-body-semibold">Schedule</h3>
            <div className="mt-1 divide-y divide-line">
              <Fact icon={<Moon size={22} aria-hidden="true" />} label="Got in bed" value={timeFormat.format(entry.start)} />
              <Fact icon={<Activity size={22} aria-hidden="true" />} label="Woke up" value={timeFormat.format(entry.end)} />
            </div>
            {entry.segments.length > 0 && <>
              <h3 className="mt-8 text-body-semibold">Quality</h3>
              <p className="mt-1 mb-3 text-text-secondary">Sleep stages</p>
              <StageLanes entry={entry} />
            </>}
            {entry.avgHr !== undefined && <Fact icon={<Activity size={22} aria-hidden="true" />} label="Heart rate" note="Average" value={`${entry.avgHr} bpm`} />}
          </div>
        )}

        {entry.kind === 'weight' && (
          <div className="mt-6">
            <p className="text-center text-title-1-bold tabular-nums">{entry.value?.toLocaleString(undefined, { maximumFractionDigits: 1 }) ?? 'Unknown'}<span className="ms-2 text-body-2-regular text-text-secondary">kg</span></p>
            {change !== null && <p className="mt-2 text-center text-text-secondary">{change > 0 ? '+' : ''}{change.toFixed(1)} kg since the previous reading</p>}
          </div>
        )}

        <div className="mt-8 border-t border-separator-border pt-4 text-caption-1-regular text-text-secondary">
          <p className="break-words">Source: <bdi>{entry.sources.join(', ') || entry.source}</bdi></p>
          {dayKey(new Date(entry.start)) !== dayKey(new Date(entry.end)) && <p>{dateFormat.format(entry.start)} to {dateFormat.format(entry.end)}</p>}
          {entry.origin === 'automatic'
            ? <p className="mt-2">Detected by Android activity recognition. This time-only estimate stays on this device and does not include a route or write a workout to Health Connect.</p>
            : entry.inferred && <p className="mt-2">This activity is estimated from sustained step counts, not a recorded workout.</p>}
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
          {native && entry.kind === 'activity' && (routeAvailable || (entry.routePreview?.length ?? 0) > 1) && (
            <Button variant="ghost" className="mt-2 min-h-11" onClick={() => void deleteRoute()}>Delete route from this device</Button>
          )}
          {actionError && <p role="alert" className="mt-2 text-body-2-regular text-text-error-primary">{actionError}</p>}
          {native && <Button variant="ghost" className="mt-2 min-h-11" onClick={() => void deleteEntry().then(onClose)}>Delete entry</Button>}
        </div>
      </article>
    </HSheet>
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
  const [openId, setOpenId] = useState<string | null>(null)
  const opened = journal.entries.find((e) => e.id === openId) ?? null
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
    <DirectionProvider locale="en-US">
    <section ref={list} aria-label="Journal" className="health-overview ai-scope mt-5 flex flex-col gap-4 text-text-primary" dir="ltr">
      <header className="flex items-center justify-between gap-3">
        <p className="text-body-2-regular text-text-secondary">{DEMO ? 'Demo entries' : 'Your days, one activity at a time'}</p>
        {journal.visible && <RefreshButton sound={sounds.enabled()} disabled={journal.refreshing} onRefresh={journal.refresh} className="min-h-11 shrink-0" />}
      </header>
      <p className="text-caption-1-regular text-text-secondary">
        Saved on this device. Other apps appear after syncing to Health Connect.
        {!journal.status?.history && ' New imports cover 30 days; older saved entries stay available.'}
      </p>
      {journal.error && <div role="alert" className="rounded-3xl border border-border-button-default p-4">
        <p className="text-body-regular">Could not update Journal: {journal.error}. Saved entries are still shown.</p>
        <Button variant="outline" className="mt-3 min-h-11" onClick={() => { void journal.refresh().catch(() => { /* Error remains visible above. */ }) }}>Retry</Button>
      </div>}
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
      {[...groups].map(([day, entries]) => {
        const steps = entries.reduce((sum, e) => sum + (e.kind === 'activity' ? e.steps ?? 0 : 0), 0)
        return <Card key={day} role="region" aria-label={dayFormat.format(entries[0].end)} className="health-reference-card gap-0 rounded-3xl border border-border-button-default p-4">
          <h2 className="flex flex-wrap items-center justify-between gap-2 border-b border-separator-border pb-3 text-body-2-semibold text-text-primary">
            <span>{dayFormat.format(entries[0].end)}</span>
            {steps > 0 && <span className="flex items-center gap-1 text-caption-1-regular text-text-secondary"><Footprints size={16} className="text-foreground-icon-secondary" aria-hidden="true" />{steps.toLocaleString()} steps</span>}
          </h2>
          <div className="divide-y divide-separator-border">
            {entries.map((entry) => <div key={entry.id} data-journal-entry={entry.id}><Row entry={entry} onOpen={() => setOpenId(entry.id)} /></div>)}
          </div>
        </Card>
      })}
      {opened && <EntryDetail key={opened.id} entry={opened} previousWeight={previousWeights.get(opened.id)} native={native} onClose={() => setOpenId(null)} />}
      <div ref={sentinel} className="flex min-h-11 flex-col items-center gap-2">
        {journal.pageError && <p role="alert" className="text-body-regular">Could not load older entries: {journal.pageError}</p>}
        {journal.hasMore && <Button variant="outline" className="min-h-11" disabled={journal.paging} onClick={() => void journal.loadMore()}>
          {journal.paging ? 'Loading older entries...' : journal.pageError ? 'Retry older entries' : 'Load older entries'}
        </Button>}
        {!journal.loading && !journal.hasMore && journal.entries.length > 0 && <p className="text-body-2-regular text-text-secondary">That's everything so far</p>}
      </div>
    </section>
    </DirectionProvider>
  )
}
