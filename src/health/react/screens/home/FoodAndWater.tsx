import { useReducer, useState } from 'react'
import { RiAddLine, RiArrowRightSLine, RiDropLine, RiRestaurantLine, RiSubtractLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { r0, startOfDay } from '../../../core/util'
import { inRange, totalsOf } from '../../../data/food'
import { calorieGoal, macroTargets } from '../../../data/goals'
import { WATER_GOAL, WATER_STEP, addWater, waterOn } from '../../../data/water'
import { useHealthUi } from '../../HealthUi'
import { useVersion } from '../../kit/useVersion'
import { HMeter } from '../../ui'
import { mealsOf } from './homeData'

const summary = 'h-auto min-h-11 min-w-0 flex-1 justify-start gap-2 whitespace-normal rounded-xl px-0 py-1 text-start text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring'
const action = 'h-auto min-h-11 min-w-24 gap-1 rounded-full px-3 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring'

export function FoodAndWater({ day, isToday }: { day: Date; isToday: boolean }) {
  useVersion()
  const { openSheet } = useHealthUi()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [error, setError] = useState('')
  const meals = isToday ? inRange(startOfDay(day).getTime()) : mealsOf(day)
  const total = totalsOf(meals)
  const goal = calorieGoal()
  const targets = macroTargets(goal)
  const ml = waterOn(day)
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

  return (
    <section aria-label="Food and water" className="health-reference-card mb-2 flex flex-col gap-1.5 rounded-3xl border border-border-button-default px-4 py-3">
      <div className="flex items-center gap-2">
        <Button variant="ghost" className={summary} aria-label="Meals: open food log" aria-haspopup="dialog"
          aria-description={`${meals.length} meals, ${r0(total.kcal)} of ${r0(goal)} kcal`}
          onClick={() => openSheet('food', { dietBalance: true })}>
          <RiRestaurantLine aria-hidden="true" className="size-5 shrink-0 text-text-secondary" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="flex items-center gap-1 text-body-2-semibold">Meals<RiArrowRightSLine aria-hidden="true" className="size-4 rtl:rotate-180" /></span>
            <span className="text-caption-1-regular text-text-secondary tabular-nums">{r0(total.kcal)} / {r0(goal)} kcal</span>
          </span>
        </Button>
        {isToday && <Button aria-label="Add meal" className={action} onClick={() => openSheet('chat', { start: 'type' })}><RiAddLine aria-hidden="true" className="size-4" />Meal</Button>}
      </div>
      <HMeter label={`Calories, ${r0(total.kcal)} eaten of ${r0(goal)}`} fraction={total.kcal / goal} tone="var(--h-nutrition)" />
      {total.kcal > goal && <p className="text-caption-1-regular text-text-secondary">{r0(total.kcal - goal)} kcal over goal</p>}
      {!isToday && <ul aria-label="Macronutrients" className="grid grid-cols-3 gap-1">
        {(['protein', 'carbs', 'fat'] as const).map((key) => (
          <li key={key} className="text-caption-1-regular text-text-secondary capitalize">{key}
            <span className="block text-caption-1-medium text-text-primary normal-case">{r0(total[key])} / {targets[key]} g</span>
          </li>
        ))}
      </ul>}
      <section aria-label="Water" className="flex flex-col gap-1.5 pt-1">
        <div className="flex items-center gap-1">
          <Button variant="ghost" className={summary} aria-label="Water log" aria-description={`${r0(ml)} of ${r0(WATER_GOAL)} ml`} aria-haspopup="dialog" onClick={() => openSheet('water', { day: day.getTime() })}>
            <RiDropLine aria-hidden="true" className="size-5 shrink-0 text-text-secondary" />
            <span className="@container flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-1 text-body-2-semibold">Water<RiArrowRightSLine aria-hidden="true" className="size-4 rtl:rotate-180" /></span>
              <span aria-live="polite" className="text-caption-1-regular text-text-secondary tabular-nums">{r0(ml)}<span className="hidden @min-[7rem]:inline"> / {r0(WATER_GOAL)}</span> ml{ml >= WATER_GOAL && <span className="block">Goal reached</span>}</span>
            </span>
          </Button>
          {ml > 0 && <Button variant="ghost" size="icon" aria-label={`Remove ${WATER_STEP} ml of water`} onClick={() => change(-WATER_STEP)}
            className="size-11 shrink-0 rounded-full text-text-secondary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            <RiSubtractLine aria-hidden="true" className="size-4" />
          </Button>}
          <Button variant="secondary" aria-label={`Add ${WATER_STEP} ml of water`} onClick={() => change(WATER_STEP)} className={action}>
            <RiAddLine aria-hidden="true" className="size-4" />{WATER_STEP} ml
          </Button>
        </div>
        <HMeter label={`Water, ${r0(ml)} of ${r0(WATER_GOAL)} ml`} fraction={ml / WATER_GOAL} tone="var(--h-water)" />
        {error && <p role="alert" className="text-caption-1-regular text-text-error-primary">{error}</p>}
      </section>
    </section>
  )
}
