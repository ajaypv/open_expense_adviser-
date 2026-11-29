import { Fragment, memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { LedgerTx } from '../data/buildLedger'
import { useDisplay } from '../data/display'
import type { useLedger } from '../data/useLedger'
import { formatMoney, localDateString, parseLocalDate, toMinor } from '../db/money'
import {
  deleteTransaction,
  deleteTransactions,
  duplicateTransaction,
  recategorizeTransactions,
  restoreTransaction,
  restoreTransactions,
} from '../db/repo'
import { db, type Transaction } from '../db/schema'
import {
  applyFilters,
  countActive,
  dayTotals,
  describeRange,
  matchesSearch,
  monthRange,
  NO_FILTERS,
  presetOf,
  presetRange,
  type ActivityFilters,
  type DatePreset,
  type KindFilter,
} from '../insights/filters'
import { monthLabel } from '../insights/aggregates'
import { newestFirst } from '../insights/order'
import { useBackClose } from '../ui/backStack'
import { categoryIcon } from '../ui/categoryIcon'
import { Icon } from '../ui/Icon'
import { PickerField } from '../ui/PickerField'
import { ScreenBar } from '../ui/ScreenBar'
import { ScreenSkeleton } from '../ui/ScreenSkeleton'
import { TxList } from '../ui/TxList'
import { buildMonthRows, MonthList } from './MonthList'
import { useToast } from '../ui/toast'

type Ledger = ReturnType<typeof useLedger>

interface Props {
  ledger: Ledger
  today: Date
  categoryFilter: number | null
  onCategoryFilter: (id: number | null) => void
  /** What to start on, such as the month a category was opened from on Home, or just the spending behind a figure there. */
  initialRange?: { from: string; to: string; kind?: KindFilter } | null
  onEdit: (tx: LedgerTx) => void
  /** The round Settings button at the top. */
  onOpenSettings?: () => void
  /** Opens your year as reels, from the round button beside Settings. */
  onOpenReels?: () => void
}

const PAGE = 80

const chip =
  'flex min-h-11 shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full bg-surface px-4 font-medium shadow-[0_0_0_1px_var(--ring)] ' +
  'aria-pressed:bg-btn aria-pressed:text-btn-ink aria-pressed:shadow-none'

const KINDS: { id: KindFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'expense', label: 'Spent' },
  { id: 'income', label: 'Received' },
  { id: 'transfer', label: 'Transfers' },
]

const WHEN: { id: DatePreset; label: string }[] = [
  { id: 'any', label: 'Any time' },
  { id: 'this-month', label: 'This month' },
  { id: 'last-month', label: 'Last month' },
  { id: 'last-30', label: 'Last 30 days' },
]

const field = 'mt-1 min-h-11 w-full rounded-xl bg-surface-2 shadow-[inset_0_0_0_1px_var(--edge)] px-3 focus-visible:outline-offset-0'

const sum = (rows: Transaction[]) => rows.reduce((acc, t) => acc + t.amountMinor, 0)
// Transfers move money between your own accounts, so they are neither sent nor received.
const sentOf = (rows: Transaction[]) => sum(rows.filter((t) => t.kind === 'expense'))
const receivedOf = (rows: Transaction[]) => sum(rows.filter((t) => t.kind === 'income'))

// Intl formatters are slow to build; make each once and reuse it for every day heading.
let longDay: Intl.DateTimeFormat | undefined
let shortDay: Intl.DateTimeFormat | undefined

/** "Today" and "Yesterday" get the full date beside them; any other day is its own date. */
function dayHeading(date: string, today: Date): { label: string; detail: string | null } {
  const day = parseLocalDate(date)
  const full = (longDay ??= new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' })).format(day)
  const todayKey = localDateString(today)
  const yesterdayKey = localDateString(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1))
  if (date === todayKey) return { label: 'Today', detail: full }
  if (date === yesterdayKey) return { label: 'Yesterday', detail: full }
  // Older days: weekday and date in the heading itself, plus the year once it isn't this year.
  const sameYear = day.getFullYear() === today.getFullYear()
  return {
    label: sameYear
      ? full
      : (shortDay ??= new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })).format(day),
    detail: null,
  }
}

const parseAmount = (text: string): number | null => {
  const n = Number(text.replace(/,/g, ''))
  return text.trim() !== '' && Number.isFinite(n) && n >= 0 ? toMinor(n) : null
}

export const Activity = memo(function Activity({ ledger, today, categoryFilter, onCategoryFilter, initialRange = null, onEdit, onOpenSettings, onOpenReels }: Props) {
  const { txs, categories, categoryById, accountById, expenseCategories, currency } = ledger
  useDisplay() // amounts are masked or regrouped by display settings, so redraw when they change
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [filters, setFilters] = useState<ActivityFilters>(() => ({ ...NO_FILTERS, from: initialRange?.from ?? '', to: initialRange?.to ?? '', kind: initialRange?.kind ?? 'all' }))
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [minText, setMinText] = useState('')
  const [maxText, setMaxText] = useState('')
  const [selecting, setSelecting] = useState(false)
  // Two ways to look: the list of transactions as it always was, or one row for each month, with what was spent in it, what it
  // started with, what came in and what is left. A month's row opens that month's transactions.
  const [view, setView] = useState<'list' | 'month'>('list')
  // The timeline: each month's spending adding up as the list goes, with a total at the top of every month.
  const [timeline, setTimeline] = useState(false)
  const currentMonth = localDateString(today).slice(0, 7)
  // Back closes the filters, and then leaves select mode, before it leaves the screen.
  useBackClose(filtersOpen, () => setFiltersOpen(false))
  useBackClose(selecting, endSelecting)
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const chipRow = useRef<HTMLDivElement>(null)

  // Only offer categories that have expenses (most used first), plus the active one.
  const usedCategories = useMemo(() => {
    const counts = new Map<number, number>()
    for (const t of txs) counts.set(t.categoryId, (counts.get(t.categoryId) ?? 0) + 1)
    return categories
      .filter((c) => counts.has(c.id) || c.id === categoryFilter)
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
  }, [txs, categories, categoryFilter])

  // A filter chosen elsewhere (e.g. from Home) may sit off-screen; bring its chip into view.
  useEffect(() => {
    const row = chipRow.current
    const active = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!row || !active) return
    const left = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    row.scrollTo({ left: Math.max(0, left), behavior: reduce ? 'auto' : 'smooth' })
  }, [categoryFilter])

  // Sorted once per data change, and the lowercase search text built once per data change, so a
  // keystroke only filters; it never re-sorts or re-lowercases thousands of rows.
  const sorted = useMemo(() => [...txs].sort(newestFirst), [txs])
  // The box updates immediately; the list catches up when the device has a moment to spare.
  const deferredQuery = useDeferredValue(query)
  const searching = deferredQuery.trim() !== ''
  // What a search looks through: who, what, where, how, and the amount as typed (450, 1250.5).
  const searchText = useMemo(
    () =>
      searching
        ? new Map(
            txs.map((t) => [
              t.id,
              [
                t.merchant,
                t.note,
                categoryById.get(t.categoryId)?.name ?? '',
                accountById.get(t.accountId ?? -1)?.name ?? '',
                t.paymentMethod,
                String(t.amountMinor / 100),
                t.originalMinor !== undefined ? String(t.originalMinor / 100) : '',
              ]
                .join(' ')
                .toLowerCase(),
            ]),
          )
        : null,
    [searching, txs, categoryById, accountById],
  )
  // The months run through all time, so any dates chosen are put aside while they show, and come back with the list.
  const inForce = useMemo(() => (view === 'month' ? { ...filters, from: '', to: '' } : filters), [filters, view])
  const filtered = useMemo(
    () =>
      applyFilters(sorted, inForce).filter(
        (t) => (categoryFilter === null || t.categoryId === categoryFilter) && (!searchText || matchesSearch(searchText.get(t.id) ?? '', deferredQuery)),
      ),
    [sorted, searchText, deferredQuery, categoryFilter, inForce],
  )

  // A day's total counts the whole day, not just the rows on screen so far.
  const totals = useMemo(() => dayTotals(filtered), [filtered])
  // With a search, a category or a type or amount chosen, a month is only what matched, so it no longer says what it carried in or left.
  const narrowed = searching || categoryFilter !== null || filters.kind !== 'all' || filters.minMinor !== null || filters.maxMinor !== null
  const monthRows = useMemo(
    () => (view === 'month' ? buildMonthRows(filtered, { expenses: ledger.expenses, income: ledger.income }, categoryById, narrowed) : []),
    [view, filtered, ledger.expenses, ledger.income, categoryById, narrowed],
  )

  // A selection only means what can be seen: rows a filter or a search has hidden drop out of it.
  const visibleIds = useMemo(() => new Set(filtered.map((t) => t.id)), [filtered])
  const chosen = useMemo(() => new Set([...picked].filter((id) => visibleIds.has(id))), [picked, visibleIds])

  const groups = useMemo(() => {
    const map = new Map<string, LedgerTx[]>()
    for (const t of filtered.slice(0, limit)) {
      const day = map.get(t.date)
      if (day) day.push(t)
      else map.set(t.date, [t])
    }
    return [...map]
  }, [filtered, limit])

  // Days gathered into their months, for the timeline's month headings.
  const blocks = useMemo(() => {
    const out: [string, typeof groups][] = []
    for (const g of groups) {
      const month = g[0].slice(0, 7)
      const last = out.at(-1)
      if (last && last[0] === month) last[1].push(g)
      else out.push([month, [g]])
    }
    return out
  }, [groups])

  // What the timeline shows, worked out on everything the filters let through (not only the rows on screen): each month's spending and
  // money received, and for each purchase what the month had added up to by then (the list runs newest first, so oldest is counted first).
  const timelineData = useMemo(() => {
    if (!timeline || view !== 'list') return null
    const spent = new Map<string, number>()
    const received = new Map<string, number>()
    for (const t of filtered) {
      const m = t.date.slice(0, 7)
      if (t.kind === 'expense') spent.set(m, (spent.get(m) ?? 0) + t.amountMinor)
      else if (t.kind === 'income') received.set(m, (received.get(m) ?? 0) + t.amountMinor)
    }
    const so = new Map<string, number>()
    const running = new Map<number, { totalMinor: number; share: number }>()
    for (let i = filtered.length - 1; i >= 0; i--) {
      const t = filtered[i]
      if (t.kind !== 'expense') continue
      const m = t.date.slice(0, 7)
      const total = (so.get(m) ?? 0) + t.amountMinor
      so.set(m, total)
      running.set(t.id, { totalMinor: total, share: total / (spent.get(m) || 1) })
    }
    return { spent, received, running }
  }, [timeline, view, filtered])

  const activeFilters = countActive(view === 'month' ? { ...filters, from: '', to: '' } : filters)
  const amountConflict = filters.minMinor !== null && filters.maxMinor !== null && filters.minMinor > filters.maxMinor
  const whenNow = presetOf(filters, today)

  // What is narrowing the list, each with its own way to take it off.
  const inUse: { key: string; label: string; clear: () => void }[] = []
  if (filters.kind !== 'all') inUse.push({ key: 'kind', label: KINDS.find((k) => k.id === filters.kind)!.label, clear: () => patch({ kind: 'all' }) })
  if (view === 'list' && (filters.from || filters.to)) inUse.push({ key: 'date', label: describeRange(filters.from, filters.to, today), clear: () => patch({ from: '', to: '' }) })
  if (filters.minMinor !== null || filters.maxMinor !== null) {
    const { minMinor: lo, maxMinor: hi } = filters
    inUse.push({
      key: 'amount',
      label: lo !== null && hi !== null ? `${formatMoney(lo, currency)} to ${formatMoney(hi, currency)}` : lo !== null ? `At least ${formatMoney(lo, currency)}` : `Up to ${formatMoney(hi!, currency)}`,
      clear: () => {
        patch({ minMinor: null, maxMinor: null })
        setMinText('')
        setMaxText('')
      },
    })
  }

  function patch(next: Partial<ActivityFilters>) {
    setFilters((f) => ({ ...f, ...next }))
    setLimit(PAGE)
  }

  function clearAll() {
    setQuery('')
    setFilters(NO_FILTERS)
    setMinText('')
    setMaxText('')
    onCategoryFilter(null)
  }

  /* ----- swipe actions ----- */
  const onCopy = useCallback(
    async (tx: LedgerTx) => {
      // Copy the stored row, not the converted one the screens see, so the currency and amount stay as paid.
      const raw = await db.transactions.get(tx.id)
      if (!raw) return
      const id = await duplicateTransaction(raw)
      toast({ message: 'Copied to today', actionLabel: 'Undo', onAction: () => void deleteTransaction(id), icon: 'copy' })
    },
    [toast],
  )
  const onDelete = useCallback(
    async (tx: LedgerTx) => {
      const removed = await deleteTransaction(tx.id)
      toast({ message: 'Transaction deleted', actionLabel: 'Undo', onAction: () => removed && void restoreTransaction(removed), icon: 'trash' })
    },
    [toast],
  )
  const swipe = useMemo(() => ({ onCopy: (t: LedgerTx) => void onCopy(t), onDelete: (t: LedgerTx) => void onDelete(t) }), [onCopy, onDelete])

  /* ----- select mode ----- */
  const toggle = useCallback((id: number) => {
    setPicked((p) => {
      const next = new Set(p)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }, [])
  const selection = useMemo(() => (selecting ? { ids: chosen, onToggle: toggle } : null), [selecting, chosen, toggle])

  function selectAll() {
    setPicked(new Set(filtered.map((t) => t.id)))
  }

  function endSelecting() {
    setSelecting(false)
    setPicked(new Set())
  }

  async function deleteSelected() {
    const ids = [...chosen]
    if (ids.length === 0) return
    const rows = await deleteTransactions(ids)
    endSelecting()
    toast({
      message: `Deleted ${rows.length} transaction${rows.length === 1 ? '' : 's'}`,
      actionLabel: 'Undo',
      onAction: () => void restoreTransactions(rows),
    })
  }

  async function moveSelected(categoryId: number) {
    // Only spending has a category you can change; received money and transfers stay as they are.
    const rows = txs.filter((t) => chosen.has(t.id) && t.kind === 'expense')
    if (rows.length === 0) {
      toast({ message: 'Only spending can be moved to a category.' })
      return
    }
    const left = chosen.size - rows.length
    const before = new Map<number, number[]>()
    for (const t of rows) before.set(t.categoryId, [...(before.get(t.categoryId) ?? []), t.id])
    await recategorizeTransactions(rows.map((t) => t.id), categoryId)
    endSelecting()
    toast({
      message: `Moved ${rows.length} to ${categoryById.get(categoryId)?.name ?? 'the category'}${left > 0 ? `. Left ${left} received or transfer as it was.` : ''}`,
      actionLabel: 'Undo',
      onAction: () => void Promise.all([...before].map(([was, ids]) => recategorizeTransactions(ids, was))),
    })
  }

  if (ledger.loading) return <ScreenSkeleton label="Activity" />

  return (
    <div className="pb-6">
      <ScreenBar title="Activity" onOpenSettings={onOpenSettings} onOpenReels={onOpenReels} />

      {/* Search and filters scroll with the list so they never cover it. */}
      <div className="relative mt-5">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">
          <Icon name="search" size={20} />
        </span>
        <label htmlFor="search" className="sr-only">
          Search transactions
        </label>
        <input
          id="search"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setLimit(PAGE)
          }}
          placeholder="Search merchant, note, category or amount"
          className="min-h-12 w-full rounded-2xl bg-surface pl-11 pr-11 shadow-[0_0_0_1px_var(--ring)] [&::-webkit-search-cancel-button]:appearance-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-ink-2"
          >
            <Icon name="close" size={18} />
          </button>
        )}
      </div>

      {txs.length > 0 && (
        <div role="radiogroup" aria-label="View" className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-surface-2 p-1">
          {(
            [
              { id: 'list', label: 'Transactions' },
              { id: 'month', label: 'Month' },
            ] as const
          ).map((v) => (
            <label
              key={v.id}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-full px-1 font-medium has-[:checked]:bg-btn has-[:checked]:text-btn-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
            >
              <input
                type="radio"
                name="activity-view"
                className="sr-only"
                checked={view === v.id}
                onChange={() => {
                  setView(v.id)
                  setLimit(PAGE)
                  endSelecting()
                }}
              />
              {v.label}
            </label>
          ))}
        </div>
      )}

      {/* py-0.5 stops the scroller clipping each button's 1px border; the right edge fades to hint that the row scrolls. */}
      <div className="relative -mx-5 mt-3 flex snap-x snap-proximity scroll-px-5 items-center gap-2 overflow-x-auto px-5 py-0.5 [mask-image:linear-gradient(to_right,black_calc(100%-1.25rem),transparent)]">
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="filters-panel"
          onClick={() => setFiltersOpen((o) => !o)}
          className="flex min-h-11 shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full bg-surface px-4 font-medium shadow-[0_0_0_1px_var(--ring)]"
        >
          <Icon name="filter" size={18} />
          Filters
          {activeFilters > 0 && (
            <span className="flex size-6 items-center justify-center rounded-full bg-btn text-sm text-btn-ink">
              <span className="sr-only">{activeFilters} on, </span>
              {activeFilters}
            </span>
          )}
        </button>
        <button
          type="button"
          aria-pressed={selecting}
          onClick={() => (selecting ? endSelecting() : setSelecting(true))}
          disabled={txs.length === 0 || view === 'month'}
          className="min-h-11 shrink-0 snap-start whitespace-nowrap rounded-full bg-surface px-4 font-medium shadow-[0_0_0_1px_var(--ring)] aria-pressed:bg-btn aria-pressed:text-btn-ink aria-pressed:shadow-none disabled:opacity-40"
        >
          {selecting ? 'Cancel' : 'Select'}
        </button>
        {view === 'list' && (
          <button
            type="button"
            aria-pressed={timeline}
            onClick={() => setTimeline((o) => !o)}
            disabled={txs.length === 0}
            className="flex min-h-11 shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full bg-surface px-4 font-medium shadow-[0_0_0_1px_var(--ring)] aria-pressed:bg-btn aria-pressed:text-btn-ink aria-pressed:shadow-none disabled:opacity-40"
          >
            <Icon name="bars" size={18} />
            Timeline
          </button>
        )}

        {/* The quick dates sit right beside them, set off by a thin line. */}
        {view === 'list' && (
          <div role="group" aria-label="Filter by date" className="flex shrink-0 items-center gap-2 border-l border-line pl-2">
            {WHEN.map((w) => (
              <button key={w.id} type="button" aria-pressed={whenNow === w.id} onClick={() => patch(presetRange(w.id, today))} className={chip}>
                {w.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {filtersOpen && (
        <section id="filters-panel" aria-label="Filters" className="mt-3 space-y-4 rounded-3xl bg-surface p-4 shadow-[0_0_0_1px_var(--ring)]">
          <div role="radiogroup" aria-label="Type" className="grid grid-cols-4 gap-1 rounded-full bg-surface-2 p-1">
            {KINDS.map((k) => (
              <label
                key={k.id}
                className="flex min-h-11 cursor-pointer items-center justify-center rounded-full px-1 text-sm font-medium has-[:checked]:bg-btn has-[:checked]:text-btn-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
              >
                <input type="radio" name="kind-filter" className="sr-only" checked={filters.kind === k.id} onChange={() => patch({ kind: k.id })} />
                {k.label}
              </label>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {view === 'list' && (
              <>
                <div>
                  <label htmlFor="f-from" className="text-sm text-ink-2">
                    From date
                  </label>
                  <input id="f-from" type="date" max={filters.to || undefined} value={filters.from} onChange={(e) => patch({ from: e.target.value })} className={field} />
                </div>
                <div>
                  <label htmlFor="f-to" className="text-sm text-ink-2">
                    To date
                  </label>
                  <input id="f-to" type="date" min={filters.from || undefined} value={filters.to} onChange={(e) => patch({ to: e.target.value })} className={field} />
                </div>
              </>
            )}
            <div>
              <label htmlFor="f-min" className="text-sm text-ink-2">
                Smallest ({currency})
              </label>
              <input
                id="f-min"
                inputMode="decimal"
                autoComplete="off"
                placeholder="Any"
                value={minText}
                onChange={(e) => {
                  setMinText(e.target.value)
                  patch({ minMinor: parseAmount(e.target.value) })
                }}
                className={field}
              />
            </div>
            <div>
              <label htmlFor="f-max" className="text-sm text-ink-2">
                Largest ({currency})
              </label>
              <input
                id="f-max"
                inputMode="decimal"
                autoComplete="off"
                placeholder="Any"
                value={maxText}
                onChange={(e) => {
                  setMaxText(e.target.value)
                  patch({ maxMinor: parseAmount(e.target.value) })
                }}
                className={field}
              />
            </div>
          </div>

          {amountConflict && (
            <p role="alert" className="flex items-center gap-2 text-critical">
              <Icon name="warn" size={18} />
              The smallest amount is above the largest, so nothing can match.
            </p>
          )}

          {activeFilters > 0 && (
            <button
              type="button"
              onClick={() => {
                setFilters(NO_FILTERS)
                setMinText('')
                setMaxText('')
              }}
              className="min-h-11 rounded-full font-medium underline underline-offset-2"
            >
              Clear filters
            </button>
          )}
        </section>
      )}

      {/* py-0.5 stops the scroller clipping each chip's 1px border; the right edge fades to hint
          that the row scrolls, and the fade ends where the side padding does. */}
      <div
        ref={chipRow}
        role="group"
        aria-label="Filter by category"
        className="relative -mx-5 mt-3 flex snap-x snap-proximity scroll-px-5 gap-2 overflow-x-auto px-5 py-0.5 [mask-image:linear-gradient(to_right,black_calc(100%-1.25rem),transparent)]"
      >
        <button type="button" aria-pressed={categoryFilter === null} onClick={() => onCategoryFilter(null)} className={chip}>
          All
        </button>
        {usedCategories.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={categoryFilter === c.id}
            onClick={() => onCategoryFilter(categoryFilter === c.id ? null : c.id)}
            className={`${chip} pl-2`}
          >
            <span
              aria-hidden="true"
              data-icon={categoryIcon(c.name)}
              className="flex size-7 items-center justify-center rounded-full text-ink"
              style={{ background: `color-mix(in oklab, ${c.color} 22%, var(--surface))` }}
            >
              <Icon name={categoryIcon(c.name)} size={15} />
            </span>
            {c.name}
          </button>
        ))}
      </div>

      {inUse.length > 0 && (
        <ul aria-label="Filters in use" className="mt-3 flex flex-wrap gap-2">
          {inUse.map((f) => (
            <li key={f.key}>
              <button
                type="button"
                onClick={f.clear}
                aria-label={`Remove ${f.label} filter`}
                className="flex min-h-11 items-center gap-2 rounded-full bg-surface-2 pl-4 pr-3 font-medium"
              >
                {f.label}
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {view === 'list' && filtered.length > 0 && (
        <p className="mt-4 px-1 text-[1.0625rem] leading-[1.6] text-ink-2" aria-live="polite">
          {filtered.every((t) => t.kind === 'transfer') ? (
            <>
              {`${filtered.length} ${filtered.length === 1 ? 'transfer' : 'transfers'}:`} <b className="num text-ink">{formatMoney(sum(filtered), currency)}</b> moved
            </>
          ) : (
            <>
              {filtered.length} {filtered.length === 1 ? 'transaction' : 'transactions'}:{' '}
              <b className="num text-ink">{formatMoney(sentOf(filtered), currency)}</b> spent
              {receivedOf(filtered) > 0 && (
                <>
                  , <b className="num text-good">{formatMoney(receivedOf(filtered), currency)}</b> received
                </>
              )}
            </>
          )}
        </p>
      )}

      {txs.length === 0 ? (
        <p className="mt-8 text-lg text-ink-2">Nothing here yet. Type something like “450 lunch at Cafe” in the bar below.</p>
      ) : filtered.length === 0 ? (
        <p className="mt-8 text-lg text-ink-2">
          {query.trim() ? `No transactions match “${query.trim()}”.` : 'No transactions match.'}{' '}
          <button type="button" className="font-medium text-ink underline underline-offset-2" onClick={clearAll}>
            Clear search and filters
          </button>
        </p>
      ) : view === 'month' ? (
        <MonthList
          rows={monthRows}
          currency={currency}
          currentMonth={currentMonth}
          onOpen={(month) => {
            // A month's row opens that month's transactions, with its dates as the dates chosen.
            patch(monthRange(month))
            setView('list')
            window.scrollTo({ top: 0 })
          }}
        />
      ) : (
        <div>
          {blocks.map(([month, days]) => {
            const body = days.map(([date, rows]) => {
            const heading = dayHeading(date, today)
            const { spentMinor: sent, receivedMinor: received } = totals.get(date) ?? { spentMinor: 0, receivedMinor: 0 }
            return (
              <section
                key={date}
                aria-label={heading.label}
                className="mt-6 [contain-intrinsic-size:auto_9rem] [content-visibility:auto]"
              >
                <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
                  <h2 className="min-w-0 font-semibold">
                    {heading.label}
                    {heading.detail && <span className="ml-2 text-sm font-normal text-ink-2">{heading.detail}</span>}
                  </h2>
                  <p className="shrink-0 text-[0.9375rem] text-ink-2">
                    {sent > 0 && (
                      <>
                        <span className="sr-only">Spent </span>
                        <span className="num text-ink">{formatMoney(sent, currency)}</span>
                      </>
                    )}
                    {received > 0 && (
                      <span className={`num text-good ${sent > 0 ? 'ml-2' : ''}`}>
                        <span className="sr-only">Received </span>+{formatMoney(received, currency)}
                      </span>
                    )}
                  </p>
                </div>
                <TxList
                  rows={rows}
                  categoryById={categoryById}
                  accountById={accountById}
                  currency={currency}
                  showTime
                  onEdit={onEdit}
                  selection={selection}
                  swipe={swipe}
                  running={timelineData?.running}
                />
              </section>
            )
            })
            if (!timelineData) return <Fragment key={month}>{body}</Fragment>
            const spent = timelineData.spent.get(month) ?? 0
            const got = timelineData.received.get(month) ?? 0
            return (
              <div key={month}>
                {/* Sticks to the top while that month's days scroll past, so the month's total is always in sight. */}
                <div className="sticky top-0 z-10 -mx-5 mt-4 flex items-baseline justify-between gap-3 border-b border-line bg-[var(--bg)] px-5 py-2.5">
                  <h2 className="min-w-0 font-semibold">{monthLabel(month)}</h2>
                  <p className="shrink-0 text-right">
                    <span className="num font-semibold">
                      <span className="sr-only">Spent </span>
                      {formatMoney(spent, currency)}
                    </span>
                    <span className="ml-1.5 text-sm text-ink-2">spent</span>
                    {got > 0 && (
                      <span className="num block text-sm text-good">
                        <span className="sr-only">Received </span>+{formatMoney(got, currency)} received
                      </span>
                    )}
                  </p>
                </div>
                {body}
              </div>
            )
          })}
          {filtered.length > limit && (
            <>
              <p className="mt-6 text-center text-ink-2">{`Showing ${limit} of ${filtered.length}`}</p>
              <button
                type="button"
                onClick={() => setLimit((l) => l + PAGE)}
                className="mt-2 min-h-12 w-full rounded-full bg-surface font-medium shadow-[0_0_0_1px_var(--ring)]"
              >
                Show more
              </button>
            </>
          )}
        </div>
      )}

      {selecting && (
        <div className="sticky bottom-3 z-10 mt-6 flex flex-wrap items-center gap-2 rounded-3xl bg-btn p-2 pl-4 text-btn-ink shadow-lg">
          <span aria-live="polite" className="mr-auto text-sm font-medium">
            {chosen.size === 0 ? 'Tap rows to select' : `${chosen.size} selected`}
          </span>
          <label htmlFor="bulk-category" className="sr-only">
            Move selected to a category
          </label>
          <PickerField
            id="bulk-category"
            title="Move selected to"
            value={null}
            placeholder="Move to…"
            disabled={chosen.size === 0}
            options={expenseCategories.map((c) => ({ value: c.id, label: c.name }))}
            onChange={(id) => void moveSelected(id)}
            className="min-h-11 rounded-full bg-btn-ink/15 px-4 text-sm font-medium text-btn-ink"
          />
          {filtered.length > 0 && chosen.size < filtered.length && (
            <button type="button" onClick={selectAll} className="min-h-11 rounded-full bg-btn-ink/15 px-4 text-sm font-semibold">
              {`Select all ${filtered.length}`}
            </button>
          )}
          <button
            type="button"
            disabled={chosen.size === 0}
            onClick={() => void deleteSelected()}
            className="min-h-11 rounded-full bg-btn-ink/15 px-4 text-sm font-semibold disabled:opacity-40"
          >
            Delete
          </button>
          <button type="button" onClick={endSelecting} className="min-h-11 rounded-full px-3 text-sm font-semibold underline underline-offset-2">
            Done
          </button>
        </div>
      )}
    </div>
  )
})
