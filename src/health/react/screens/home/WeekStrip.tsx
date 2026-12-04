import { useToday } from '../../../../data/useToday'
import { haptics } from '../../../core/haptics'
import { dayKey, startOfDay } from '../../../core/util'
import * as Food from '../../../data/food'
import { calorieGoal } from '../../../data/goals'
import type { AppData } from '../../../data/health'
import { stepGoal } from '../../../data/walking'
import { Ring } from '../../kit'
import { homeUi, mealsOf, stepsOn, useHomeUi } from './homeData'

/** Five days back, today and tomorrow (which cannot be picked yet). */
const FROM = -5
const TO = 1

/**
 * The strip of days at the top of Home: the weekday over a ring that fills with how far the day got (steps against the goal or calories
 * against the calorie goal, whichever is further), and the date in the middle. Tap a day to see it below. A day with nothing recorded
 * has an empty ring, and says so to a screen reader.
 */
export function WeekStrip({ data }: { data: AppData }) {
  const today = startOfDay(useToday())
  const { day: picked } = useHomeUi()
  const goal = calorieGoal()
  const sg = stepGoal()
  const days = []
  for (let i = FROM; i <= TO; i++) {
    const date = new Date(today)
    date.setDate(date.getDate() + i)
    days.push({ date, future: i > 0 })
  }
  return (
    <div role="group" aria-label="Pick a day" className="mb-4 mt-4 grid grid-cols-7 gap-0.5">
      {days.map(({ date, future }) => {
        const steps = future ? null : stepsOn(data, date, today)
        const kcal = future ? 0 : Food.totalsOf(mealsOf(date)).kcal
        const has = (steps ?? 0) > 0 || kcal > 0
        const pct = Math.min(1, Math.max((steps ?? 0) / sg, kcal / goal))
        const on = dayKey(date) === dayKey(picked)
        const name = date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })
        const detail = has ? `${steps ? `, ${steps.toLocaleString()} steps` : ''}${kcal > 0 ? `, ${Math.round(kcal).toLocaleString()} calories` : ''}` : ', nothing recorded'
        return (
          <button
            key={dayKey(date)}
            type="button"
            disabled={future}
            aria-pressed={on}
            aria-label={`${name}${detail}`}
            data-day={dayKey(date)}
            onClick={() => {
              if (on) return
              haptics.select()
              homeUi.selectDay(date)
            }}
            className={`grid min-h-11 justify-items-center gap-1.5 rounded-2xl px-0 pb-2 pt-2.5 transition-colors motion-reduce:transition-none ${
              on ? 'bg-surface shadow-[0_0_0_1px_var(--ring)]' : ''
            } ${future ? 'text-muted opacity-60' : 'text-ink'}`}
          >
            <span className="text-[0.8125rem] font-semibold">{date.toLocaleDateString([], { weekday: 'short' })}</span>
            <Ring pct={future ? 0 : pct} size={40} stroke={3} tone={has ? 'var(--h-activity)' : 'var(--line)'}>
              <span className="text-[0.9375rem] font-bold tabular-nums">{String(date.getDate()).padStart(2, '0')}</span>
            </Ring>
          </button>
        )
      })}
    </div>
  )
}
