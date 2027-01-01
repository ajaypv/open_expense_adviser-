/**
 * My day / Today's activities card built with shadcn/ui (Card, Badge, Separator) and beUI (Button).
 * Keeps the "My day" review trigger and "Start walk" button accessible names.
 */
import {
  RiArrowDownSLine,
  RiAddLine,
  RiArrowUpSLine,
  RiBikeLine,
  RiCloseLine,
  RiContractLine,
  RiExpandDiagonalLine,
  RiFlashlightLine,
  RiHeartPulseLine,
  RiMentalHealthLine,
  RiMoonLine,
  RiRunLine,
  RiTimerLine,
  RiWalkLine,
} from '@remixicon/react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { useClockFormat } from '../../../core/clockFormat'
import { haptics } from '../../../core/haptics'
import { dayKey, prettify, time } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { fmtMinutes } from '../../../data/metrics'
import { useHealthUi } from '../../HealthUi'
import { stepGoal } from '../../../data/walking'
import { stepsOn } from './homeData'

const DEFAULT_VISIBLE = 5

function fmtDurationBadge(minutes: number) {
  const total = Math.max(1, Math.round(minutes))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

function workoutMeta(workoutType: string): { Icon: typeof RiRunLine; bg: string } {
  const t = workoutType.toLowerCase()
  if (t.includes('walk') || t.includes('hik')) return { Icon: RiWalkLine, bg: '#3B82F6' }
  if (t.includes('cycl') || t.includes('bike') || t.includes('spin')) return { Icon: RiBikeLine, bg: '#3B82F6' }
  if (t.includes('stretch') || t.includes('yoga') || t.includes('pilates') || t.includes('mobil') || t.includes('mind') || t.includes('breath') || t.includes('medit')) {
    return { Icon: RiMentalHealthLine, bg: '#7C3AED' }
  }
  if (t.includes('strength') || t.includes('weight') || t.includes('push') || t.includes('pull') || t.includes('squat') || t.includes('gym') || t.includes('core') || t.includes('lift') || t.includes('calisthen')) {
    return { Icon: RiFlashlightLine, bg: '#10B981' }
  }
  if (t.includes('run') || t.includes('jog') || t.includes('sprint')) return { Icon: RiRunLine, bg: '#3B82F6' }
  return { Icon: RiHeartPulseLine, bg: '#0EA5E9' }
}

export function OverviewQuick({ data }: { data: AppData }) {
  useClockFormat()
  const reduce = useReducedMotion() ?? false
  const { openSheet, setTab } = useHealthUi()
  const [review, setReview] = useState(false)
  const [fullScreen, setFullScreen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [dayFilter, setDayFilter] = useState<'all' | 'workouts' | 'sleep'>('all')
  const today = dayKey(data.now)
  const sleep = data.sleep.find((night) => dayKey(night.end) === today)
  const sleepScore = data.insights?.sleep?.score
  const workouts = data.workouts
    .filter((workout) => dayKey(workout.startDate) === today)
    .slice()
    .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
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
    <section aria-label="My day" className="mb-3 space-y-2.5">
      {/* Section Header: Bold "My Day" + Circular "+" quick-add button */}
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-title-3-semibold text-text-primary">My Day</h2>
        <button
          type="button"
          aria-label="Quick add activity"
          onClick={() => {
            haptics.select()
            openSheet('walk')
          }}
          className="flex size-9 items-center justify-center rounded-full bg-text-primary text-bg shadow-sm transition active:scale-95"
        >
          <RiAddLine aria-hidden="true" className="size-5" />
        </button>
      </div>

      {/* TODAY'S ACTIVITIES card */}
      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
        <CardHeader className="gap-1 px-4 pb-3">
          <CardTitle className="text-xs font-bold uppercase tracking-widest text-text-primary">
            Today&apos;s activities
          </CardTitle>
          <CardAction>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Expand My Day"
              onClick={() => {
                setReview(true)
                setFullScreen(true)
              }}
              className="size-8 rounded-full text-text-secondary"
            >
              <RiExpandDiagonalLine aria-hidden="true" className="size-4" />
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-2 px-4">
          {sleep && (
            <Button
              variant="ghost"
              onClick={() => open('sleep')}
              className="h-auto min-h-14 w-full justify-between gap-2.5 rounded-2xl bg-background-secondary-default px-3 py-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Badge
                  className="tabular-nums h-8 min-w-19 justify-center gap-1 rounded-lg px-2 text-xs font-bold text-white"
                  style={{ backgroundColor: '#4F46E5' }}
                >
                  <RiMoonLine data-icon="inline-start" aria-hidden="true" className="size-3.5" />
                  {fmtDurationBadge(sleep.asleepMinutes)}
                </Badge>
                <div className="flex min-w-0 flex-col leading-tight">
                  <span className="truncate text-xs font-bold uppercase tracking-wider text-text-primary">Sleep</span>
                  <span className="truncate text-caption-1-regular text-text-secondary">
                    {sleepScore !== undefined ? `${sleepScore}% performance` : `${fmtMinutes(sleep.asleepMinutes)} asleep`}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-caption-2-regular text-text-secondary">
                <div className="flex flex-col items-end leading-tight tabular-nums">
                  <span>{time(sleep.start)}</span>
                  <span>{time(sleep.end)}</span>
                </div>
                <div className="flex flex-col items-center gap-[1px]" aria-hidden="true">
                  <span className="size-1 rounded-full bg-white/90" />
                  <span className="h-5 w-[2px] rounded-full bg-[#4F46E5]" />
                  <span className="size-1 rounded-full bg-white/90" />
                </div>
              </div>
            </Button>
          )}

          {shownWorkouts.map((session) => {
            const det = data.insights?.workouts.get(session.startDate)
            const mins = session.duration / 60
            const end = new Date(new Date(session.startDate).getTime() + session.duration * 1000)
            const { Icon, bg } = workoutMeta(session.workoutType)
            return (
              <Button
                key={`${session.startDate}-${session.workoutType}`}
                variant="ghost"
                onClick={() => open('activity')}
                className="h-auto min-h-14 w-full justify-between gap-2.5 rounded-2xl bg-background-secondary-default px-3 py-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Badge
                    className="tabular-nums h-8 min-w-19 justify-center gap-1 rounded-lg px-2 text-xs font-bold text-white"
                    style={{ backgroundColor: bg }}
                  >
                    <Icon data-icon="inline-start" aria-hidden="true" className="size-3.5" />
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
                <div className="flex shrink-0 items-center gap-2 text-caption-2-regular text-text-secondary">
                  <div className="flex flex-col items-end leading-tight tabular-nums">
                    <span>{time(session.startDate)}</span>
                    <span>{time(end.toISOString())}</span>
                  </div>
                  <div className="flex flex-col items-center gap-[1px]" aria-hidden="true">
                    <span className="size-1 rounded-full bg-white/90" />
                    <span className="h-5 w-[2px] rounded-full" style={{ backgroundColor: bg }} />
                    <span className="size-1 rounded-full bg-white/90" />
                  </div>
                </div>
              </Button>
            )
          })}

          {!sleep && workouts.length === 0 && (
            <p className="rounded-xl bg-background-secondary-default px-3 py-2.5 text-caption-1-regular text-text-secondary">
              No sleep or workouts recorded today yet.
            </p>
          )}

          {/* Side-by-side reference action buttons */}
          <div className="mt-1 grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => open('activity')}
              className="h-10 rounded-xl text-[11px] font-bold uppercase tracking-wider"
            >
              <RiAddLine data-icon="inline-start" aria-hidden="true" className="size-4" />
              Add activity
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openSheet('walk')}
              className="h-10 rounded-xl text-[11px] font-bold uppercase tracking-wider"
            >
              <RiTimerLine data-icon="inline-start" aria-hidden="true" className="size-4" />
              Start walk
            </Button>
          </div>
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
                    Show {hiddenCount} more {hiddenCount === 1 ? 'activity' : 'activities'}
                    <RiArrowDownSLine data-icon="inline-end" aria-hidden="true" />
                  </>
                )}
              </Button>
            </CardFooter>
          </>
        )}

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {review && (
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="My day"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className={`fixed inset-0 z-[100] flex justify-center bg-black/65 backdrop-blur-[4px] ${fullScreen ? 'items-stretch' : 'items-end'}`}
                onClick={() => { setReview(false); setFullScreen(false) }}
              >
                <motion.div
                  initial={reduce ? { opacity: 0 } : { y: 36, opacity: 0 }}
                  animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { y: 36, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={(e) => e.stopPropagation()}
                  className={`health-overview ai-scope flex w-full max-w-xl flex-col bg-bg text-ink shadow-2xl ${
                    fullScreen
                      ? 'h-dvh px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]'
                      : 'max-h-[84dvh] rounded-t-[28px] border-t border-line px-5 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]'
                  }`}
                >
                  {!fullScreen && (
                    <div aria-hidden="true" className="mx-auto mb-3 h-1 w-9 shrink-0 rounded-full bg-ink/25" />
                  )}
                  <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
                    <div className="flex flex-col leading-tight">
                      <span className="text-body-semibold font-bold text-text-primary">My day</span>
                      <span className="tabular-nums text-caption-2-regular text-text-secondary">
                        {steps !== null ? `${Math.round(steps).toLocaleString()} steps` : 'No steps recorded'}
                        {workouts.length > 0 ? ` · ${workouts.length} ${workouts.length === 1 ? 'workout' : 'workouts'} · ${fmtMinutes(minutes)}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={fullScreen ? 'Exit full screen' : 'Full screen'}
                        onClick={() => {
                          haptics.tap()
                          setFullScreen((v) => !v)
                        }}
                        className="flex size-9 items-center justify-center rounded-full bg-background-secondary-default text-text-primary transition active:scale-95"
                      >
                        {fullScreen ? <RiContractLine aria-hidden="true" className="size-4.5" /> : <RiExpandDiagonalLine aria-hidden="true" className="size-4.5" />}
                      </button>
                      <button
                        type="button"
                        aria-label="Close"
                        onClick={() => { setReview(false); setFullScreen(false) }}
                        className="flex size-9 items-center justify-center rounded-full bg-background-secondary-default text-text-primary transition active:scale-95"
                      >
                        <RiCloseLine aria-hidden="true" className="size-5" />
                      </button>
                    </div>
                  </div>

                  {/* Clean 3-stat summary strip (no nested double-box) */}
                  <div className="mb-3.5 flex shrink-0 flex-col gap-3">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-2xl border border-line/70 bg-surface/75 px-3 py-3">
                        <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-text-secondary">Sleep</span>
                        <span className="tabular-nums mt-1 block text-body-semibold font-bold text-[#818CF8]">
                          {sleep ? fmtDurationBadge(sleep.asleepMinutes) : '–'}
                        </span>
                        {sleepScore !== undefined && (
                          <span className="tabular-nums text-[10.5px] text-text-secondary">{sleepScore}% perf</span>
                        )}
                      </div>
                      <div className="rounded-2xl border border-line/70 bg-surface/75 px-3 py-3">
                        <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-text-secondary">Workouts</span>
                        <span className="tabular-nums mt-1 block text-body-semibold font-bold text-[#10B981]">
                          {workouts.length > 0 ? fmtDurationBadge(minutes) : '0m'}
                        </span>
                        <span className="tabular-nums text-[10.5px] text-text-secondary">
                          {workouts.length} {workouts.length === 1 ? 'session' : 'sessions'}
                        </span>
                      </div>
                      <div className="rounded-2xl border border-line/70 bg-surface/75 px-3 py-3">
                        <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-text-secondary">Steps</span>
                        <span className="tabular-nums mt-1 block text-body-semibold font-bold text-[#38BDF8]">
                          {steps !== null ? Math.round(steps).toLocaleString() : '–'}
                        </span>
                        <span className="tabular-nums text-[10.5px] text-text-secondary">
                          /{stepGoal().toLocaleString()}
                        </span>
                      </div>
                    </div>
                    {steps !== null && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/12">
                        <div
                          className="h-full rounded-full bg-[#38BDF8] transition-all"
                          style={{ width: `${Math.min(100, Math.round((steps / Math.max(1, stepGoal())) * 100))}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Filter pills */}
                  {(sleep || workouts.length > 0) && (
                    <div role="tablist" aria-label="Filter day timeline" className="mb-3.5 grid shrink-0 grid-cols-3 gap-1 rounded-full bg-background-secondary-default p-1 ring-1 ring-inset ring-line/60">
                      {([
                        { id: 'all', label: `All (${(sleep ? 1 : 0) + workouts.length})` },
                        { id: 'workouts', label: `Workouts (${workouts.length})` },
                        { id: 'sleep', label: `Sleep (${sleep ? 1 : 0})` },
                      ] as const).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          role="tab"
                          aria-selected={dayFilter === f.id}
                          onClick={() => {
                            haptics.tap()
                            setDayFilter(f.id)
                          }}
                          className={`tabular-nums h-8 rounded-full text-[11px] font-semibold transition ${
                            dayFilter === f.id ? 'bg-surface text-text-primary shadow-sm ring-1 ring-line/70' : 'text-text-secondary'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* WHOOP-style TODAY'S ACTIVITIES rows (duration badge + right-aligned start/end + • | • bar) */}
                  <div className="relative flex flex-1 flex-col gap-2 overflow-y-auto pb-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {(() => {
                      const timelineItems = [
                        ...(sleep && (dayFilter === 'all' || dayFilter === 'sleep')
                          ? [{ kind: 'sleep' as const, key: 'sleep', startIso: sleep.start, endIso: sleep.end, mins: sleep.asleepMinutes }]
                          : []),
                        ...((dayFilter === 'all' || dayFilter === 'workouts')
                          ? workouts.map((session) => ({
                              kind: 'workout' as const,
                              key: `${session.startDate}-${session.workoutType}`,
                              session,
                              startIso: session.startDate,
                              endIso: new Date(new Date(session.startDate).getTime() + session.duration * 1000).toISOString(),
                              mins: session.duration / 60,
                            }))
                          : []),
                      ]

                      if (timelineItems.length === 0) {
                        return (
                          <p className="rounded-2xl border border-dashed border-line bg-surface/40 px-4 py-6 text-center text-body-2-regular text-text-secondary">
                            No {dayFilter === 'all' ? 'activities' : dayFilter} recorded today.
                          </p>
                        )
                      }

                      return timelineItems.map((item) => {
                        if (item.kind === 'sleep') {
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => { setFullScreen(false); open('sleep') }}
                              className="flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border border-line/65 bg-surface/80 px-3.5 py-3 text-start transition active:scale-[0.99]"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <Badge
                                  className="tabular-nums h-9 min-w-[76px] justify-center gap-1 rounded-xl px-2.5 text-xs font-bold text-white"
                                  style={{ backgroundColor: '#4F46E5' }}
                                >
                                  <RiMoonLine data-icon="inline-start" aria-hidden="true" className="size-3.5" />
                                  {fmtDurationBadge(item.mins)}
                                </Badge>
                                <div className="flex min-w-0 flex-col leading-tight">
                                  <span className="truncate text-[12px] font-bold uppercase tracking-[0.08em] text-text-primary">Sleep</span>
                                  <span className="mt-0.5 truncate text-[11px] text-text-secondary">
                                    {sleepScore !== undefined ? `${sleepScore}% performance` : `${fmtMinutes(item.mins)} asleep`}
                                  </span>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2 text-[10.5px] text-text-secondary">
                                <div className="flex flex-col items-end leading-tight tabular-nums">
                                  <span>{time(item.startIso)}</span>
                                  <span>{time(item.endIso)}</span>
                                </div>
                                <div className="flex flex-col items-center gap-[1px]" aria-hidden="true">
                                  <span className="size-1 rounded-full bg-white/90" />
                                  <span className="h-5 w-[2px] rounded-full bg-[#4F46E5]" />
                                  <span className="size-1 rounded-full bg-white/90" />
                                </div>
                              </div>
                            </button>
                          )
                        }

                        const det = data.insights?.workouts.get(item.session.startDate)
                        const { Icon, bg } = workoutMeta(item.session.workoutType)
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => { setFullScreen(false); open('activity') }}
                            className="flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border border-line/65 bg-surface/80 px-3.5 py-3 text-start transition active:scale-[0.99]"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <Badge
                                className="tabular-nums h-9 min-w-[76px] justify-center gap-1 rounded-xl px-2.5 text-xs font-bold text-white"
                                style={{ backgroundColor: bg }}
                              >
                                <Icon data-icon="inline-start" aria-hidden="true" className="size-3.5" />
                                {fmtDurationBadge(item.mins)}
                              </Badge>
                              <div className="flex min-w-0 flex-col leading-tight">
                                <span className="truncate text-[12px] font-bold uppercase tracking-[0.08em] text-text-primary">
                                  {prettify(item.session.workoutType)}
                                </span>
                                <span className="mt-0.5 truncate text-[11px] text-text-secondary">
                                  {det ? `${Math.round(det.avg)} bpm avg` : fmtMinutes(item.mins)}
                                </span>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2 text-[10.5px] text-text-secondary">
                              <div className="flex flex-col items-end leading-tight tabular-nums">
                                <span>{time(item.startIso)}</span>
                                <span>{time(item.endIso)}</span>
                              </div>
                              <div className="flex flex-col items-center gap-[1px]" aria-hidden="true">
                                <span className="size-1 rounded-full bg-white/90" />
                                <span className="h-5 w-[2px] rounded-full" style={{ backgroundColor: bg }} />
                                <span className="size-1 rounded-full bg-white/90" />
                              </div>
                            </div>
                          </button>
                        )
                      })
                    })()}
                  </div>

                  {/* Clean footer with soft top fade separator */}
                  <div className="flex shrink-0 gap-2.5 border-t border-line/60 bg-bg pt-3">
                    <Button
                      variant="secondary"
                      onClick={() => { setReview(false); setFullScreen(false); openSheet('walk') }}
                      className="h-11 flex-1 rounded-xl border border-line/80 text-[12px] font-semibold"
                    >
                      <RiWalkLine data-icon="inline-start" aria-hidden="true" />
                      Start walk
                    </Button>
                    <Button
                      variant="primary"
                      onClick={() => { setFullScreen(false); open('activity') }}
                      className="h-11 flex-1 rounded-xl text-[12px] font-semibold"
                    >
                      View Activity
                    </Button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
      </Card>
    </section>
  )
}
