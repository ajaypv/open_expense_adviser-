import { useToday } from '../../../../data/useToday'
import { haptics } from '../../../core/haptics'
import { dayKey, startOfDay } from '../../../core/util'
import * as Food from '../../../data/food'
import { calorieGoal } from '../../../data/goals'
import type { AppData } from '../../../data/health'
import { stepGoal } from '../../../data/walking'
import { Ring } from '../../kit'
import { homeUi, mealsOf, stepsOn, useHomeUi } from './homeData'

/** Five days back and today. (Tomorrow cannot be picked yet, so it is not here.) */
const FROM = -5

/**
 * The strip of days, compact, as the top row of Home: the day's initial over a small ring that fills with how far the day got (steps against
 * the goal or calories against the calorie goal, whichever is further), and the date in the middle of it. Tap a day to see it below. It takes
 * the room the buttons beside it leave. A day with nothing recorded has an empty ring, and says so (with the day's full name) to a screen reader.
 */
export function WeekStrip({ data }: { data: AppData }) {
  const today = startOfDay(useToday())
  const { day: picked } = useHomeUi()
  const goal = calorieGoal()
  const sg = stepGoal()
  const days: Date[] = []
  for (let i = FROM; i <= 0; i++) {
    const date = new Date(today)
    date.setDate(date.getDate() + i)
    days.push(date)
  }
  return (
    <div role="group" aria-label="Pick a day" className="grid min-w-0 flex-1 grid-cols-6 gap-0.5">
      {days.map((date) => {
        const steps = stepsOn(data, date, today)
        const kcal = Food.totalsOf(mealsOf(date)).kcal
        const has = (steps ?? 0) > 0 || kcal > 0
        const pct = Math.min(1, Math.max((steps ?? 0) / sg, kcal / goal))
        const on = dayKey(date) === dayKey(picked)
        const name = date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })
        const detail = has ? `${steps ? `, ${steps.toLocaleString()} steps` : ''}${kcal > 0 ? `, ${Math.round(kcal).toLocaleString()} calories` : ''}` : ', nothing recorded'
        return (
          <button
            key={dayKey(date)}
            type="button"
            aria-pressed={on}
            aria-label={`${name}${detail}`}
            data-day={dayKey(date)}
            onClick={() => {
              if (on) return
              haptics.select()
              homeUi.selectDay(date)
            }}
            className={`grid min-w-0 justify-items-center gap-1 rounded-xl px-0 pb-1.5 pt-1.5 text-ink transition-colors motion-reduce:transition-none ${on ? 'bg-surface shadow-[0_0_0_1px_var(--ring)]' : ''}`}
          >
            <span className="text-[0.6875rem] font-semibold leading-none">{date.toLocaleDateString([], { weekday: 'narrow' })}</span>
            <Ring pct={pct} size={28} stroke={2.5} tone={has ? 'var(--h-activity)' : 'var(--line)'}>
              <span className="text-[0.6875rem] font-bold leading-none tabular-nums">{String(date.getDate()).padStart(2, '0')}</span>
            </Ring>
          </button>
        )
      })}
    </div>
  )
}
