import type { Workout } from '@capgo/capacitor-health'
import { RiArrowRightSLine, RiDropLine, RiExpandDiagonalLine, RiFootprintLine, RiMoonLine, RiPulseLine, RiRestaurantLine, RiRidingLine, RiRunLine } from '@remixicon/react'
import { useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { ClickBurst } from '@/components/motion/click-burst'
import { Card } from '@/components/ui/card'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { dayKey, prettify, time } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { fmtMinutes } from '../../../data/metrics'
import { WATER_STEP, addWater } from '../../../data/water'
import { useHealthUi } from '../../HealthUi'
import { WorkoutRow } from '../../kit/insights'
import { HSheet } from '../../ui'

function Shortcut({ label, icon: Icon, run, burst = false }: { label: string; icon: typeof RiMoonLine; run: () => void; burst?: boolean }) {
  const button = (
    <Button variant="ghost" onClick={() => { haptics.select(); run() }} className="h-auto min-h-11 w-full gap-2 rounded-full bg-background-secondary-default px-2 py-3 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className="text-caption-1-medium text-text-primary">{label}</span>
    </Button>
  )
  return <li>{burst ? <ClickBurst colors={['var(--health-sleep)', 'var(--health-recovery)', 'var(--health-strain)']} count={10} spread={30}>{button}</ClickBurst> : button}</li>
}

export function OverviewQuick({ data }: { data: AppData }) {
  const { openSheet, setTab } = useHealthUi()
  const [detail, setDetail] = useState<Workout | 'review' | null>(null)
  const today = dayKey(data.now)
  const sleep = data.sleep.find((night) => dayKey(night.end) === today)
  const workouts = data.workouts.filter((workout) => dayKey(workout.startDate) === today)
  const steps = data.byId.get('steps')?.today
  const minutes = workouts.reduce((total, workout) => total + workout.duration / 60, 0)
  const workout = typeof detail === 'object' ? detail : null
  const openActivity = () => { haptics.select(); setTab('activity') }

  return (
    <section aria-label="Quick actions" className="mt-8 flex flex-col gap-3">
      <h2 className="text-title-3-semibold text-text-primary">My day</h2>
      <Card className="health-reference-card gap-0 rounded-3xl border border-border-button-default p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h3 className="text-body-semibold text-text-primary">Today&apos;s activities</h3>
            <p className="text-caption-1-regular text-text-secondary">{workouts.length ? `${workouts.length} ${workouts.length === 1 ? 'workout' : 'workouts'} · ${fmtMinutes(minutes)}` : 'Your sleep and recorded workouts'}</p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Review today's activities" onClick={() => setDetail('review')} className="shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"><RiExpandDiagonalLine aria-hidden="true" className="size-4" /></Button>
        </div>
        <ul aria-label="Today's activities" className="my-3 divide-y divide-separator-border">
          {sleep && (
            <li>
              <Button variant="ghost" onClick={() => setTab('sleep')} className="h-auto min-h-16 w-full justify-start gap-3 rounded-xl px-0 py-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <span className="health-reference-badge flex size-11 shrink-0 items-center justify-center rounded-full"><RiMoonLine aria-hidden="true" className="size-5 text-text-primary" /></span>
                <span className="min-w-0 flex-1"><span className="block text-body-2-semibold text-text-primary">Sleep</span><span className="block text-caption-1-regular text-text-secondary">{fmtMinutes(sleep.asleepMinutes)} asleep</span></span>
                <span className="shrink-0 text-end text-caption-2-regular text-text-secondary"><span className="block">{time(sleep.start)}</span><span className="block">{time(sleep.end)}</span></span>
                <RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />
              </Button>
            </li>
          )}
          {workouts.map((session) => {
            const type = session.workoutType.toLowerCase()
            const Icon = type.includes('cycl') ? RiRidingLine : type.includes('run') ? RiRunLine : RiPulseLine
            return (
              <li key={`${session.startDate}-${session.workoutType}`}>
                <Button variant="ghost" onClick={() => setDetail(session)} className="h-auto min-h-16 w-full justify-start gap-3 rounded-xl px-0 py-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                  <span className="health-reference-badge flex size-11 shrink-0 items-center justify-center rounded-full"><Icon aria-hidden="true" className="size-5 text-text-primary" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-body-2-semibold text-text-primary">{prettify(session.workoutType)}</span><span className="block text-caption-1-regular text-text-secondary">{fmtMinutes(session.duration / 60)}</span></span>
                  <span className="shrink-0 text-end text-caption-2-regular text-text-secondary"><span className="block">{time(session.startDate)}</span><span className="block">{time(session.endDate)}</span></span>
                  <RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />
                </Button>
              </li>
            )
          })}
        </ul>
        {!sleep && workouts.length === 0 && <p className="mb-4 text-body-2-regular text-text-secondary">No sleep or workouts recorded today.</p>}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={openActivity} className="min-h-11 px-2 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"><span className="text-caption-1-semibold">View Activity</span></Button>
          <Button variant="secondary" onClick={() => openSheet('walk')} className="min-h-11 px-2 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"><span className="text-caption-1-semibold">Start Walk</span></Button>
        </div>
      </Card>
      <ul aria-label="Quick logging" className="grid grid-cols-2 gap-2">
        <Shortcut label="Walk" icon={RiFootprintLine} run={() => setTab('activity')} />
        <Shortcut label="Water" icon={RiDropLine} burst run={() => { addWater(new Date(), WATER_STEP); haptics.success(); requestRefresh() }} />
        <Shortcut label="Meal" icon={RiRestaurantLine} run={() => openSheet('food', { mode: 'search' })} />
        <Shortcut label="Wind down" icon={RiMoonLine} run={() => openSheet('breathing')} />
      </ul>
      <HSheet open={detail !== null} onClose={() => setDetail(null)} title={workout ? prettify(workout.workoutType) : 'My day'}>
        {workout ? (
          <ul aria-label="Recorded workout"><WorkoutRow w={workout} det={data.insights?.workouts.get(workout.startDate)} /></ul>
        ) : detail === 'review' ? (
          <div className="flex flex-col gap-4">
            <p className="text-body-regular text-text-secondary">{data.now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            <dl className="grid grid-cols-2 gap-4 text-body-2-regular text-text-secondary">
              <div><dt>Sleep</dt><dd className="text-body-semibold text-text-primary">{sleep ? fmtMinutes(sleep.asleepMinutes) : 'Not recorded'}</dd></div>
              <div><dt>Steps</dt><dd className="text-body-semibold text-text-primary">{steps !== undefined ? Math.round(steps).toLocaleString() : 'Not recorded'}</dd></div>
              <div><dt>Workouts</dt><dd className="text-body-semibold text-text-primary">{workouts.length}</dd></div>
              <div><dt>Workout duration</dt><dd className="text-body-semibold text-text-primary">{fmtMinutes(minutes)}</dd></div>
            </dl>
            <p className="text-caption-1-regular text-text-secondary">From your connected health records. Start Walk opens the existing live-walk tracker; it does not invent a workout record.</p>
          </div>
        ) : null}
      </HSheet>
    </section>
  )
}
