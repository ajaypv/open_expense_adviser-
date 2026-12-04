import { useToday } from '../../../../data/useToday'
import { dayKey } from '../../../core/util'
import { HealthIcon } from '../../../ui/HealthIcon'
import { mealsOf, useHomeUi } from './homeData'
import { StreakChip } from './StreakChip'

const r0 = (n: number) => Math.round(n).toLocaleString()

/** The meals logged on the selected day, newest first, or a plain line when there are none. */
export function MealList() {
  const today = useToday()
  const { day } = useHomeUi()
  const isToday = dayKey(day) === dayKey(today)
  const meals = mealsOf(day).sort((a, b) => b.at - a.at)
  const title = isToday ? 'Recently logged' : `Logged ${day.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}`
  return (
    <section aria-label={title} className="mt-6">
      {/* The streak is here, beside the meals it counts (days in a row with a meal logged), not up in the header. */}
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-lg font-semibold text-ink">{title}</h2>
        <StreakChip />
      </div>
      {!meals.length ? (
        <div className="flex items-center gap-3 rounded-3xl bg-surface p-4 shadow-[0_0_0_1px_var(--ring)]">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-2">
            <HealthIcon name="food" size={22} />
          </span>
          <p className="text-ink-2">{isToday ? 'Tap + to add your first meal of the day' : 'No meals logged on this day'}</p>
        </div>
      ) : (
        <ul className="rounded-3xl bg-surface px-4 shadow-[0_0_0_1px_var(--ring)]">
          {meals.map((m) => (
            <li key={m.id} className="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
              <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
                <HealthIcon name={m.source === 'photo' ? 'camera' : 'food'} size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <b className="block truncate font-semibold text-ink">{m.name}</b>
                <small className="block text-sm text-ink-2">{`${new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · P ${r0(m.protein)}g · C ${r0(m.carbs)}g · F ${r0(m.fat)}g`}</small>
              </div>
              <div className="text-right">
                <b className="num block text-ink">{r0(m.kcal)}</b>
                <small className="block text-xs text-ink-2">kcal</small>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
