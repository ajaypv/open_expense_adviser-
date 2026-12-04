import { useMemo } from 'react'
import { haptics } from '../../../core/haptics'
import type { AppData } from '../../../data/health'
import { nextUp } from '../../../data/nextUp'
import type { NextAction } from '../../../data/nextUp'
import { HealthIcon } from '../../../ui/HealthIcon'
import { bodyState } from '../../body/bodyState'
import { useHealth } from '../../HealthProvider'
import { useHealthUi } from '../../HealthUi'

/**
 * The third page of Home, "Next": what to do next, as a short list with a button on each thing that can be done from here (add a glass of
 * water, scan a meal, start a breathing break). The things worth doing now come first and are marked. No boxes: rows on the page, with a
 * hairline between them. When the day is in hand it says so, rather than leaving a gap.
 */
export function NextUp({ data }: { data: AppData }) {
  const { version } = useHealth()
  const { openSheet, setTab } = useHealthUi()
  const items = useMemo(() => {
    void version // a meal, a glass of water or a dose was logged: work it out again
    return nextUp(data, bodyState(data, 'overview').drivers)
  }, [data, version])
  const at = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

  const run = (kind: NextAction) => {
    haptics.tap()
    switch (kind) {
      case 'water':
        return openSheet('water')
      case 'meal':
        return openSheet('chat', { start: 'meal' })
      case 'breathe':
        return openSheet('breathing')
      case 'medicines':
        return openSheet('records')
      case 'food':
        return openSheet('food', { mode: 'search' })
      case 'activity':
        return setTab('activity')
      case 'sleep':
        return setTab('sleep')
    }
  }

  return (
    <section aria-label="What to do next" className="pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink">What to do next</h2>
        <span className="text-sm text-ink-2">{`As of ${at}`}</span>
      </div>

      {items.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-base font-semibold text-ink">You are all caught up</p>
          <p className="mt-1 text-sm text-ink-2">Nothing needs doing right now. This fills in again as the day goes on.</p>
        </div>
      ) : (
        <ul className="mt-2">
          {items.map((it) => (
            <li key={it.id} className="flex items-center gap-3 border-b border-line py-3.5 last:border-b-0">
              <span
                aria-hidden="true"
                className={`flex size-11 shrink-0 items-center justify-center rounded-full ${it.urgent ? 'bg-[color-mix(in_srgb,var(--pin-watch)_14%,transparent)] text-[var(--pin-watch)]' : 'bg-surface-2 text-ink'}`}
              >
                <HealthIcon name={it.icon} size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-[0.9375rem] font-semibold leading-snug text-ink">
                  {it.title}
                  {it.when && (
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${it.urgent ? 'bg-[color-mix(in_srgb,var(--pin-watch)_14%,transparent)] text-[var(--pin-watch)]' : 'bg-surface-2 text-ink-2'}`}>{it.when}</span>
                  )}
                </p>
                <p className="mt-0.5 text-sm leading-snug text-ink-2">{it.detail}</p>
              </div>
              {it.action && (
                <button
                  type="button"
                  onClick={() => run(it.action!.kind)}
                  className="min-h-10 shrink-0 rounded-full bg-surface-2 px-3.5 text-sm font-semibold text-ink active:opacity-80"
                >
                  {it.action.label}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
