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
  const [mealFilter, setMealFilter] = useState<MealSlot>('All')
  const [mealsOpen, setMealsOpen] = useState(true)

  const meals = isToday ? inRange(startOfDay(day).getTime()) : mealsOf(day)
  const total = totalsOf(meals)
  const goal = calorieGoal()
  const targets = macroTargets(goal)
  const ml = waterOn(day)
  const kcalLeft = Math.max(0, Math.round(goal - total.kcal))
  const over = total.kcal > goal

  const filteredMeals = mealFilter === 'All' ? meals : meals.filter((m) => slotOf(m) === mealFilter)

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
    { label: 'Protein', eaten: total.protein, target: targets.protein, color: 'var(--health-sleep)' },
    { label: 'Carbs', eaten: total.carbs, target: targets.carbs, color: 'var(--health-strain)' },
    { label: 'Fats', eaten: total.fat, target: targets.fat, color: 'var(--h-nutrition)' },
  ]

  const donutSegments = [
    { id: 'eaten', name: 'Consumed', value: Math.max(0, total.kcal), color: over ? 'var(--danger)' : 'var(--h-nutrition)' },
    { id: 'left', name: 'Remaining', value: kcalLeft, color: 'var(--background-secondary-default, rgba(148,163,184,0.22))' },
  ]

  return (
    <div className="mb-3 flex flex-col gap-3">
      {/* NUTRITION & FUEL */}
      <Card aria-label="Food and water" className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
        <CardHeader className="gap-1 px-4 pb-3">
          <CardTitle className="text-xs font-bold uppercase tracking-widest text-text-primary">
            Nutrition &amp; fuel
          </CardTitle>
          <CardAction className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowRemaining((v) => !v)}
              className="h-7 rounded-full px-2.5 text-[11px]"
            >
              {showRemaining ? 'Remaining' : 'Consumed'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Meals: open food log"
              aria-haspopup="dialog"
              aria-description={`${meals.length} meals, ${r0(total.kcal)} of ${r0(goal)} kcal`}
              onClick={() => openSheet('food', { dietBalance: true })}
              className="h-7 gap-0.5 px-1.5 text-[11px] text-text-secondary"
            >
              Details
              <RiArrowRightSLine data-icon="inline-end" aria-hidden="true" className="rtl:rotate-180" />
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="flex flex-col gap-4 px-4">
          <div className="flex items-center gap-4">
            {/* Calorie ring */}
            <div className="flex shrink-0 flex-col items-center">
              <div className="relative size-24">
                <DonutChart segments={donutSegments} formatValue={(v) => `${r0(v)} kcal`}>
                  <DonutChartPlot>
                    <div className="flex flex-col items-center justify-center text-center leading-none">
                      <span className="tabular-nums text-body-semibold font-bold text-text-primary">
                        {over ? r0(total.kcal - goal) : r0(showRemaining ? kcalLeft : total.kcal)}
                      </span>
                      <span className="mt-1 text-[9px] font-bold uppercase tracking-wider text-text-secondary">
                        {over ? 'over' : showRemaining ? 'kcal left' : 'kcal'}
                      </span>
                    </div>
                  </DonutChartPlot>
                </DonutChart>
              </div>
              <span className="tabular-nums mt-1.5 text-caption-2-regular text-text-secondary">
                {r0(total.kcal)} / {r0(goal)} kcal
              </span>
            </div>

            {/* Macro progress bars */}
            <button
              type="button"
              onClick={() => setShowRemaining((v) => !v)}
              className="flex min-w-0 flex-1 flex-col gap-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              aria-label="Toggle consumed or remaining macros"
            >
              {macros.map((m) => {
                const pct = m.target > 0 ? Math.min(100, Math.round((m.eaten / m.target) * 100)) : 0
                const shownVal = showRemaining ? Math.max(0, m.target - m.eaten) : m.eaten
                return (
                  <div key={m.label} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-text-primary">{m.label}</span>
                      <span className="tabular-nums text-text-secondary">
                        <strong className="text-text-primary">{r0(shownVal)}</strong>
                        {showRemaining ? 'g left' : ` / ${r0(m.target)}g`}
                      </span>
                    </div>
                    <Progress
                      value={pct}
                      aria-label={`${m.label}: ${pct}%`}
                      className="h-1.5 bg-background-secondary-default [&>[data-slot=progress-indicator]]:bg-current"
                      style={{ color: m.color }}
                    />
                  </div>
                )
              })}
            </button>
          </div>
          {over && (
            <p className="text-caption-1-regular text-text-secondary">
              {r0(total.kcal - goal)} kcal over goal
            </p>
          )}
        </CardContent>

        {isToday && (
          <CardFooter className="grid grid-cols-2 gap-2.5 px-4 pt-4">
            <Button
              variant="primary"
              onClick={() => openSheet('chat', { start: 'meal' })}
              className="min-h-11 rounded-xl"
            >
              <RiCameraLine data-icon="inline-start" aria-hidden="true" />
              Snap meal
            </Button>
            <Button
              variant="secondary"
              aria-label="Add meal"
              onClick={() => openSheet('chat', { start: 'type' })}
              className="min-h-11 rounded-xl"
            >
              <RiAddLine data-icon="inline-start" aria-hidden="true" />
              Quick log
            </Button>
          </CardFooter>
        )}
      </Card>

      {/* TODAY'S MEALS (collapsible) + Hydration */}
      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-3">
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
            {/* Slot filter chips */}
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

            {/* Meal rows */}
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

        <Separator className="my-3" />

        {/* Compact Water / Hydration strip */}
        <section aria-label="Water" className="flex flex-col gap-2 px-4">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              aria-label="Water log"
              aria-description={`${r0(ml)} of ${r0(WATER_GOAL)} ml`}
              aria-haspopup="dialog"
              onClick={() => openSheet('water', { day: day.getTime() })}
              className="h-auto min-h-11 min-w-0 flex-1 justify-start gap-2.5 rounded-xl px-0 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <Badge
                className="tabular-nums h-8 min-w-18 shrink-0 justify-center rounded-lg px-2 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--h-water)' }}
              >
                <RiDropLine data-icon="inline-start" aria-hidden="true" />
                {(ml / 1000).toFixed(1)} L
              </Badge>
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-text-primary">
                  Hydration
                  <RiArrowRightSLine aria-hidden="true" className="size-3.5 text-text-secondary rtl:rotate-180" />
                </span>
                <span aria-live="polite" className="tabular-nums text-caption-2-regular text-text-secondary">
                  {r0(ml)} / {r0(WATER_GOAL)} ml{ml >= WATER_GOAL ? ' · Goal reached' : ''}
                </span>
              </div>
            </Button>
            {ml > 0 && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${WATER_STEP} ml of water`}
                onClick={() => change(-WATER_STEP)}
                className="size-9 shrink-0 rounded-full text-text-secondary"
              >
                <RiSubtractLine aria-hidden="true" />
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              aria-label={`Add ${WATER_STEP} ml of water`}
              onClick={() => change(WATER_STEP)}
              className="h-9 shrink-0 rounded-full px-3"
            >
              <RiAddLine data-icon="inline-start" aria-hidden="true" />
              {WATER_STEP} ml
            </Button>
          </div>
          <Progress
            value={Math.min(100, Math.round((ml / WATER_GOAL) * 100))}
            aria-label={`Water, ${r0(ml)} of ${r0(WATER_GOAL)} ml`}
            className="h-1.5 bg-background-secondary-default [&>[data-slot=progress-indicator]]:bg-current"
            style={{ color: 'var(--h-water)' }}
          />
          {error && <p role="alert" className="text-caption-1-regular text-text-error-primary">{error}</p>}
        </section>
      </Card>
    </div>
  )
}
