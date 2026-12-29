import { RiArrowRightSLine, RiMoonLine, RiRunLine, RiWalkLine } from '@remixicon/react'
import { useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { haptics } from '../../../core/haptics'
import { dayKey, prettify, time } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { fmtMinutes } from '../../../data/metrics'
import { useHealthUi } from '../../HealthUi'
import { WorkoutRow } from '../../kit/insights'
import { HSheet } from '../../ui'
import { stepsOn } from './homeData'

export function OverviewQuick({ data }: { data: AppData }) {
  const { openSheet, setTab } = useHealthUi()
  const [review, setReview] = useState(false)
  const today = dayKey(data.now)
  const sleep = data.sleep.find((night) => dayKey(night.end) === today)
  const workouts = data.workouts.filter((workout) => dayKey(workout.startDate) === today)
  const steps = stepsOn(data, data.now, data.now)
  const minutes = workouts.reduce((total, workout) => total + workout.duration / 60, 0)
  const activity = workouts.length === 1 ? prettify(workouts[0].workoutType) : `${workouts.length} workouts`
  const open = (tab: 'activity' | 'sleep') => {
    haptics.select()
    setReview(false)
    setTab(tab)
  }

  return (
    <section aria-label="My day" className="flex min-h-14 items-center gap-2 px-1 pb-1">
      <Button variant="ghost" aria-label="My day: review today's activities" aria-haspopup="dialog" onClick={() => setReview(true)}
        className="h-auto min-h-12 min-w-0 flex-1 justify-start gap-3 whitespace-normal rounded-xl px-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
        <RiRunLine aria-hidden="true" className="size-5 shrink-0 text-text-secondary" />
        <span className="flex min-w-0 flex-col">
          <span className="flex items-center gap-1 text-body-2-medium text-text-primary">My day<RiArrowRightSLine aria-hidden="true" className="size-4 rtl:rotate-180" /></span>
          <span className="text-caption-1-regular text-text-secondary">{workouts.length ? `${activity} · ${fmtMinutes(minutes)}` : 'View activity'}</span>
        </span>
      </Button>
      <Button variant="secondary" onClick={() => openSheet('walk')} className="min-h-11 gap-1 rounded-full border-border-button-default bg-background-primary-default px-3 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
        <RiWalkLine aria-hidden="true" className="size-4" />Start walk
      </Button>
      {review && <HSheet open onClose={() => setReview(false)} title="My day" className="ai-scope">
        <p className="text-body-2-regular text-text-secondary">{steps !== null ? `${Math.round(steps).toLocaleString()} steps` : 'No steps recorded'}{workouts.length > 0 && ` · ${fmtMinutes(minutes)} of workouts`}</p>
        <ul aria-label="Today's activities" className="my-3 divide-y divide-separator-border">
          {sleep && (
            <li>
              <Button variant="ghost" onClick={() => open('sleep')} className="h-auto min-h-16 w-full justify-start gap-3 rounded-xl px-0 py-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <span className="health-reference-badge flex size-11 shrink-0 items-center justify-center rounded-full"><RiMoonLine aria-hidden="true" className="size-5 text-text-primary" /></span>
                <span className="min-w-0 flex-1"><span className="block text-body-2-semibold text-text-primary">Sleep</span><span className="block text-caption-1-regular text-text-secondary">{fmtMinutes(sleep.asleepMinutes)} asleep</span></span>
                <span className="shrink-0 text-end text-caption-2-regular text-text-secondary"><span className="block">{time(sleep.start)}</span><span className="block">{time(sleep.end)}</span></span>
                <RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />
              </Button>
            </li>
          )}
          {workouts.map((session) => (
            <WorkoutRow key={`${session.startDate}-${session.workoutType}`} w={session} det={data.insights?.workouts.get(session.startDate)} />
          ))}
        </ul>
        {!sleep && workouts.length === 0 && <p className="mb-4 text-body-2-regular text-text-secondary">No sleep or workouts recorded today.</p>}
        <Button variant="secondary" onClick={() => open('activity')} className="min-h-11 w-full px-2 text-body-2-semibold outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">View Activity</Button>
      </HSheet>}
    </section>
  )
}
