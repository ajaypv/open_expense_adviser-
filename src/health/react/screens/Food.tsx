/**
 * Food & Nutrition hub modeled on the Food tab of the reference HTML.
 * Built with shadcn/ui (Card, Badge, Progress, Separator), beUI (Button), DonutChart, and BarChart.
 * Uses real Food store entries, calorie goal, macro targets, and water log.
 */
import { useMemo, useState } from 'react'
import { RiAddLine, RiArrowRightSLine, RiCameraLine, RiDropLine, RiFireLine, RiSparklingLine, RiTimeLine } from '@remixicon/react'
import { FoodGoalProgress } from './FoodGoalProgress'
import { DailyRhythmTimeline } from './food/DailyRhythmTimeline'
import { DonutChart, DonutChartPlot } from '@/components/charts/donut-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useToday } from '../../../data/useToday'
import { useClockFormat } from '../../core/clockFormat'
import { haptics } from '../../core/haptics'
import { dayKey, r0, startOfDay, time } from '../../core/util'
import { dietBalanceOn } from '../../data/dietBalance'
import { inRange, totalsOf } from '../../data/food'
import { calorieGoal, macroTargets } from '../../data/goals'
import { summarizeDailyTiming } from '../../data/mealTiming'
import { addWater, WATER_GOAL, waterOn } from '../../data/water'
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
  useClockFormat()
  const { openSheet } = useHealthUi()
  const today = useToday()
  const [subView, setSubView] = useState<SubView>('today')
  const [macroMode, setMacroMode] = useState<'left' | 'eaten'>('left')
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
      <div role="tablist" aria-label="Food view" className="grid grid-cols-2 gap-1 rounded-2xl border border-line/70 bg-surface/85 p-1">
        <Button
          role="tab"
          aria-selected={subView === 'today'}
          variant={subView === 'today' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setSubView('today')}
          className={`h-9 rounded-xl font-bold transition ${subView === 'today' ? 'border border-line bg-ink/12 text-text-primary shadow-sm' : 'text-text-secondary'}`}
        >
          Today
        </Button>
        <Button
          role="tab"
          aria-selected={subView === 'progress'}
          variant={subView === 'progress' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setSubView('progress')}
          className={`h-9 rounded-xl font-bold transition ${subView === 'progress' ? 'border border-line bg-ink/12 text-text-primary shadow-sm' : 'text-text-secondary'}`}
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
                  className={`flex flex-col items-center gap-1 rounded-xl py-1.5 transition outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring ${active ? 'bg-ink/10' : ''}`}
                >
                  <span className={`text-[10.5px] font-medium ${active ? 'font-bold text-text-primary' : 'text-text-secondary'}`}>
                    {shortDay.format(d)}
                  </span>
                  <span
                    className="tabular-nums flex size-8 items-center justify-center rounded-full border-2 text-xs font-bold text-text-primary"
                    style={{
                      borderColor: hasMeals ? '#10B981' : active ? 'rgba(248,250,252,0.55)' : 'var(--line)',
                    }}
                  >
                    {d.getDate()}
                  </span>
                  <span
                    aria-hidden="true"
                    className="size-1 rounded-full"
                    style={{ backgroundColor: active ? 'var(--ink, #F8FAFC)' : 'transparent' }}
                  />
                </button>
              )
            })}
          </div>

          {/* Hero Calorie Card */}
          <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
            <CardContent className="flex flex-col gap-2 px-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-text-secondary">
                  Calories
                </span>
                <div role="tablist" aria-label="Calorie view" className="inline-flex rounded-full border border-line/70 bg-surface/85 p-0.5">
                  {(['left', 'eaten'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={macroMode === m}
                      onClick={() => {
                        haptics.tap()
                        setMacroMode(m)
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold capitalize transition ${
                        macroMode === m
                          ? 'bg-ink/15 text-text-primary shadow-sm'
                          : 'text-text-secondary'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <span className="tabular-nums text-display-1-bold leading-none text-text-primary">
                    {macroMode === 'eaten'
                      ? r0(total.kcal)
                      : over
                        ? r0(total.kcal - goal)
                        : r0(kcalLeft)}
                  </span>
                  <span className="text-caption-1-medium text-text-secondary">
                    {macroMode === 'eaten'
                      ? 'Calories eaten'
                      : over
                        ? 'Calories over goal'
                        : 'Calories left'}
                  </span>
                  <span className="tabular-nums mt-0.5 text-caption-2-regular text-text-secondary">
                    {r0(total.kcal)} eaten · {r0(goal)} goal
                  </span>
                </div>
                <div className="relative size-22 shrink-0">
                  <DonutChart segments={donutSegments} formatValue={(v) => `${r0(v)} kcal`}>
                    <DonutChartPlot>
                      <div className="flex flex-col items-center leading-none">
                        <span className="tabular-nums text-caption-1-semibold font-bold text-text-primary">
                          {goal > 0 ? Math.min(100, Math.round((total.kcal / goal) * 100)) : 0}%
                        </span>
                        <span className="mt-0.5 text-[8.5px] font-bold uppercase tracking-wider text-text-secondary">
                          Eaten
                        </span>
                      </div>
                    </DonutChartPlot>
                  </DonutChart>
                </div>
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
                      <span className="tabular-nums text-body-semibold font-bold text-text-primary">
                        {r0(macroMode === 'eaten' ? m.eaten : left)}g
                      </span>
                      <span className="text-[10.5px] text-text-secondary">
                        {m.label} {macroMode === 'eaten' ? 'eaten' : 'left'}
                      </span>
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

          {/* Today's meals (moved directly under macros for immediate scan confirmation!) */}
          <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
            <CardHeader className="px-4 pb-2.5">
              <CardTitle className="flex items-center gap-2 text-body-semibold font-bold text-text-primary">
                Today&apos;s meals
                {meals.length > 0 && (
                  <span className="tabular-nums text-caption-2-medium font-normal text-text-secondary">
                    {meals.length} logged · {r0(total.kcal)} kcal
                  </span>
                )}
              </CardTitle>
              <CardAction>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openSheet('food', { dietBalance: true })}
                  className="text-caption-1-medium text-text-secondary"
                >
                  Full log
                  <RiArrowRightSLine data-icon="inline-end" aria-hidden="true" className="size-4" />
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
                    className="h-auto min-h-20 w-full justify-start gap-3 rounded-2xl border border-border-button-default bg-background-secondary-default/70 p-3 text-start transition active:scale-[0.99]"
                  >
                    <MealThumb photo={m.photo} kcal={m.kcal} name={m.name} />
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5 leading-tight">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-body-semibold font-bold text-text-primary">{m.name}</span>
                        <span className="tabular-nums shrink-0 text-caption-2-regular text-text-secondary">
                          {time(new Date(m.at).toISOString())}
                        </span>
                      </div>
                      <span className="tabular-nums flex flex-wrap items-center gap-2.5 text-caption-2-medium text-text-secondary">
                        <span className="inline-flex items-center gap-1">
                          <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: '#F43F5E' }} />
                          <strong className="text-text-primary">{r0(m.protein)}g</strong> P
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: '#3B82F6' }} />
                          <strong className="text-text-primary">{r0(m.carbs)}g</strong> C
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: '#F59E0B' }} />
                          <strong className="text-text-primary">{r0(m.fat)}g</strong> F
                        </span>
                      </span>
                    </div>
                    <RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 text-text-secondary opacity-60" />
                  </Button>
                ))
              ) : (
                <p className="rounded-xl bg-background-secondary-default px-3 py-4 text-center text-caption-1-regular text-text-secondary">
                  No meals logged for this day yet. Tap Scan or Log to add one.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Hydration card with muted 0.0 L zero-state + quick +250 / +500 buttons */}
          <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3">
            <CardContent className="flex flex-col gap-2.5 px-4">
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="ghost"
                  onClick={() => openSheet('water', { day: selectedDay.getTime() })}
                  className="h-auto min-w-0 flex-1 justify-start gap-2.5 px-0 text-start"
                >
                  <Badge
                    className="tabular-nums h-8 shrink-0 rounded-lg px-2.5 font-bold"
                    style={
                      waterMl === 0
                        ? { backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#38BDF8' }
                        : { backgroundColor: '#0284C7', color: '#FFFFFF' }
                    }
                  >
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
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      haptics.tap()
                      addWater(selectedDay, 250)
                    }}
                    className="tabular-nums min-h-9 rounded-full px-2.5 text-[11px] font-bold"
                  >
                    +250
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      haptics.tap()
                      addWater(selectedDay, 500)
                    }}
                    className="tabular-nums min-h-9 rounded-full px-2.5 text-[11px] font-bold"
                  >
                    +500
                  </Button>
                </div>
              </div>
              <Progress
                value={Math.min(100, Math.round((waterMl / WATER_GOAL) * 100))}
                aria-label="Water progress"
                className="h-1.5 bg-ink/15 [&>[data-slot=progress-indicator]]:bg-[#38BDF8]"
              />
            </CardContent>
          </Card>

          {/* Wake-up to Wind-down routine timeline */}
          <DailyRhythmTimeline meals={meals} waterMl={waterMl} isToday={isToday} />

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
                          ? '#10B981'
                          : '#F59E0B',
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
                      ? '#10B981'
                      : st === 'late' || st === 'early'
                        ? '#F59E0B'
                        : 'var(--ink-2)'
                  const isPending = !s.actual
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => {
                        haptics.tap()
                        if (isPending) openSheet('chat', { start: 'type' })
                      }}
                      className={`flex flex-col gap-0.5 rounded-xl bg-background-secondary-default/55 px-3 py-2 text-start transition ${isPending ? 'active:scale-[0.98]' : 'cursor-default'}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10.5px] font-bold text-text-primary">{s.label}</span>
                        <span className="text-[9.5px] font-bold" style={{ color }}>
                          {s.actual ? s.actual.statusLabel : 'Pending'}
                        </span>
                      </div>
                      <span className="tabular-nums text-[11.5px] font-semibold text-text-primary">
                        {s.actual ? s.actual.timeLabel : (
                          <span className="inline-flex items-center gap-0.5 text-text-secondary">
                            <RiAddLine aria-hidden="true" className="size-3" />
                            Log meal
                          </span>
                        )}
                      </span>
                      <span className="text-[9.5px] text-text-secondary">
                        Ideal: {s.rangeLabel}
                      </span>
                    </button>
                  )
                })}
              </div>

              <p className="text-caption-2-regular leading-relaxed text-text-secondary">
                {timing.headline}
              </p>
            </CardContent>
          </Card>

          {/* Diet quality score (reframed progressive unlock instead of dead end) */}
          <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3.5">
            <CardContent className="flex flex-col gap-2.5 px-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openSheet('food', { dietBalance: true })}
                  className="inline-flex items-center gap-1.5 text-body-2-semibold text-text-primary outline-none transition active:opacity-75 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <RiSparklingLine aria-hidden="true" className="size-4 text-[#10B981]" />
                  Diet quality score
                </button>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="tabular-nums text-[10.5px] font-semibold" style={{ color: scoreColor }}>
                    {balance.score !== null ? balance.status : `${Math.min(3, meals.length)}/3 meals`}
                  </Badge>
                  {scoreOutOf10 !== null && (
                    <span className="tabular-nums text-body-2-semibold font-bold" style={{ color: scoreColor }}>
                      {scoreOutOf10}/10
                    </span>
                  )}
                </div>
              </div>
              <Progress
                value={balance.score ?? Math.min(100, Math.round((meals.length / 3) * 100))}
                aria-label={balance.score !== null ? `Diet quality score: ${scoreOutOf10} out of 10` : `${meals.length} of 3 meals logged`}
                className="h-2 bg-ink/15 [&>[data-slot=progress-indicator]]:bg-current"
                style={{ color: balance.score !== null ? scoreColor : '#10B981' }}
              />
              <p className="text-caption-2-regular leading-relaxed text-text-secondary">
                {balance.score !== null
                  ? balance.reason
                  : meals.length >= 3
                    ? 'Full day logged — final nutrient & fiber score updates after today.'
                    : `Log ${3 - meals.length} more meal${3 - meals.length === 1 ? '' : 's'} today to unlock your nutrient & fiber score.`}
              </p>
            </CardContent>
          </Card>
        </>
      ) : (
        <FoodGoalProgress today={today} />
      )}
    </div>
  )
}
