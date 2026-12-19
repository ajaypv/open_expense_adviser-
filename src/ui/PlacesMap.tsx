import { lazy, Suspense, useState } from 'react'
import { formatMoney } from '../db/money'
import type { Spot } from '../insights/places'
import { PlacesGlobe } from './PlacesGlobe'

// MapLibre and its styles arrive only with this section, and the map opens as soon as the section does.
const SpendMap = lazy(() => import('./SpendMap').then((m) => ({ default: m.SpendMap })))

interface Props {
  spots: Spot[]
  currency: string
  /** For the list's name: "Places in October". */
  monthName: string
}

/**
 * Where the month's spending was recorded: the map, always open, with the biggest places as a list under it and the globe to turn.
 * The map's pictures come from OpenFreeMap, so it learns roughly which area is being looked at; nothing from your transactions is sent.
 */
export function PlacesMap({ spots, currency, monthName }: Props) {
  // The place picked in the list or on the map, which the other two follow.
  const [picked, setPicked] = useState<string | null>(null)
  const pickedKey = spots.some((s) => s.key === picked) ? picked : null

  return (
    <div className="mt-3">
      <Suspense fallback={<div className="h-80 rounded-[1.75rem] bg-surface-2" />}>
        <SpendMap spots={spots} currency={currency} picked={pickedKey} onPick={setPicked} />
      </Suspense>
      <p className="mt-2 text-sm text-ink-2">Its pictures come from OpenFreeMap, which learns roughly which area you look at. Nothing from your transactions is sent.</p>

      <ul aria-label={`Places in ${monthName}`} className="mt-3 divide-y divide-line rounded-3xl bg-surface px-4 shadow-[0_0_0_1px_var(--ring)]">
        {spots.slice(0, 5).map((s) => (
          <li key={s.key}>
            <button
              type="button"
              aria-pressed={s.key === pickedKey}
              aria-label={`${s.name}, ${s.count} ${s.count === 1 ? 'time' : 'times'}, ${formatMoney(s.totalMinor, currency)}. Show on the map and the globe`}
              onClick={() => setPicked(s.key === pickedKey ? null : s.key)}
              className="flex min-h-14 w-full items-center gap-3 py-3 text-left"
            >
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{s.name}</span>
                <span className="block text-sm text-ink-2">{`${s.count} ${s.count === 1 ? 'time' : 'times'}`}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{formatMoney(s.totalMinor, currency)}</span>
            </button>
          </li>
        ))}
      </ul>

      <PlacesGlobe spots={spots} currency={currency} focusKey={pickedKey} />
    </div>
  )
}
