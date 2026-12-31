/**
 * My day / Today's activities card built with shadcn/ui (Card, Badge, Separator) and beUI (Button).
 * Keeps the "My day" review trigger and "Start walk" button accessible names.
 */
import { RiArrowDownSLine, RiArrowRightSLine, RiArrowUpSLine, RiMoonLine, RiRunLine, RiWalkLine } from '@remixicon/react'
import { useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { haptics } from '../../../core/haptics'
import { dayKey, prettify, time } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { fmtMinutes } from '../../../data/metrics'
import { useHealthUi } from '../../HealthUi'
import { WorkoutRow } from '../../kit/insights'
import { HSheet } from '../../ui'
import { stepsOn } from './homeData'

const DEFAULT_VISIBLE = 6

function fmtDurationBadge(minutes: number) {
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return `${h}:${String(m).padStart(2, '0')}`
}

export function OverviewQuick({ data }: { data: AppData }) {
  const { openSheet, setTab } = useHealthUi()
  const [review, setReview] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const today = dayKey(data.now)
  const sleep = data.sleep.find((night) => dayKey(night.end) === today)
  const sleepScore = data.insights?.sleep?.score
  const workouts = data.workouts.filter((workout) => dayKey(workout.startDate) === today)
  const steps = stepsOn(data, data.now, data.now)
  const minutes = workouts.reduce((total, workout) => total + workout.duration / 60, 0)
  const maxWorkouts = expanded ? workouts.length : Math.max(0, DEFAULT_VISIBLE - (sleep ? 1 : 0))
  const shownWorkouts = workouts.slice(0, maxWorkouts)
  const hiddenCount = workouts.length - shownWorkouts.length
  const canToggle = workouts.length + (sleep ? 1 : 0) > DEFAULT_VISIBLE
  const open = (tab: 'activity' | 'sleep') => {
    haptics.select()
    setReview(false)
    setTab(tab)
  }

  return (
    <Card aria-label="My day" className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-4">
      <CardHeader className="gap-1 px-4 pb-3">
        <CardTitle className="flex min-w-0 items-center">
          <Button
            variant="ghost"
            aria-label="My day: review today's activities"
            aria-haspopup="dialog"
            onClick={() => setReview(true)}
            className="h-auto min-h-8 gap-1 px-0 text-xs font-bold uppercase tracking-widest text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            My day
            <RiArrowRightSLine data-icon="inline-end" aria-hidden="true" className="text-text-secondary rtl:rotate-180" />
          </Button>
        </CardTitle>
        <CardAction>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => openSheet('walk')}
            className="rounded-full"
          >
            <RiWalkLine data-icon="inline-start" aria-hidden="true" />
            Start walk
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-2 px-4">
        {sleep && (
          <Button
            variant="ghost"
            onClick={() => open('sleep')}
            className="h-auto min-h-14 w-full justify-between gap-3 rounded-2xl bg-background-secondary-default px-3 py-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Badge className="tabular-nums h-8 min-w-18 justify-center rounded-lg px-2 text-xs font-bold text-white" style={{ backgroundColor: 'var(--health-sleep)' }}>
                <RiMoonLine data-icon="inline-start" aria-hidden="true" />
                {fmtDurationBadge(sleep.asleepMinutes)}
              </Badge>
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-xs font-bold uppercase tracking-wider text-text-primary">Sleep</span>
                <span className="truncate text-caption-1-regular text-text-secondary">
                  {sleepScore !== undefined ? `${sleepScore}% performance` : `${fmtMinutes(sleep.asleepMinutes)} asleep`}
                </span>
              </div>
            </div>
            <div className="tabular-nums flex shrink-0 flex-col text-end text-caption-2-regular text-text-secondary">
              <span>{time(sleep.start)}</span>
              <span>{time(sleep.end)}</span>
            </div>
          </Button>
        )}

        {shownWorkouts.map((session) => {
          const det = data.insights?.workouts.get(session.startDate)
          const mins = session.duration / 60
          const end = new Date(new Date(session.startDate).getTime() + session.duration * 1000)
          return (
            <Button
              key={`${session.startDate}-${session.workoutType}`}
              variant="ghost"
              onClick={() => open('activity')}
              className="h-auto min-h-14 w-full justify-between gap-3 rounded-2xl bg-background-secondary-default px-3 py-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Badge className="tabular-nums h-8 min-w-18 justify-center rounded-lg px-2 text-xs font-bold text-white" style={{ backgroundColor: 'var(--health-strain)' }}>
                  <RiRunLine data-icon="inline-start" aria-hidden="true" />
                  {fmtDurationBadge(mins)}
                </Badge>
                <div className="flex min-w-0 flex-col leading-tight">
                  <span className="truncate text-xs font-bold uppercase tracking-wider text-text-primary">
                    {prettify(session.workoutType)}
                  </span>
                  <span className="truncate text-caption-1-regular text-text-secondary">
                    {det ? `${Math.round(det.avg)} bpm avg` : fmtMinutes(mins)}
                  </span>
                </div>
              </div>
              <div className="tabular-nums flex shrink-0 flex-col text-end text-caption-2-regular text-text-secondary">
                <span>{time(session.startDate)}</span>
                <span>{time(end.toISOString())}</span>
              </div>
            </Button>
          )
        })}

        {!sleep && workouts.length === 0 && (
          <p className="rounded-xl bg-background-secondary-default px-3 py-2.5 text-caption-1-regular text-text-secondary">
            No sleep or workouts recorded today yet.
          </p>
        )}
      </CardContent>

      {canToggle && (
        <>
          <Separator className="my-3" />
          <CardFooter className="px-4">
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={expanded}
              onClick={() => setExpanded((v) => !v)}
              className="w-full"
            >
              {expanded ? (
                <>
                  Show less
                  <RiArrowUpSLine data-icon="inline-end" aria-hidden="true" />
                </>
              ) : (
                <>
                  Show {hiddenCount} more
                  <RiArrowDownSLine data-icon="inline-end" aria-hidden="true" />
                </>
              )}
            </Button>
          </CardFooter>
        </>
      )}

      {review && (
        <HSheet open onClose={() => setReview(false)} title="My day" className="ai-scope">
          <p className="text-body-2-regular text-text-secondary">
            {steps !== null ? `${Math.round(steps).toLocaleString()} steps` : 'No steps recorded'}
            {workouts.length > 0 && ` · ${fmtMinutes(minutes)} of workouts`}
          </p>
          <ul aria-label="Today's activities" className="my-3 divide-y divide-separator-border">
            {sleep && (
              <li>
                <Button variant="ghost" onClick={() => open('sleep')} className="h-auto min-h-16 w-full justify-start gap-3 rounded-xl px-0 py-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                  <span className="health-reference-badge flex size-11 shrink-0 items-center justify-center rounded-full">
                    <RiMoonLine aria-hidden="true" className="size-5 text-text-primary" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-body-2-semibold text-text-primary">Sleep</span>
                    <span className="block text-caption-1-regular text-text-secondary">{fmtMinutes(sleep.asleepMinutes)} asleep</span>
                  </span>
                  <span className="shrink-0 text-end text-caption-2-regular text-text-secondary">
                    <span className="block">{time(sleep.start)}</span>
                    <span className="block">{time(sleep.end)}</span>
                  </span>
                  <RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />
                </Button>
              </li>
            )}
            {workouts.map((session) => (
              <WorkoutRow key={`${session.startDate}-${session.workoutType}`} w={session} det={data.insights?.workouts.get(session.startDate)} />
            ))}
          </ul>
          {!sleep && workouts.length === 0 && (
            <p className="mb-4 text-body-2-regular text-text-secondary">No sleep or workouts recorded today.</p>
          )}
          <Button variant="secondary" onClick={() => open('activity')} className="min-h-11 w-full px-2 text-body-2-semibold outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            View Activity
          </Button>
        </HSheet>
      )}
    </Card>
  )
}
