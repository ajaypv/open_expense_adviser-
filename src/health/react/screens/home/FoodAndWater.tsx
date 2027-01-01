/**
 * NUTRITION & FUEL + collapsible TODAY'S MEALS cards built with shadcn/ui
 * (Card, Badge, Progress, Separator, Collapsible), beUI (Button), and DonutChart.
 */
import { useReducer, useState } from 'react'
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiCameraLine,
  RiDropLine,
  RiSubtractLine,
} from '@remixicon/react'
import { DonutChart, DonutChartPlot } from '@/components/charts/donut-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { r0, startOfDay, time } from '../../../core/util'
import { inRange, totalsOf, type FoodEntry } from '../../../data/food'
import { calorieGoal, macroTargets } from '../../../data/goals'
import { WATER_GOAL, WATER_STEP, addWater, waterOn } from '../../../data/water'
import { useHealthUi } from '../../HealthUi'
import { useVersion } from '../../kit/useVersion'
import { usePhoto } from '../../usePhoto'
import { mealsOf } from './homeData'

function MealThumb({ photo, kcal, name }: { photo?: string; kcal: number; name: string }) {
  const url = usePhoto(photo, 'thumb')
  if (url) {
    return (
      <img
        src={url}
        alt={name}
        className="size-14 shrink-0 rounded-2xl object-cover"
      />
    )
  }
  return (
    <div
      aria-hidden="true"
      className="flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl border border-border-button-default bg-surface text-center leading-none"
    >
      <span
        className="tabular-nums text-body-2-semibold font-bold"
        style={{ color: 'var(--h-nutrition, #E07A2E)' }}
      >
        {r0(kcal)}
      </span>
      <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-text-secondary">
        kcal
      </span>
    </div>
  )
}

type MealSlot = 'All' | 'Breakfast' | 'Lunch' | 'Dinner'
const SLOTS: MealSlot[] = ['All', 'Breakfast', 'Lunch', 'Dinner']

function slotOf(entry: FoodEntry): Exclude<MealSlot, 'All'> {
  const h = new Date(entry.at).getHours()
  if (h < 11) return 'Breakfast'
  if (h < 16) return 'Lunch'
  return 'Dinner'
}

export function FoodAndWater({ day, isToday }: { day: Date; isToday: boolean }) {
  useVersion()
  const { openSheet } = useHealthUi()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [error, setError] = useState('')
  const [showRemaining, setShowRemaining] = useState(false)

  const meals = isToday ? inRange(startOfDay(day).getTime()) : mealsOf(day)
  const total = totalsOf(meals)
  const goal = calorieGoal()
  const targets = macroTargets(goal)
  const ml = waterOn(day)
  const kcalLeft = Math.max(0, Math.round(goal - total.kcal))
  const over = total.kcal > goal

  const change = (by: number) => {
    const expected = Math.max(0, waterOn(day) + by)
    addWater(day, by)
    if (waterOn(day) !== expected) {
      setError('Could not save water. Check device storage.')
      return
    }
    setError('')
    haptics.select()
    redraw()
    requestRefresh()
  }

  const macros = [
    { label: 'Protein', eaten: total.protein, target: targets.protein, color: '#F43F5E' },
    { label: 'Carbs', eaten: total.carbs, target: targets.carbs, color: '#3B82F6' },
    { label: 'Fats', eaten: total.fat, target: targets.fat, color: '#F59E0B' },
  ]

  const donutSegments = [
    { id: 'eaten', name: 'Consumed', value: Math.max(0, total.kcal), color: over ? 'var(--danger, #EF4444)' : 'var(--ink, #F8FAFC)' },
    { id: 'left', name: 'Remaining', value: kcalLeft, color: 'rgba(148,163,184,0.22)' },
  ]

  return (
    <div className="mb-3 flex flex-col gap-3">
      {/* NUTRITION & FUEL */}
      <Card aria-label="Food and water" className="health-reference-card gap-0 rounded-3xl border-border-button-default py-5">
        <CardHeader className="items-start gap-2 px-5 pb-4">
          <div className="flex flex-col gap-0.5">
            <button
              type="button"
              aria-label="Meals: open food log"
              aria-haspopup="dialog"
              onClick={() => openSheet('food', { dietBalance: true })}
              className="inline-flex items-center gap-1 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <CardTitle className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">
                Nutrition &amp; fuel
              </CardTitle>
              <RiArrowRightSLine aria-hidden="true" className="size-4 text-text-secondary rtl:rotate-180" />
            </button>
            <span className="tabular-nums text-[12px] text-text-secondary">
              {goal > 0 ? `${Math.min(100, Math.round((total.kcal / goal) * 100))}% of daily goal` : 'Daily energy'}
            </span>
          </div>
          <CardAction>
            <div role="group" aria-label="Show eaten or left" className="inline-flex rounded-full bg-background-secondary-default p-0.5 ring-1 ring-inset ring-line/50">
              <button
                type="button"
                aria-pressed={!showRemaining}
                onClick={() => setShowRemaining(false)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${!showRemaining ? 'bg-surface text-text-primary shadow-sm ring-1 ring-line/60' : 'text-text-secondary'}`}
              >
                Eaten
              </button>
              <button
                type="button"
                aria-pressed={showRemaining}
                onClick={() => setShowRemaining(true)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${showRemaining ? 'bg-surface text-text-primary shadow-sm ring-1 ring-line/60' : 'text-text-secondary'}`}
              >
                Left
              </button>
            </div>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 px-5">
          <div className="flex items-center gap-5">
            {/* Calorie ring */}
            <div className="flex shrink-0 flex-col items-center">
              <div className="relative size-26">
                <DonutChart segments={donutSegments} formatValue={(v) => `${r0(v)} kcal`}>
                  <DonutChartPlot>
                    <div className="flex flex-col items-center justify-center text-center leading-none">
                      <span className="tabular-nums text-title-3-semibold font-bold tracking-tight text-text-primary">
                        {over ? r0(total.kcal - goal) : r0(showRemaining ? kcalLeft : total.kcal)}
                      </span>
                      <span className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.1em] text-text-secondary">
                        {over ? 'over' : showRemaining ? 'left' : 'eaten'}
                      </span>
                    </div>
                  </DonutChartPlot>
                </DonutChart>
              </div>
              <span className="tabular-nums mt-2 text-[11px] font-medium text-text-secondary">
                Goal {r0(goal)} kcal
              </span>
            </div>

            {/* Clean macro progress rows */}
            <div className="flex min-w-0 flex-1 flex-col gap-3.5">
              {macros.map((m) => {
                const pct = m.target > 0 ? Math.min(100, Math.round((m.eaten / m.target) * 100)) : 0
                const shownVal = showRemaining ? Math.max(0, m.target - m.eaten) : m.eaten
                return (
                  <div key={m.label} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-[12px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-text-primary">
                        <i aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: m.color }} />
                        {m.label}
                      </span>
                      <span className="tabular-nums text-[11px] text-text-secondary">
                        <strong className="font-semibold text-text-primary">{r0(shownVal)}g</strong>
                        {showRemaining ? ' left' : ` / ${r0(m.target)}g · ${pct}%`}
                      </span>
                    </div>
                    <Progress
                      value={pct}
                      aria-label={`${m.label}: ${pct}%`}
                      className="h-1.5 rounded-full bg-ink/12 [&>[data-slot=progress-indicator]]:rounded-full [&>[data-slot=progress-indicator]]:bg-current"
                      style={{ color: m.color }}
                    />
                  </div>
                )
              })}
            </div>
          </div>
          {over && (
            <p className="text-caption-1-regular text-text-secondary">
              {r0(total.kcal - goal)} kcal over goal
            </p>
          )}

          <Separator className="opacity-60" />

          {/* Hydration strip */}
          <section aria-label="Water" className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2.5">
              <Button
                variant="ghost"
                aria-label="Water log"
                aria-description={`${r0(ml)} of ${r0(WATER_GOAL)} ml`}
                aria-haspopup="dialog"
                onClick={() => openSheet('water', { day: day.getTime() })}
                className="h-auto min-h-11 min-w-0 flex-1 justify-start gap-3 rounded-xl px-0 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <Badge
                  className="tabular-nums h-9 min-w-[74px] shrink-0 justify-center rounded-xl px-2.5 text-xs font-bold transition-colors"
                  style={
                    ml > 0
                      ? { backgroundColor: 'var(--h-water)', color: '#fff' }
                      : {
                          backgroundColor: 'rgba(56, 189, 248, 0.12)',
                          color: '#38BDF8',
                          boxShadow: 'inset 0 0 0 1px rgba(56, 189, 248, 0.28)',
                        }
                  }
                >
                  <RiDropLine data-icon="inline-start" aria-hidden="true" />
                  {(ml / 1000).toFixed(1)} L
                </Badge>
                <div className="flex min-w-0 flex-1 flex-col gap-1 leading-tight">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.1em] text-text-primary">
                      Hydration
                      <RiArrowRightSLine aria-hidden="true" className="size-3.5 text-text-secondary rtl:rotate-180" />
                    </span>
                    <span aria-live="polite" className="tabular-nums text-[11px] text-text-secondary">
                      {r0(ml)} / {r0(WATER_GOAL)} ml
                    </span>
                  </div>
                  <Progress
                    value={Math.min(100, Math.round((ml / WATER_GOAL) * 100))}
                    aria-label={`Water, ${r0(ml)} of ${r0(WATER_GOAL)} ml`}
                    className="h-1.5 rounded-full bg-ink/12 [&>[data-slot=progress-indicator]]:rounded-full [&>[data-slot=progress-indicator]]:bg-current"
                    style={{ color: 'var(--h-water)' }}
                  />
                </div>
              </Button>
              {ml > 0 && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${WATER_STEP} ml of water`}
                  onClick={() => change(-WATER_STEP)}
                  className="size-8 shrink-0 rounded-full text-text-secondary"
                >
                  <RiSubtractLine aria-hidden="true" />
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Add ${WATER_STEP} ml of water`}
                onClick={() => change(WATER_STEP)}
                className="h-9 shrink-0 rounded-full px-3 text-[11px] font-semibold"
              >
                +{WATER_STEP}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                aria-label="Add 500 ml of water"
                onClick={() => change(500)}
                className="h-9 shrink-0 rounded-full px-3 text-[11px] font-semibold"
              >
                +500
              </Button>
            </div>
            {error && <p role="alert" className="text-caption-1-regular text-text-error-primary">{error}</p>}
          </section>
        </CardContent>

        {isToday && (
          <CardFooter className="grid grid-cols-2 gap-2.5 px-5 pt-5">
            <Button
              variant="primary"
              onClick={() => openSheet('chat', { start: 'meal' })}
              className="h-11 rounded-xl text-[12px] font-semibold"
            >
              <RiCameraLine data-icon="inline-start" aria-hidden="true" />
              Snap meal
            </Button>
            <Button
              variant="secondary"
              aria-label="Add meal"
              onClick={() => openSheet('chat', { start: 'type' })}
              className="h-11 rounded-xl text-[12px] font-semibold"
            >
              <RiAddLine data-icon="inline-start" aria-hidden="true" />
              Quick log
            </Button>
          </CardFooter>
        )}
      </Card>
    </div>
  )
}

/** Separate collapsible Today's meals card (hidden by default on Home; re-enable in Customise Home). */
export function TodayMealsCard({ day, isToday }: { day: Date; isToday: boolean }) {
  useVersion()
  const { openSheet } = useHealthUi()
  const [mealFilter, setMealFilter] = useState<MealSlot>('All')
  const [mealsOpen, setMealsOpen] = useState(true)

  const meals = isToday ? inRange(startOfDay(day).getTime()) : mealsOf(day)
  const total = totalsOf(meals)
  const filteredMeals = mealFilter === 'All' ? meals : meals.filter((m) => slotOf(m) === mealFilter)

  return (
    <Card className="health-reference-card mb-3 gap-0 rounded-3xl border-border-button-default py-3">
      <Collapsible open={mealsOpen} onOpenChange={setMealsOpen}>
        <CollapsibleTrigger asChild>
          <Button
            variant="ghost"
            className="flex h-auto min-h-10 w-full items-center justify-between gap-2 rounded-2xl px-4 py-1 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-widest text-text-primary">
                Today&apos;s meals
              </span>
              <Badge variant="secondary" className="tabular-nums">
                {r0(total.kcal)} kcal
              </Badge>
            </div>
            <RiArrowDownSLine
              aria-hidden="true"
              className={`size-4 text-text-secondary transition-transform ${mealsOpen ? 'rotate-180' : ''}`}
            />
          </Button>
        </CollapsibleTrigger>

        <CollapsibleContent className="px-4 pt-2">
          <div className="mb-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {SLOTS.map((slot) => (
              <Button
                key={slot}
                variant={mealFilter === slot ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setMealFilter(slot)}
                className="h-7 shrink-0 rounded-full px-3 text-[11px]"
              >
                {slot}
              </Button>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            {filteredMeals.length > 0 ? (
              filteredMeals.map((m) => (
                <Button
                  key={m.id}
                  variant="ghost"
                  onClick={() => openSheet('meal', { id: m.id })}
                  className="h-auto min-h-13 w-full justify-between gap-3 rounded-2xl bg-background-secondary-default px-2.5 py-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <MealThumb photo={m.photo} kcal={m.kcal} name={m.name} />
                    <div className="flex min-w-0 flex-col leading-tight">
                      <span className="truncate text-xs font-bold text-text-primary">{m.name}</span>
                      <span className="truncate text-caption-2-regular text-text-secondary">
                        {m.photo ? `${r0(m.kcal)} kcal · ` : ''}{r0(m.protein)}g P · {r0(m.carbs)}g C · {r0(m.fat)}g F
                      </span>
                    </div>
                  </div>
                  <span className="tabular-nums shrink-0 text-caption-2-regular text-text-secondary">
                    {time(new Date(m.at).toISOString())}
                  </span>
                </Button>
              ))
            ) : (
              <p className="rounded-xl bg-background-secondary-default px-3 py-2.5 text-caption-1-regular text-text-secondary">
                {meals.length ? `No ${mealFilter.toLowerCase()} logged.` : 'No meals logged yet.'}
              </p>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  )
}
