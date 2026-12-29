import { useMemo } from 'react'
import { RiAddLine } from '@remixicon/react'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { r0 } from '../../core/util'
import * as Food from '../../data/food'

/**
 * What to log again, one tap each: the meals eaten most, lately, and around this time of day (see `frequentMeals`). Logging an old meal again takes a
 * tap instead of a photo or a sentence, which is where most logging is given up, and Undo takes it back. Nothing when there is nothing to offer yet.
 */
export function LogAgain({ onChange }: { onChange: () => void }) {
  // Worked out when the page is drawn: the list changes only when something is logged, and then the page is drawn again.
  const offers = useMemo(() => Food.frequentMeals(Food.foodEntries(), Date.now()), [Food.foodEntries().length])
  if (offers.length === 0) return null

  const again = ({ entry }: Food.Frequent) => {
    const { id: _id, photo: _photo, ...rest } = entry
    const id = Food.addFood({ ...rest, at: Date.now(), source: 'manual' })
    haptics.success()
    onChange()
    requestRefresh()
    toast(`Logged ${entry.name}`, {
      label: 'Undo',
      run: () => {
        Food.removeFood(id)
        onChange()
        requestRefresh()
      },
    })
  }

  return (
    <section aria-label="Log again" className="flex flex-col gap-2">
      <h2 className="text-body-semibold text-text-primary">Log again</h2>
      <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" data-no-pager>
        {offers.map((o) => (
          <li key={o.entry.name.toLowerCase()} className="shrink-0">
            <button
              type="button"
              onClick={() => again(o)}
              aria-label={`Log ${o.entry.name} again, ${r0(o.entry.kcal)} calories`}
              className="flex min-h-12 max-w-[13rem] items-center gap-2 rounded-2xl border border-border-button-default px-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring active:scale-[0.98]"
            >
              <RiAddLine aria-hidden="true" className="size-4 shrink-0 text-text-secondary" />
              <span className="min-w-0">
                <b className="block truncate text-body-2-medium text-text-primary">{o.entry.name}</b>
                <small className="block text-caption-2-regular text-text-secondary tabular-nums">{`${r0(o.entry.kcal)} kcal${o.times > 1 ? ` · eaten ${o.times} times` : ''}`}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' })

/**
 * The last seven days as dots: filled where two or more meals were logged. It says how many days were kept track of, never how much was eaten:
 * keeping up the habit is what goes with results, and a gap is just a gap.
 */
export function WeekKept() {
  const days = Food.loggedDays(Food.foodEntries(), Date.now(), 7)
  const kept = days.filter((d) => d.kept).length
  if (Food.foodEntries().length === 0) return null
  return (
    <section aria-label="This week" className="flex items-center justify-between gap-3 rounded-2xl border border-border-button-default px-4 py-3">
      <p className="text-body-2-medium text-text-primary">{kept === 7 ? 'Every day this week' : `${kept} of 7 days kept track of`}</p>
      <ol className="flex shrink-0 gap-1.5" aria-hidden="true">
        {days.map((d) => (
          <li key={d.day} className="flex flex-col items-center gap-1">
            <span className={`size-3 rounded-full ${d.kept ? 'bg-text-primary' : d.logs > 0 ? 'bg-text-secondary/40' : 'border border-text-secondary/40'}`} />
            <span className="text-[0.625rem] leading-none text-text-secondary">{WEEKDAY.format(d.day)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
