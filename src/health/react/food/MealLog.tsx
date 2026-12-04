import { useState } from 'react'
import { useToday } from '../../../data/useToday'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { DAY, dayKey, r0, startOfDay } from '../../core/util'
import * as Food from '../../data/food'
import { HealthIcon } from '../../ui/HealthIcon'
import { useHealth } from '../HealthProvider'

const DAYS_AT_A_TIME = 7
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function heading(day: Date, today: Date) {
  const diff = Math.round((startOfDay(today).getTime() - startOfDay(day).getTime()) / DAY)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return day.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })
}

/**
 * The meals that were logged, newest first, a heading for each day with that day's calories. A meal opens to be changed; the cross
 * deletes it, with Undo. Shows a week at a time and a button for the days before.
 */
export function MealLog({ onEdit, onChange }: { onEdit: (id: string) => void; onChange?: () => void }) {
  const today = useToday()
  useHealth()
  const [shown, setShown] = useState(DAYS_AT_A_TIME)
  const [, setTick] = useState(0)

  const all = [...Food.foodEntries()].sort((a, b) => b.at - a.at)
  const days: { key: string; day: Date; meals: Food.FoodEntry[] }[] = []
  for (const e of all) {
    const key = dayKey(new Date(e.at))
    const last = days[days.length - 1]
    if (last && last.key === key) last.meals.push(e)
    else days.push({ key, day: startOfDay(new Date(e.at)), meals: [e] })
  }

  const changed = () => {
    setTick((n) => n + 1)
    onChange?.()
    requestRefresh()
  }

  if (!days.length) {
    return (
      <p className="rounded-3xl bg-surface p-4 text-ink-2 shadow-[0_0_0_1px_var(--ring)]">
        No meals logged yet. Add the first one above: a photo, a search or typing it in.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {days.slice(0, shown).map(({ key, day, meals }) => {
        const t = Food.totalsOf(meals)
        const title = heading(day, today)
        return (
          <section key={key} aria-label={title} className="rounded-3xl bg-surface p-4 shadow-[0_0_0_1px_var(--ring)]">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-semibold text-ink">{title}</h3>
              <span className="text-sm tabular-nums text-ink-2">{`${r0(t.kcal)} kcal`}</span>
            </div>
            <ul className="mt-1 divide-y divide-line">
              {meals.map((e) => (
                <li key={e.id} className="flex items-center gap-1 py-1">
                  <button
                    type="button"
                    aria-label={`Edit ${e.name}`}
                    onClick={() => {
                      haptics.select()
                      onEdit(e.id)
                    }}
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl text-left active:bg-surface-2"
                  >
                    <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
                      <HealthIcon name={e.source === 'photo' ? 'camera' : e.source === 'search' ? 'search' : 'food'} size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate font-semibold text-ink">{e.name}</b>
                      <small className="text-sm text-ink-2">{`${clock(e.at)} · P ${r0(e.protein)} · C ${r0(e.carbs)} · F ${r0(e.fat)} g`}</small>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">{`${r0(e.kcal)} kcal`}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${e.name}`}
                    onClick={() => {
                      haptics.tap()
                      const { id, ...rest } = e
                      Food.removeFood(id)
                      changed()
                      toast(`Deleted ${e.name}`, {
                        label: 'Undo',
                        run: () => {
                          Food.addFood(rest)
                          changed()
                        },
                      })
                    }}
                    className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 active:bg-surface-2"
                  >
                    <HealthIcon name="close" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      {days.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + DAYS_AT_A_TIME)} className="min-h-11 rounded-full bg-surface-2 px-5 font-medium text-ink">
          Show earlier days
        </button>
      )}
    </div>
  )
}
