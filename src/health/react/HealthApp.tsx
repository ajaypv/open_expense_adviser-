/**
 * The Health side of the app. Phase 0: a header with the Money/Health switch, the connect step, and a first Home that reads live
 * Health Connect data (or demo data with `?demo` while developing). It is loaded on demand, so the Money side does not carry it.
 */
import { Card } from '@heroui/react/card'
import { Meter } from '@heroui/react/meter'
import { useEffect, type ReactNode } from 'react'
import { useToday } from '../../data/useToday'
import { greetingFor } from '../../ui/HomeHeader'
import { ModeSwitchButton } from '../../ui/ScreenBar'
import { stepGoal } from '../data/walking'
import { fmtMinutes } from '../data/metrics'
import { SLEEP_TARGET } from '../data/insights'
import type { AppData } from '../data/health'
import { HealthIcon } from '../ui/HealthIcon'
import type { IconName } from '../ui/icons'
import { HealthProvider, useHealth } from './HealthProvider'

interface Props {
  /** Releases the launch splash, as the Money side does once it has something to show. */
  onReady?: () => void
}

export default function HealthApp({ onReady }: Props) {
  return (
    <HealthProvider>
      <HealthShell onReady={onReady} />
    </HealthProvider>
  )
}

function HealthShell({ onReady }: Props) {
  const health = useHealth()
  const today = useToday()
  useEffect(() => {
    if (health.status !== 'starting') onReady?.()
  }, [health.status, onReady])
  useEffect(() => {
    document.title = 'Health - Expense Tracker'
  }, [])

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]">
      <header className="flex items-center justify-between gap-3 pt-3">
        <div className="min-w-0">
          <h1 className="type-greeting truncate">{greetingFor(today)}</h1>
          <p className="truncate text-sm text-ink-2">{health.message || 'Health'}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {health.status === 'ready' || health.status === 'syncing' ? (
            <button
              type="button"
              onClick={() => void health.refresh()}
              aria-label="Refresh"
              disabled={health.status === 'syncing'}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] active:opacity-70 disabled:opacity-50 [@media(hover:hover)]:hover:bg-surface-2"
            >
              <HealthIcon name="refresh" size={20} />
            </button>
          ) : null}
          <ModeSwitchButton />
        </div>
      </header>
      <main className="mt-4 flex flex-1 flex-col gap-3">
        <Body />
      </main>
    </div>
  )
}

function Body() {
  const health = useHealth()
  if (health.status === 'starting') return <Skeleton />
  if (health.status === 'unavailable') {
    return <Notice title="Health Connect is not available" text={health.message} />
  }
  if (health.status === 'needs-access') {
    return (
      <Notice
        title="Connect Health Connect"
        text="Allow the app to read your steps, heart rate, sleep and workouts. Everything stays on this phone."
        action={
          <button
            type="button"
            onClick={() => void health.connect()}
            className="min-h-11 rounded-full bg-accent px-5 font-semibold text-accent-fg active:opacity-80"
          >
            Connect
          </button>
        }
      />
    )
  }
  if (health.status === 'error' && !health.data) {
    return (
      <Notice
        title="Could not read your health data"
        text={health.message}
        action={
          <button type="button" onClick={() => void health.refresh()} className="min-h-11 rounded-full bg-surface-2 px-5 font-semibold text-ink active:opacity-80">
            Try again
          </button>
        }
      />
    )
  }
  if (!health.data) return <Skeleton />
  return <TodayCards data={health.data} />
}

function Notice({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <Card>
      <Card.Content className="flex flex-col items-start gap-3 p-5">
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        <p className="text-ink-2">{text}</p>
        {action}
      </Card.Content>
    </Card>
  )
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your health data" className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-28 animate-pulse rounded-2xl bg-surface-2" />
      ))}
    </div>
  )
}

function TodayCards({ data }: { data: AppData }) {
  const steps = data.byId.get('steps')?.today ?? null
  const goal = stepGoal()
  const lastNight = data.sleep[0]
  const resting = data.byId.get('restingHeartRate')
  const heart = data.byId.get('heartRate')
  const distance = data.byId.get('distance')?.today ?? null
  const kcal = data.byId.get('calories')?.today ?? null

  return (
    <>
      <MeterCard icon="steps" label="Steps today" value={steps === null ? '–' : Math.round(steps).toLocaleString()} suffix={`of ${goal.toLocaleString()}`} fraction={steps === null ? 0 : steps / goal} />
      <MeterCard
        icon="moon"
        label="Last night's sleep"
        value={lastNight ? fmtMinutes(lastNight.asleepMinutes) : '–'}
        suffix={`of ${fmtMinutes(SLEEP_TARGET)}`}
        fraction={lastNight ? lastNight.asleepMinutes / SLEEP_TARGET : 0}
      />
      <div className="grid grid-cols-2 gap-3">
        <StatCard icon="pulse" label="Resting heart rate" value={resting?.latest ? `${Math.round(resting.latest.value)} bpm` : '–'} />
        <StatCard icon="heart" label="Heart rate" value={heart?.latest ? `${Math.round(heart.latest.value)} bpm` : '–'} />
        <StatCard icon="activity" label="Distance today" value={distance === null ? '–' : `${(distance / 1000).toFixed(1)} km`} />
        <StatCard icon="flame" label="Active calories" value={kcal === null ? '–' : `${Math.round(kcal).toLocaleString()} kcal`} />
      </div>
    </>
  )
}

function MeterCard({ icon, label, value, suffix, fraction }: { icon: IconName; label: string; value: string; suffix: string; fraction: number }) {
  const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100)
  return (
    <Card>
      <Card.Content className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2 text-ink-2">
          <HealthIcon name={icon} size={18} />
          <span className="text-sm font-medium">{label}</span>
        </div>
        <p className="flex items-baseline gap-2">
          <span className="type-greeting tabular-nums">{value}</span>
          <span className="text-ink-2">{suffix}</span>
        </p>
        <Meter aria-label={label} value={pct} minValue={0} maxValue={100} className="w-full">
          <Meter.Track>
            <Meter.Fill />
          </Meter.Track>
        </Meter>
      </Card.Content>
    </Card>
  )
}

function StatCard({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <Card>
      <Card.Content className="flex flex-col gap-1.5 p-4">
        <div className="flex items-center gap-2 text-ink-2">
          <HealthIcon name={icon} size={18} />
          <span className="text-sm font-medium">{label}</span>
        </div>
        <p className="text-lg font-semibold tabular-nums text-ink">{value}</p>
      </Card.Content>
    </Card>
  )
}
