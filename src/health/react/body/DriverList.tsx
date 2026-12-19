import { useState } from 'react'
import { haptics } from '../../core/haptics'
import type { Driver } from '../../data/drivers'
import { REGION } from '../../data/nutrients'
import type { RegionId } from '../../data/nutrients'
import { HealthIcon } from '../../ui/HealthIcon'

/**
 * Everything that is affecting the body, with its figure and the part it affects: sleep, walking, workouts, food, resting heart rate,
 * stress, blood oxygen and water, for whatever there is data for. Folded by default, so the card stays clear and the pointers on the body
 * do the telling; opened, it lists them all. A row takes you to the part it points at.
 */
export function DriverList({ drivers, onPick, defaultOpen = false }: { drivers: Driver[]; onPick: (region: RegionId) => void; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  if (!drivers.length) return null
  const watch = drivers.filter((x) => x.tone === 'watch').length
  return (
    <section aria-label="What is affecting your body">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          haptics.select()
          setOpen((o) => !o)
        }}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 text-left active:opacity-80"
      >
        <span className="text-sm font-semibold text-ink">What is affecting your body</span>
        <span className="flex shrink-0 items-center gap-1.5 text-sm text-ink-2">
          {watch ? `${watch} to look at` : 'All going well'}
          <HealthIcon name="chevron" size={16} className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />
        </span>
      </button>
      {open && (
        <ul className="mt-1.5">
          {drivers.map((x) => (
            <li key={x.id}>
              <button
                type="button"
                onClick={() => {
                  haptics.tap()
                  onPick(x.region)
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-1 text-left active:bg-surface-2"
              >
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
                  <HealthIcon name={x.icon} size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.9375rem] font-semibold text-ink">
                    {x.title} <span className="font-normal text-ink-2">· {REGION[x.region].label}</span>
                  </span>
                  <span className="block truncate text-[0.8125rem] text-ink-2">
                    {x.value} · {x.note}
                  </span>
                </span>
                <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${x.tone === 'watch' ? 'bg-[#f59e0b]' : 'bg-[#34d399]'}`} />
                <span className="sr-only">{x.tone === 'watch' ? 'Worth a look' : 'Going well'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
