/**
 * Food & Nutrition hub modeled on the Food tab of the reference HTML.
 * Built with shadcn/ui (Card, Badge, Progress, Separator), beUI (Button), DonutChart, and BarChart.
 * Uses real Food store entries, calorie goal, macro targets, and water log.
 */
import { useMemo, useState } from 'react'
import { RiAddLine, RiCameraLine, RiDropLine, RiFireLine, RiTimeLine } from '@remixicon/react'
import { FoodGoalProgress } from './FoodGoalProgress'
import { DailyRhythmTimeline } from './food/DailyRhythmTimeline'
import { DonutChart, DonutChartPlot } from '@/components/charts/donut-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useToday } from '../../../data/useToday'
import { dayKey, r0, startOfDay, time } from '../../core/util'
import { dietBalanceOn } from '../../data/dietBalance'
import { inRange, totalsOf } from '../../data/food'
import { calorieGoal, macroTargets } from '../../data/goals'
import { summarizeDailyTiming } from '../../data/mealTiming'
import { WATER_GOAL, waterOn } from '../../data/water'
import { useHealthUi } from '../HealthUi'
import { useVersion } from '../kit/useVersion'
import { usePhoto } from '../usePhoto'
import { mealsOf, streak } from './home/homeData'

function MealThumb({ photo, kcal, name }: { photo?: string; kcal: number; name: string }) {
  const url = usePhoto(photo, 'thumb')
  if (url) {
    return (
      <img
        src={url}
        alt={name}
        className="size-16 shrink-0 rounded-2xl object-cover"
      />
    )
  }
  return (
    <div
      aria-hidden="true"
      className="flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl border border-border-button-default bg-surface text-center leading-none"
    >
      <span
        className="tabular-nums text-body-semibold font-bold"
        style={{ color: 'var(--h-nutrition, #E07A2E)' }}
      >
        {r0(kcal)}
      </span>
      <span className="mt-1 text-[9px] font-semibold uppercase tracking-wider text-text-secondary">
        kcal
      </span>
    </div>
  )
}

type SubView = 'today' | 'progress'
const shortDay = new Intl.DateTimeFormat(undefined, { weekday: 'short' })

export default function FoodScreen() {
  useVersion()
  const { openSheet } = useHealthUi()
  const today = useToday()
  const [subView, setSubView] = useState<SubView>('today')
  const [pickedOffset, setPickedOffset] = useState(6) // 6 = today

  const days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today)
      d.setDate(d.getDate() - (6 - i))
      return startOfDay(d)
    })
  }, [today])

  const selectedDay = days[pickedOffset] ?? startOfDay(today)
  const isToday = dayKey(selectedDay) === dayKey(today)
  const meals = isToday ? inRange(selectedDay.getTime()) : mealsOf(selectedDay)
  const total = totalsOf(meals)
  const goal = calorieGoal()
  const targets = macroTargets(goal)
  const kcalLeft = Math.max(0, Math.round(goal - total.kcal))
  const over = total.kcal > goal
  const waterMl = waterOn(selectedDay)
  const run = streak()
  const balance = useMemo(() => dietBalanceOn(selectedDay), [selectedDay, meals.length, total.kcal])
  const timing = useMemo(() => summarizeDailyTiming(meals), [meals])
  const scoreOutOf10 = balance.score !== null ? (balance.score / 10).toFixed(1) : null
  const scoreColor =
    balance.score === null
      ? 'var(--ink-2)'
      : balance.score >= 75
        ? 'var(--health-recovery)'
        : balance.score >= 50
          ? 'var(--h-nutrition)'
          : 'var(--danger)'

  const weekCalories = useMemo(() => {
    return days.map((d) => {
      const list = dayKey(d) === dayKey(today) ? inRange(d.getTime()) : mealsOf(d)
      return Math.round(totalsOf(list).kcal)
    })
  }, [days, today])

  const donutSegments = [
    { id: 'eaten', name: 'Consumed', value: Math.max(0, total.kcal), color: over ? 'var(--danger, #EF4444)' : 'var(--ink, #F8FAFC)' },
    { id: 'left', name: 'Remaining', value: kcalLeft, color: 'rgba(148,163,184,0.22)' },
  ]

  const macros = [
    { id: 'protein', label: 'Protein', eaten: total.protein, target: targets.protein, color: '#F43F5E' },
    { id: 'carbs', label: 'Carbs', eaten: total.carbs, target: targets.carbs, color: '#3B82F6' },
    { id: 'fat', label: 'Fats', eaten: total.fat, target: targets.fat, color: '#F59E0B' },
  ]

  return (
    <div className="health-overview ai-scope flex flex-col gap-3" dir="ltr">
      {/* Actions row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="text-title-2-semibold text-text-primary">Food</h1>
          <Badge variant="secondary" className="tabular-nums gap-1 px-2.5 py-1 text-xs font-bold">
            <RiFireLine aria-hidden="true" className="size-3.5" style={{ color: 'var(--h-nutrition)' }} />
            {run}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => openSheet('chat', { start: 'type' })}
            className="rounded-full"
          >
            <RiAddLine data-icon="inline-start" aria-hidden="true" />
            Log
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => openSheet('chat', { start: 'meal' })}
            className="rounded-full"
          >
            <RiCameraLine data-icon="inline-start" aria-hidden="true" />
            Scan
          </Button>
        </div>
      </div>

      {/* Segmented sub-view switch */}
      <div role="tablist" aria-label="Food view" className="grid grid-cols-2 gap-1 rounded-2xl bg-background-secondary-default p-1">
        <Button
          role="tab"
          aria-selected={subView === 'today'}
          variant={subView === 'today' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setSubView('today')}
          className="h-9 rounded-xl font-bold"
        >
          Today
        </Button>
        <Button
          role="tab"
          aria-selected={subView === 'progress'}
          variant={subView === 'progress' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setSubView('progress')}
          className="h-9 rounded-xl font-bold"
        >
          Goal progress
        </Button>
      </div>

      {subView === 'today' ? (
        <>
          {/* 7-day selector strip */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {days.map((d, idx) => {
              const active = idx === pickedOffset
              const hasMeals = weekCalories[idx] > 0
              return (
                <button
                  key={dayKey(d)}
                  type="button"
                  onClick={() => setPickedOffset(idx)}
                  className={`flex flex-col items-center gap-1 rounded-xl py-1.5 transition outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring ${active ? 'bg-background-secondary-default' : ''}`}
                >
                  <span className={`text-[10.5px] font-medium ${active ? 'font-bold text-text-primary' : 'text-text-secondary'}`}>
                    {shortDay.format(d)}
                  </span>
                  <span
                    className="tabular-nums flex size-8 items-center justify-center rounded-full border-2 text-xs font-bold text-text-primary"
                    style={{
                      borderColor: active ? 'var(--h-nutrition)' : hasMeals ? 'var(--health-recovery)' : 'var(--line)',
                    }}
                  >
                    {d.getDate()}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Hero Calorie Card */}
          <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
            <CardContent className="flex items-center justify-between gap-4 px-5">
              <div className="flex flex-col gap-1">
                <span className="tabular-nums text-display-1-bold leading-none text-text-primary">
                  {over ? r0(total.kcal - goal) : r0(kcalLeft)}
                </span>
                <span className="text-caption-1-medium text-text-secondary">
                  {over ? 'Calories over goal' : 'Calories left'}
                </span>
                <span className="tabular-nums mt-1 text-caption-2-regular text-text-secondary">
                  {r0(total.kcal)} eaten · {r0(goal)} goal
                </span>
              </div>
              <div className="relative size-22 shrink-0">
                <DonutChart segments={donutSegments} formatValue={(v) => `${r0(v)} kcal`}>
                  <DonutChartPlot>
                    <span className="tabular-nums text-caption-1-semibold text-text-primary">
                      {goal > 0 ? Math.min(100, Math.round((total.kcal / goal) * 100)) : 0}%
                    </span>
                  </DonutChartPlot>
                </DonutChart>
              </div>
            </CardContent>
          </Card>

          {/* 3 Macro Cards */}
          <div className="grid grid-cols-3 gap-2.5">
            {macros.map((m) => {
              const left = Math.max(0, m.target - m.eaten)
              const pct = m.target > 0 ? Math.min(100, Math.round((m.eaten / m.target) * 100)) : 0
              return (
                <Card key={m.id} className="health-reference-card gap-2 rounded-2xl border-border-button-default py-3">
                  <CardContent className="flex flex-col gap-2 px-3 text-center">
                    <div className="flex flex-col">
                      <span className="tabular-nums text-body-semibold font-bold text-text-primary">{r0(left)}g</span>
                      <span className="text-[10.5px] text-text-secondary">{m.label} left</span>
                    </div>
                    <Progress
                      value={pct}
                      aria-label={`${m.label}: ${pct}%`}
                      className="h-2 bg-ink/15 [&>[data-slot=progress-indicator]]:bg-current"
                      style={{ color: m.color }}
                    />
                    <span className="tabular-nums text-[10px] text-text-secondary">
                      {r0(m.eaten)} / {r0(m.target)}g
                    </span>
                  </CardContent>
                </Card>
              )
            })}
          </div>

          {/* Wake-up to Wind-down routine timeline (above Diet health score) */}
          <DailyRhythmTimeline meals={meals} waterMl={waterMl} isToday={isToday} />

          {/* Diet Health Score card */}
          <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5">
            <CardContent className="flex flex-col gap-2.5 px-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openSheet('food', { dietBalance: true })}
                  className="text-body-2-semibold text-text-primary outline-none transition active:opacity-75 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  Diet health score
                </button>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-[10.5px] font-semibold" style={{ color: scoreColor }}>
                    {balance.status}
                  </Badge>
                  <span className="tabular-nums text-body-2-semibold font-bold" style={{ color: scoreColor }}>
                    {scoreOutOf10 !== null ? `${scoreOutOf10}/10` : '–'}
                  </span>
                </div>
              </div>
              <Progress
                value={balance.score ?? 0}
                aria-label={balance.score !== null ? `Diet health score: ${scoreOutOf10} out of 10` : 'Diet health score: limited data'}
                className="h-2 bg-background-secondary-default [&>[data-slot=progress-indicator]]:bg-current"
                style={{ color: scoreColor }}
              />
              <p className="text-caption-2-regular leading-relaxed text-text-secondary">
                {balance.reason}
              </p>
            </CardContent>
          </Card>

          {/* Meal Timing & Circadian Window Card */}
          <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5">
            <CardContent className="flex flex-col gap-3 px-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-body-2-semibold text-text-primary">
                  <RiTimeLine aria-hidden="true" className="size-4 text-text-secondary" />
                  Meal timing
                </span>
                {timing.eatingWindowHrs !== null && (
                  <Badge
                    variant="secondary"
                    className="tabular-nums text-[10.5px] font-bold"
                    style={{
                      color:
                        timing.eatingWindowHrs <= 11
                          ? 'var(--health-recovery, #2E947F)'
                          : 'var(--h-nutrition, #E07A2E)',
                    }}
                  >
                    {timing.eatingWindowHrs}h window · {timing.overnightFastHrs}h fast
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {timing.slots.map((s) => {
                  const st = s.actual?.status
                  const color =
                    st === 'optimal'
                      ? 'var(--health-recovery, #2E947F)'
                      : st === 'late' || st === 'early'
                        ? 'var(--h-nutrition, #E07A2E)'
                        : 'var(--ink-2)'
                  return (
                    <div
                      key={s.key}
                      className="flex flex-col gap-0.5 rounded-xl bg-background-secondary-default/55 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10.5px] font-bold text-text-primary">{s.label}</span>
                        <span className="text-[9.5px] font-bold" style={{ color }}>
                          {s.actual ? s.actual.statusLabel : 'Pending'}
                        </span>
                      </div>
                      <span className="tabular-nums text-[11.5px] font-semibold text-text-primary">
                        {s.actual ? s.actual.timeLabel : '–'}
                      </span>
                      <span className="text-[9.5px] text-text-secondary">
                        Ideal: {s.rangeLabel}
                      </span>
                    </div>
                  )
                })}
              </div>

              <p className="text-caption-2-regular leading-relaxed text-text-secondary">
                {timing.headline}
              </p>
            </CardContent>
          </Card>

          {/* Water summary */}
          <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3">
            <CardContent className="flex items-center justify-between gap-3 px-4">
              <Button
                variant="ghost"
                onClick={() => openSheet('water', { day: selectedDay.getTime() })}
                className="h-auto min-w-0 flex-1 justify-start gap-2.5 px-0 text-start"
              >
                <Badge className="tabular-nums h-8 rounded-lg px-2.5 text-white" style={{ backgroundColor: 'var(--h-water)' }}>
                  <RiDropLine data-icon="inline-start" aria-hidden="true" />
                  {(waterMl / 1000).toFixed(1)} L
                </Badge>
                <div className="flex min-w-0 flex-col leading-tight">
                  <span className="text-body-2-semibold text-text-primary">Hydration</span>
                  <span className="tabular-nums text-caption-2-regular text-text-secondary">
                    {r0(waterMl)} / {r0(WATER_GOAL)} ml
                  </span>
                </div>
              </Button>
              <Progress
                value={Math.min(100, Math.round((waterMl / WATER_GOAL) * 100))}
                aria-label="Water progress"
                className="h-2 max-w-24 flex-1 bg-background-secondary-default [&>[data-slot=progress-indicator]]:bg-current"
                style={{ color: 'var(--h-water)' }}
              />
            </CardContent>
          </Card>

          {/* Recently logged meals */}
          <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
            <CardHeader className="px-4 pb-3">
              <CardTitle className="text-body-semibold font-bold text-text-primary">Recently uploaded</CardTitle>
              <CardAction>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openSheet('food', { dietBalance: true })}
                  className="text-caption-1-medium text-text-secondary"
                >
                  View log
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 px-4">
              {meals.length > 0 ? (
                meals.map((m) => (
                  <Button
                    key={m.id}
                    variant="ghost"
                    onClick={() => openSheet('meal', { id: m.id })}
                    className="h-auto min-h-20 w-full justify-start gap-3.5 rounded-2xl border border-border-button-default bg-background-secondary-default/70 p-3 text-start transition active:scale-[0.99]"
                  >
                    <MealThumb photo={m.photo} kcal={m.kcal} name={m.name} />
                    <div className="flex min-w-0 flex-1 flex-col gap-1 leading-tight">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-body-semibold font-bold text-text-primary">{m.name}</span>
                        <span className="tabular-nums shrink-0 text-caption-2-regular text-text-secondary">
                          {time(new Date(m.at).toISOString())}
                        </span>
                      </div>
                      <span className="tabular-nums inline-flex items-center gap-1 text-body-2-semibold font-bold text-text-primary">
                        <RiFireLine aria-hidden="true" className="size-3.5" style={{ color: 'var(--h-nutrition)' }} />
                        {r0(m.kcal)} calories
                      </span>
                      <span className="tabular-nums flex items-center gap-3 text-caption-2-medium text-text-secondary">
                        <span><strong className="text-text-primary">{r0(m.protein)}g</strong> P</span>
                        <span><strong className="text-text-primary">{r0(m.carbs)}g</strong> C</span>
                        <span><strong className="text-text-primary">{r0(m.fat)}g</strong> F</span>
                      </span>
                    </div>
                  </Button>
                ))
              ) : (
                <p className="rounded-xl bg-background-secondary-default px-3 py-4 text-center text-caption-1-regular text-text-secondary">
                  No meals logged for this day yet. Tap Scan or Log to add one.
                </p>
              )}
            </CardContent>
          </Card>
        </>
      ) : (
        <FoodGoalProgress today={today} />
      )}
    </div>
  )
}
