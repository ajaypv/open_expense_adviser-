import { useEffect, useReducer, useState } from 'react'
import { RiCheckLine, RiEditLine, RiMoonLine, RiTimeLine } from '@remixicon/react'
import { BouncyAccordion } from '@/components/motion/bouncy-accordion'
import { Button } from '@/components/motion/button/base'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cx } from '@/utils/cx'
import { useToday } from '../../../data/useToday'
import { haptics } from '../../core/haptics'
import { DAY, errText, startOfDay } from '../../core/util'
import { GOOD_HABITS, answersOn, setAnswer, weekStars } from '../../data/checkin'
import { WINDOW_MIN, WIND_DOWN_MIN, bedtimeTarget, bedtimeWindow, mainNights, setBedtimeTarget } from '../../data/bedtime'
import { MEAL_GOAL_MIN, WORKOUT_CUTOFF_H, eveningReport, type Comparison, type EveningReport } from '../../data/eveningHabits'
import { foodEntries } from '../../data/food'
import type { AppData } from '../../data/health'
import { fmtMinutes } from '../../data/metrics'
import { clock, sleepNeed } from '../../data/sleepNeed'
import { useHealthUi } from '../HealthUi'

const dayName = (iso: string) => new Date(iso).toLocaleDateString([], { weekday: 'short' })
const offsetLabel = (offset: number) => `${Math.abs(offset)} min ${offset < 0 ? 'early' : 'late'}`
const before = (target: number, minutes: number) => clock((target - minutes + 1440) % 1440)
const action = 'min-h-11 rounded-xl px-3 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring'

function HabitCheckin({ today, have, redraw }: { today: Date; have: ReturnType<typeof answersOn>; redraw: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      {GOOD_HABITS.map(({ key, ask }) => (
        <div key={key} role="group" aria-label={ask} className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-32 flex-1 text-body-2-regular text-text-primary">{ask}</span>
          <div className="flex gap-1">
            {[true, false].map((yes) => (
              <Button key={String(yes)} variant={have[key] === yes ? 'primary' : 'outline'} aria-pressed={have[key] === yes}
                onClick={() => { haptics.select(); setAnswer(today, key, yes); redraw() }}
                className={cx(action, 'min-w-12 border-border-button-default')}>{yes ? 'Yes' : 'No'}</Button>
            ))}
          </div>
        </div>
      ))}
      <ol aria-label="Your habits this week" className="grid grid-cols-7 gap-1 border-t border-separator-border pt-3">
        {weekStars(today).map(({ day, asked, good }) => {
          const name = dayName(`${day}T12:00:00`)
          return (
            <li key={day} aria-label={`${name}: ${asked ? `${good} of ${asked} habits met` : 'not answered'}`} className="flex flex-col items-center gap-1">
              <span className="text-caption-2-regular text-text-secondary">{name}</span>
              <span className={cx('grid min-h-8 w-full place-items-center rounded-xl text-caption-1-medium tabular-nums',
                asked && asked === good ? 'bg-accent-500/15 text-text-primary' : 'bg-background-secondary-default text-text-secondary')}>
                {asked ? `${good}/${asked}` : '–'}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="text-caption-1-regular text-text-secondary">Habits met out of those answered. Includes caffeine, alcohol and late meals from Home.</p>
    </div>
  )
}

function difference(comparison: Comparison, unit: string, up = 'higher', down = 'lower') {
  const value = Math.round(comparison.diff)
  return value === 0 ? 'no change' : `${Math.abs(value)} ${unit} ${value > 0 ? up : down}`
}

function EveningPatterns({ data, target }: { data: AppData; target: number | null }) {
  const [result, setResult] = useState<{ source: AppData; report: EveningReport } | { source: AppData; error: string } | null>(null)
  useEffect(() => {
    let live = true
    const nights = mainNights(data.sleep)
    let coverageStart = startOfDay(new Date(data.now.getTime() - (data.days - 1) * DAY)).getTime()
    if (data.workouts.length >= 100) {
      const starts = data.workouts.map((workout) => Date.parse(workout.startDate)).filter(Number.isFinite)
      if (starts.length) coverageStart = Math.max(coverageStart, Math.min(...starts))
    }
    const available = !data.denied.includes('Workouts') && !data.problems.some((problem) => problem.startsWith('Workouts:'))
    void eveningReport(nights, foodEntries(), data.workouts, data.insights?.workouts ?? new Map(), data.insights?.trends, coverageStart, available)
      .then((report) => { if (live) setResult({ source: data, report }) })
      .catch((e: unknown) => { if (live) setResult({ source: data, error: errText(e) }) })
    return () => { live = false }
  }, [data])
  if (result?.source !== data) return <p role="status">Reading your evenings…</p>
  if ('error' in result) return <p role="alert" className="text-text-error-primary">Could not read evening patterns: {result.error}</p>
  const { report } = result
  const meal = report.meals[0]
  const gaps = report.meals.filter((m) => m.gap !== null)
  const met = gaps.filter((m) => m.gap !== null && m.gap >= MEAL_GOAL_MIN).length
  const heart = report.heart[0]
  const usual = report.heartUsual
  const late = report.workouts.filter((w) => w.hard).length
  const known = report.workouts.filter((w) => w.hard !== null).length
  const unknown = report.workouts.length - known
  return (
    <div className="flex flex-col gap-3 text-body-2-regular text-text-secondary">
      <section className="flex flex-col gap-1">
        <h3 className="text-body-2-semibold text-text-primary">Last meal before bed</h3>
        {meal.gap !== null && meal.mealAt !== null
          ? <p>{new Date(meal.mealAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · {fmtMinutes(meal.gap)} before sleep</p>
          : <p>No meal logged in the 12 hours before your latest sleep.</p>}
        <p>Suggested gap: {MEAL_GOAL_MIN / 60}+ hours.{gaps.length >= 3 && ` Met on ${met} of ${gaps.length} recorded nights.`}</p>
        {report.mealSleep && <p>Sleep after a shorter gap: {difference(report.mealSleep, 'min', 'more', 'less')}.</p>}
        {report.mealHeart && <p>Pre-bed heart rate after a shorter gap: {difference(report.mealHeart, 'bpm')}.</p>}
      </section>
      <section className="flex flex-col gap-1 border-t border-separator-border pt-3">
        <h3 className="text-body-2-semibold text-text-primary">Heart rate before sleep</h3>
        {heart === null ? <p>No readings in the hour before sleep. Check your watch and Health Connect access.</p>
          : <p>{heart} bpm in the hour before sleep. {usual === null ? 'Your usual range needs 3 nights of readings.' : `Usual: ${usual} bpm. ${heart >= usual + 3 ? 'Higher than usual.' : heart <= usual - 3 ? 'Lower than usual.' : 'About usual.'}`}</p>}
        {report.alcoholHeart && <p>Evenings with alcohol vs. without: {difference(report.alcoholHeart, 'bpm')}.</p>}
      </section>
      <section className="flex flex-col gap-1 border-t border-separator-border pt-3">
        <h3 className="text-body-2-semibold text-text-primary">Hard workouts</h3>
        <p>Suggested finish: {target !== null ? `${before(target, WORKOUT_CUTOFF_H * 60)} · ` : ''}{WORKOUT_CUTOFF_H} hours before bed.</p>
        {known > 0 && <p>Late workout on {late} of {known} nights with enough data.</p>}
        {unknown > 0 && <p>Missing workout history or intensity for {unknown} {unknown === 1 ? 'night' : 'nights'}.</p>}
        {report.workouts[0]?.hard && <p>Latest night: {fmtMinutes(mainNights(data.sleep)[0].asleepMinutes)} asleep. Waking day: resting heart rate {report.resting[0] === null ? 'unavailable' : `${Math.round(report.resting[0])} bpm`}, HRV {report.hrv[0] === null ? 'unavailable' : `${Math.round(report.hrv[0])} ms`}.</p>}
        {report.workoutSleep && <p>Sleep after late workouts: {difference(report.workoutSleep, 'min', 'more', 'less')}.</p>}
        {report.workoutHeart && <p>Pre-bed heart rate: {difference(report.workoutHeart, 'bpm')}.</p>}
        {report.workoutResting && <p>Waking-day resting heart rate: {difference(report.workoutResting, 'bpm')}.</p>}
        {report.workoutHrv && <p>Waking-day HRV: {difference(report.workoutHrv, 'ms')}.</p>}
        {(report.workouts[0]?.hard || report.workoutResting || report.workoutHrv) && <p className="text-caption-1-regular">Waking-day readings are daily averages, not overnight measurements.</p>}
      </section>
      <p className="text-caption-1-regular">Up to 14 recent nights. Comparisons need 3 nights in each group. These are patterns, not causes or medical advice.</p>
    </div>
  )
}

export function EveningCard({ data, onLeave }: { data: AppData; onLeave?: () => void }) {
  const { openSheet } = useHealthUi()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [editing, setEditing] = useState(false)
  const [panel, setPanel] = useState<string | null>(null)
  const today = useToday()
  const have = answersOn(today)
  const count = GOOD_HABITS.filter((habit) => have[habit.key] !== undefined).length
  const chosen = bedtimeTarget()
  const target = chosen ?? sleepNeed(data)?.suggested ?? null
  const win = target !== null ? bedtimeWindow(data.sleep, target) : null
  const latest = win?.nights[0]
  const change = (minutes: number | null) => { haptics.tap(); setBedtimeTarget(minutes); redraw() }
  return (
    <Card role="region" aria-label="Evening routine" className="health-reference-card ai-scope col-span-2 min-w-0 shrink-0 gap-0 rounded-3xl border border-border-button-default bg-background-primary-default py-0 shadow-none">
      <Collapsible open={editing} onOpenChange={setEditing} className="flex flex-col gap-3 px-4 pb-4 pt-2">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-body-semibold text-text-primary"><RiMoonLine aria-hidden="true" className="size-5 shrink-0" />Tonight</h2>
          {target !== null && <CollapsibleTrigger asChild>
            <Button variant="ghost" className={cx(action, 'px-2 text-text-secondary')}>
              {!editing && <RiEditLine aria-hidden="true" className="size-4" />}{editing ? 'Done' : 'Edit bedtime'}
            </Button>
          </CollapsibleTrigger>}
        </div>
        {target !== null && <>
          <dl aria-live="polite" className="grid grid-cols-2 items-end gap-3 tabular-nums">
            <div><dt className="text-caption-1-regular text-text-secondary">Wind down</dt><dd className="text-title-2-semibold text-text-primary">{before(target, WIND_DOWN_MIN)}</dd></div>
            <div className="border-s border-separator-border ps-4"><dt className="text-caption-1-regular text-text-secondary">{chosen === null ? 'Suggested bedtime' : 'Your bedtime'}</dt><dd className="text-title-2-semibold text-text-primary">{clock(target)}</dd></div>
          </dl>
          <CollapsibleContent className="flex flex-col gap-1 rounded-2xl bg-background-secondary-default p-2">
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" aria-label="Bedtime 15 minutes earlier" className={action} onClick={() => change(target - 15)}>−15 min</Button>
              <Button variant="outline" aria-label="Bedtime 15 minutes later" className={action} onClick={() => change(target + 15)}>+15 min</Button>
            </div>
            {chosen !== null && <Button variant="ghost" className={action} onClick={() => change(null)}>Use the suggested time</Button>}
          </CollapsibleContent>
          {win && latest && <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-caption-1-regular text-text-secondary">{win.streak ? `${win.streak} ${win.streak === 1 ? 'night' : 'nights'} in a row within ±${WINDOW_MIN} min` : `Latest sleep: ${offsetLabel(latest.offset)}`}</p>
            <ol aria-label="Your last nights against this bedtime" className="flex gap-1">
              {[...win.nights].reverse().map((n) => (
                <li key={n.start} aria-label={`${dayName(n.start)}: ${n.within ? 'within the window' : offsetLabel(n.offset)}`}
                  className={cx('grid size-4 place-items-center rounded-full', n.within ? 'bg-accent-500/20 text-text-primary' : 'border border-border-button-default text-text-secondary')}>
                  {n.within ? <RiCheckLine aria-hidden="true" className="size-3" /> : <RiTimeLine aria-hidden="true" className="size-3" />}
                </li>
              ))}
            </ol>
          </div>}
        </>}
        <Button className={cx(action, 'h-12 w-full')} onClick={() => { onLeave?.(); openSheet('breathing', { winddown: true }) }}>Start wind-down</Button>
      </Collapsible>
      <BouncyAccordion value={panel} onValueChange={setPanel} className="border-t border-separator-border"
        classNames={{ item: 'bg-transparent', trigger: 'h-auto min-h-12 gap-2 px-4 py-3 text-start focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring', title: 'whitespace-normal text-body-2-medium text-text-primary', description: 'text-body-2-regular text-text-secondary' }}
        items={[
          {
            id: 'habits',
            title: <span className="flex items-center justify-between gap-2">
              <span>Evening check-in</span>
              <span aria-live="polite" className="shrink-0 rounded-full bg-background-secondary-default px-2 py-1 text-caption-1-medium text-text-secondary tabular-nums">
                {count === GOOD_HABITS.length ? 'Done' : `${count} of ${GOOD_HABITS.length}`}
              </span>
            </span>,
            description: <HabitCheckin today={today} have={have} redraw={redraw} />,
          },
          ...(mainNights(data.sleep).length ? [{ id: 'patterns', title: 'Meals, heart rate & workouts', description: panel === 'patterns' && <EveningPatterns data={data} target={target} /> }] : []),
        ]} />
    </Card>
  )
}
