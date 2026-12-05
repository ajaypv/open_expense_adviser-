import { useToday } from '../../../../data/useToday'
import { haptics } from '../../../core/haptics'
import { dayKey, startOfDay } from '../../../core/util'
import * as Food from '../../../data/food'
import type { AppData } from '../../../data/health'
import { homeUi, mealsOf, stepsOn, useHomeUi } from './homeData'

/** Five days back and today. (Tomorrow cannot be picked yet, so it is not here.) */
const FROM = -5

/**
 * The strip of days, compact, as the top row of Home: the day's initial over its date, the picked day filled, and a small dot under a day that
 * has steps or meals. Tap a day to see it below. It takes the room the buttons beside it leave. A day with nothing recorded says so (with the
 * day's full name) to a screen reader.
 */
export function WeekStrip({ data }: { data: AppData }) {
  const today = startOfDay(useToday())
  const { day: picked } = useHomeUi()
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
        const on = dayKey(date) === dayKey(picked)
        const name = date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })
        const detail = has ? `${steps ? `, ${Math.round(steps).toLocaleString()} steps` : ''}${kcal > 0 ? `, ${Math.round(kcal).toLocaleString()} calories` : ''}` : ', nothing recorded'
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
            className="grid min-h-12 min-w-0 content-center justify-items-center gap-1 rounded-2xl px-0 py-1 text-ink active:opacity-70"
          >
            <span className={`text-xs font-semibold leading-none ${on ? 'text-ink' : 'text-ink-2'}`}>{date.toLocaleDateString([], { weekday: 'narrow' })}</span>
            <span className={`relative flex size-8 items-center justify-center rounded-full text-sm font-bold leading-none tabular-nums transition-colors duration-200 motion-reduce:transition-none ${on ? 'bg-btn text-btn-ink' : ''}`}>
              {String(date.getDate()).padStart(2, '0')}
              {/* A small dot under the date when the day has steps or meals. */}
              {has && !on && <span aria-hidden="true" className="absolute -bottom-0.5 size-1 rounded-full bg-[var(--h-activity)]" />}
            </span>
          </button>
        )
      })}
    </div>
  )
}
