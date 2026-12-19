import { lazy, Suspense, useMemo, useState } from 'react'
import { localDateString } from '../db/money'
import { monthOf, type MonthKey } from '../insights/aggregates'
import { placesIn, type Spot } from '../insights/places'
import type { useLedger } from '../data/useLedger'
import { MonthSwitcher } from '../ui/MonthSwitcher'

type Ledger = ReturnType<typeof useLedger>

const SpendMap = lazy(() => import('../ui/SpendMap').then((m) => ({ default: m.SpendMap })))

/**
 * The Map tab of the Money side: every place this month's spending was recorded, on the whole page. Month and category float over the map as
 * glass chips. Each place is a pin with what it came to; tapping one opens Activity on exactly the entries spent there. With no recorded places it
 * says how to start.
 */
export function MapScreen({ ledger, month, onMonth, today, onOpenSettings, onOpenPlace }: { ledger: Ledger; month: MonthKey; onMonth: (m: MonthKey) => void; today: Date; onOpenSettings: () => void; onOpenPlace: (spot: Spot) => void }) {
  const [category, setCategory] = useState<string | null>(null)
  const { expenses, categoryById, currency } = ledger
  const currentMonth = monthOf(localDateString(today))
  const activeMonths = useMemo(() => new Set(expenses.filter((t) => t.deletedAt === undefined).map((t) => monthOf(t.date))), [expenses])
  const all = useMemo(() => placesIn(expenses, month, categoryById), [expenses, month, categoryById])
  const hasAnyPlace = useMemo(() => expenses.some((t) => t.location !== undefined && t.deletedAt === undefined), [expenses])

  // The categories that have a place this month, the biggest first, as filters.
  const categories = useMemo(() => {
    const by = new Map<string, { name: string; color: string; total: number }>()
    for (const s of all) {
      const name = s.categoryName ?? 'Spending'
      const c = by.get(name) ?? { name, color: s.color, total: 0 }
      c.total += s.totalMinor
      by.set(name, c)
    }
    return [...by.values()].sort((a, b) => b.total - a.total).slice(0, 6)
  }, [all])
  const activeCategory = category && categories.some((c) => c.name === category) ? category : null
  const spots = useMemo(() => (activeCategory ? all.filter((s) => (s.categoryName ?? 'Spending') === activeCategory) : all), [all, activeCategory])

  return (
    <div className="absolute inset-0">
      {spots.length > 0 ? (
        <Suspense fallback={null}>
          <SpendMap page spots={spots} currency={currency} picked={null} onPick={() => {}} onOpen={onOpenPlace} />
        </Suspense>
      ) : (
        <div className="absolute inset-0 bg-surface-2" />
      )}

      <div className="pointer-events-none absolute inset-x-0 top-0 z-[7] flex items-center gap-2 overflow-x-auto px-3 pb-1 pt-3 [scrollbar-width:none]">
        <div className="pointer-events-auto shrink-0">
          <MonthSwitcher month={month} currentMonth={currentMonth} onChange={onMonth} activeMonths={activeMonths} />
        </div>
        {categories.length > 1 && (
          <div role="group" aria-label="Filter by category" className="pointer-events-auto flex shrink-0 gap-2">
            {[{ name: 'All', color: '' }, ...categories].map((c) => {
              const on = c.name === 'All' ? activeCategory === null : activeCategory === c.name
              return (
                <button
                  key={c.name}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(c.name === 'All' ? null : c.name)}
                  className={`glass-card glass-blur inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium outline-none focus-visible:ring-2 active:scale-95 ${on ? '!bg-[var(--ink)] !text-[var(--bg)]' : ''}`}
                >
                  {c.name !== 'All' && <span className="size-2 rounded-full" style={{ background: c.color }} aria-hidden="true" />}
                  {c.name}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {spots.length === 0 && (
        <div className="absolute inset-x-3 top-1/3 z-[6] mx-auto max-w-sm">
          <div className="glass-card rounded-3xl p-5 text-center">
            <p className="font-semibold">{hasAnyPlace ? `No places were recorded in this month.` : 'No places yet'}</p>
            <p className="mt-1 text-sm text-ink-2">
              {hasAnyPlace ? 'Pick another month above.' : 'Turn on “Record location” and each spending entry you add will be placed on this map. It stays on your phone.'}
            </p>
            {!hasAnyPlace && (
              <button type="button" onClick={onOpenSettings} className="mt-3 min-h-11 rounded-full bg-btn px-5 text-sm font-semibold text-btn-ink">
                Open Settings
              </button>
            )}
          </div>
        </div>
      )}

    </div>
  )
}
