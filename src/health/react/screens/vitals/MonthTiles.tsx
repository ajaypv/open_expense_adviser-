import { useMemo, useState } from 'react'
import { haptics } from '../../../core/haptics'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { currentWalking, stepGoal } from '../../../data/walking'
import { useVersion } from '../../kit/useVersion'

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** How much of the activity colour a day is filled with: a little for any steps, all of it a little past the goal. 0 is no steps. */
export const fillFor = (level: number) => (level <= 0 ? 0 : Math.round(18 + 72 * Math.min(1, level / 1.1)))

/**
 * This month's steps as a calendar of equal tiles, one for each day, in weeks from Monday. A tile takes more of the activity colour the
 * nearer the day came to the step goal (a quiet tile for a day with none, and an outline for a day still to come), on the page's own
 * background, in light and dark alike. Tap a day to read it under the calendar; today is ringed to begin with.
 */
export function MonthTiles({ data: d }: { data: AppData }) {
  useVersion()
  const goal = stepGoal()

  const month = useMemo(() => {
    const steps = new Map<string, number>()
    for (const r of d.byId.get('steps')?.daily ?? []) if (r.value > 0) steps.set(r.date, r.value)
    for (const w of currentWalking()?.days ?? []) if (w.steps !== null && w.steps > 0) steps.set(dayKey(w.date), w.steps)
    const first = new Date(d.now.getFullYear(), d.now.getMonth(), 1)
    const count = new Date(d.now.getFullYear(), d.now.getMonth() + 1, 0).getDate()
    const lead = (first.getDay() + 6) % 7
    const rows = Math.ceil((lead + count) / 7)
    const today = dayKey(d.now)
    const days = Array.from({ length: rows * 7 }, (_, i) => {
      const n = i - lead + 1
      if (n < 1 || n > count) return null
      const date = new Date(first.getFullYear(), first.getMonth(), n)
      const key = dayKey(date)
      return { n, date, key, steps: steps.get(key) ?? null, future: key > today, today: key === today }
    })
    return { days }
  }, [d])

  const todayIndex = month.days.findIndex((x) => x?.today)
  const [picked, setPicked] = useState<number | null>(null)
  const at = picked ?? todayIndex
  const chosen = month.days[at] ?? null

  const past = month.days.filter((x): x is NonNullable<typeof x> => !!x && !x.future)
  const met = past.filter((x) => x.steps !== null && x.steps >= goal).length
  const best = past.reduce<(typeof past)[number] | null>((b, x) => (x.steps !== null && (!b || x.steps > (b.steps ?? 0)) ? x : b), null)
  const none = !past.some((x) => x.steps !== null)

  const when = (x: NonNullable<typeof chosen>) => x.date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })
  const text = (x: NonNullable<typeof chosen>) => (x.future ? 'Still to come' : x.steps === null ? 'No steps recorded' : `${Math.round(x.steps).toLocaleString()} steps, ${Math.round((x.steps / goal) * 100)}% of your goal`)

  return (
    <div className="col-span-full">
      <div className="grid grid-cols-7 gap-1.5 text-center text-[0.75rem] font-medium text-ink-2" aria-hidden="true">
        {WEEK.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>
      <div role="group" aria-label="Steps each day this month" className="mt-1.5 grid grid-cols-7 gap-1.5">
        {month.days.map((x, i) => {
          if (!x) return <span key={i} aria-hidden="true" className="aspect-square" />
          const level = x.steps !== null ? x.steps / goal : 0
          const fill = x.future ? 0 : fillFor(level)
          const strong = fill >= 55
          return (
            <button
              key={i}
              type="button"
              aria-label={`${when(x)}: ${text(x)}`}
              aria-pressed={i === at}
              onClick={() => {
                haptics.select()
                setPicked(i)
              }}
              className={`grid aspect-square place-items-center rounded-xl text-[0.8125rem] font-semibold tabular-nums outline-none transition-[box-shadow] focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                x.future ? 'bg-transparent text-ink-2 shadow-[inset_0_0_0_1px_var(--edge)]' : strong ? 'text-white' : 'text-ink'
              } ${i === at ? 'ring-2 ring-ink ring-offset-2 ring-offset-[var(--bg)]' : ''}`}
              style={x.future ? undefined : { background: fill === 0 ? 'var(--surface-2)' : `color-mix(in srgb, var(--h-activity) ${fill}%, var(--surface-2))` }}
            >
              {x.n}
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex items-center justify-end gap-2 text-[0.75rem] text-ink-2" aria-hidden="true">
        <span>Fewer steps</span>
        {[0, 0.3, 0.6, 0.9, 1.1].map((l) => (
          <i key={l} className="block size-3.5 rounded" style={{ background: l === 0 ? 'var(--surface-2)' : `color-mix(in srgb, var(--h-activity) ${fillFor(l)}%, var(--surface-2))` }} />
        ))}
        <span>Goal</span>
      </div>

      <p className="mt-3 text-[1.0625rem] font-medium text-ink" aria-live="polite">
        {chosen ? when(chosen) : 'This month'}
      </p>
      <p className="text-[0.9375rem] text-ink-2">{chosen ? text(chosen) : 'Tap a day.'}</p>
      {!none && (
        <p className="mt-2 text-[0.9375rem] text-ink-2">
          {met} of {past.length} {past.length === 1 ? 'day' : 'days'} reached the goal so far
          {best?.steps ? `. Best day: ${best.date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${Math.round(best.steps).toLocaleString()} steps.` : '.'}
        </p>
      )}
    </div>
  )
}
