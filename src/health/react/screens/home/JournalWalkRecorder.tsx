import { useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { haptics } from '../../../core/haptics'
import { sounds } from '../../../core/sounds'
import { routeSvgPath } from '../../../data/journal/mapPath'
import { useJournal } from '../../../data/journal/useJournal'
import type { JournalRoutePoint, LiveWalk } from '../../../data/journal/types'

const activities = [
  { id: 'walking', label: 'Walk' },
  { id: 'running', label: 'Run' },
  { id: 'biking', label: 'Bike ride' },
] as const

export function JournalWalkSettings() {
  const journal = useJournal()
  return <JournalWalkRecorder
    visible={journal.visible}
    walk={journal.walk}
    error={journal.walkError}
    notice={journal.walkNotice}
    automaticDetection={journal.automaticDetection}
    automaticDetectionError={journal.automaticDetectionError}
    automaticDetectionBusy={journal.automaticDetectionBusy}
    onStart={journal.startWalk}
    onStop={journal.stopWalk}
    onToggleAutomaticDetection={journal.toggleAutomaticDetection}
  />
}

function pace(distanceM: number, durationMs: number) {
  if (distanceM < 20 || durationMs <= 0) return '—'
  const total = Math.round(durationMs / 60_000 / (distanceM / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')} min/km`
}

function RouteSketch({ points, label }: { points: JournalRoutePoint[]; label: string }) {
  const path = routeSvgPath(points)
  if (!path) return null
  return (
    <svg aria-hidden="true" viewBox="0 0 100 48" className="h-12 w-full rounded-xl bg-background-secondary-default p-1">
      <path d={path} fill="none" stroke="var(--h-activity)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
      <title>{label}</title>
    </svg>
  )
}

export function JournalWalkRecorder({
  visible,
  walk,
  error,
  notice,
  automaticDetection,
  automaticDetectionError,
  automaticDetectionBusy,
  onStart,
  onStop,
  onToggleAutomaticDetection,
}: {
  visible: boolean
  walk: LiveWalk | null
  error: string
  notice: string
  automaticDetection: boolean
  automaticDetectionError: string
  automaticDetectionBusy: boolean
  onStart: (activity: 'walking' | 'running' | 'biking') => Promise<void>
  onStop: () => Promise<void>
  onToggleAutomaticDetection: () => Promise<void>
}) {
  const [activity, setActivity] = useState<'walking' | 'running' | 'biking'>('walking')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const elapsed = walk?.startedAt ? Date.now() - walk.startedAt : 0
  const distance = walk?.distanceM ?? 0
  const label = activities.find((item) => item.id === (walk?.activity ?? activity))?.label ?? 'Walk'

  async function act(action: () => Promise<void>) {
    setBusy(true)
    setActionError('')
    try {
      await action()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not update the walk.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Record a walk" className="rounded-3xl border border-border-button-default bg-background-primary-default p-4">
      <h2 className="text-headline-medium">Record a walk</h2>
      <p className="mt-1 text-body-2-regular text-text-secondary">
        Location is used only while recording. The route is stored on this device; Health Connect sharing is optional.
      </p>
      <div className="mt-4 rounded-2xl bg-background-secondary-default p-3">
        <h3 className="text-body-medium">Automatic activity detection</h3>
        <p className="mt-1 text-body-2-regular text-text-secondary">
          Detect walks, runs and bike rides lasting at least five minutes in the background. This uses Android activity recognition,
          not location; detected sessions stay on this device and do not include a route.
        </p>
        <Button
          variant={automaticDetection ? 'primary' : 'outline'}
          aria-pressed={automaticDetection}
          disabled={automaticDetectionBusy}
          className="mt-3 min-h-11 w-full"
          onClick={() => void onToggleAutomaticDetection()}
        >
          {automaticDetectionBusy ? 'Updating…' : automaticDetection ? 'Turn off automatic detection' : 'Turn on automatic detection'}
        </Button>
        {automaticDetectionError && <p role="alert" className="mt-2 text-body-2-regular text-text-error-primary">{automaticDetectionError}</p>}
      </div>
      {!walk?.active ? (
        <>
          <div className="mt-3 flex flex-wrap gap-2" aria-label="Activity type">
            {activities.map((item) => (
              <Button
                key={item.id}
                variant={activity === item.id ? 'primary' : 'outline'}
                aria-pressed={activity === item.id}
                sound={sounds.enabled()}
                onClick={() => setActivity(item.id)}
                className="min-h-11"
              >
                {item.label}
              </Button>
            ))}
          </div>
          <Button
            sound={sounds.enabled()}
            disabled={!visible || busy}
            className="mt-3 min-h-11 w-full"
            onClick={() => {
              haptics.tap()
              void act(() => onStart(activity))
            }}
          >
            {busy ? 'Starting…' : `Start ${label.toLowerCase()}`}
          </Button>
        </>
      ) : (
        <div className="mt-4 grid gap-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-body-medium">{label} in progress</p>
            <span className="rounded-full bg-background-secondary-default px-3 py-1 text-caption-1-semibold">Recording</span>
          </div>
          <RouteSketch points={walk.points ?? []} label={`${label} route so far`} />
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div><dt className="text-caption-1-regular text-text-secondary">Steps</dt><dd className="text-body-medium">{(walk.steps ?? 0).toLocaleString()}</dd></div>
            <div><dt className="text-caption-1-regular text-text-secondary">Distance</dt><dd className="text-body-medium">{(distance / 1000).toFixed(2)} km</dd></div>
            <div><dt className="text-caption-1-regular text-text-secondary">Pace</dt><dd className="text-body-medium">{pace(distance, elapsed)}</dd></div>
          </dl>
          <p className="text-caption-1-regular text-text-secondary">
            {Math.floor(elapsed / 3_600_000)}:{String(Math.floor(elapsed / 60_000) % 60).padStart(2, '0')}:{String(Math.floor(elapsed / 1000) % 60).padStart(2, '0')} elapsed
          </p>
          <Button
            variant="outline"
            sound={sounds.enabled()}
            disabled={busy}
            className="min-h-11"
            onClick={() => {
              haptics.tap()
              void act(onStop)
            }}
          >
            {busy ? 'Saving…' : 'Stop and save'}
          </Button>
        </div>
      )}
      {(error || actionError) && <p role="alert" className="mt-3 text-body-2-regular text-text-error-primary">{actionError || error}</p>}
      {notice && <p className="mt-2 text-caption-1-regular text-text-secondary">{notice}</p>}
      <p className="mt-2 text-caption-1-regular text-text-secondary">
        Opening the full map loads OpenFreeMap street tiles, which reveals the viewed area to the tile provider.
      </p>
    </section>
  )
}
