import type { Transaction } from '../db/schema'
import { formatMoney } from '../db/money'
import { monthLabel } from '../insights/aggregates'
import { monthBreakdown } from '../insights/trends'
import { Icon } from '../ui/Icon'

export interface MonthRow {
  month: string
  /** How many transactions are in it, among the ones being looked at. */
  count: number
  spentMinor: number
  receivedMinor: number
  /** What was left from earlier months at the start of it; null when a filter is on, as that is no longer one month's whole story. */
  carriedInMinor: number | null
  /** What is left of it (carried in, plus received, less spent), 0 when it went over; null when a filter is on. */
  leftMinor: number | null
  /** More was spent than there was to spend (null when a filter is on). */
  overMinor: number | null
}

const sum = (rows: Transaction[]) => rows.reduce((a, t) => a + t.amountMinor, 0)

/**
 * One row for each month that has transactions, the latest first. With nothing narrowing the list, each month also says what it
 * started with from earlier months and what is left; with a search, a category or a type chosen, a month is only what matched.
 */
export function buildMonthRows(rows: Transaction[], all: { expenses: Transaction[]; income: Transaction[] }, narrowed: boolean): MonthRow[] {
  const byMonth = new Map<string, Transaction[]>()
  for (const t of rows) {
    const key = t.date.slice(0, 7)
    const list = byMonth.get(key)
    if (list) list.push(t)
    else byMonth.set(key, [t])
  }
  const months = [...byMonth.keys()].sort().reverse()
  if (months.length === 0) return []

  // The whole chain, month by month, from the first one money came in, up to the latest shown.
  const steps = narrowed ? new Map() : new Map(monthBreakdown(all.expenses, all.income, months[0]).steps.map((s) => [s.month, s]))
  return months.map((month) => {
    const list = byMonth.get(month)!
    const step = steps.get(month)
    const base = {
      month,
      count: list.length,
      spentMinor: sum(list.filter((t) => t.kind === 'expense')),
      receivedMinor: sum(list.filter((t) => t.kind === 'income')),
    }
    if (narrowed) return { ...base, carriedInMinor: null, leftMinor: null, overMinor: null }
    // A month before any money came in has nothing carried in.
    const carriedIn = step?.carriedInMinor ?? 0
    const had = carriedIn + base.receivedMinor
    return { ...base, carriedInMinor: carriedIn, leftMinor: Math.max(0, had - base.spentMinor), overMinor: Math.max(0, base.spentMinor - had) }
  })
}

interface Props {
  rows: MonthRow[]
  currency: string
  currentMonth: string
  /** Open the transactions of a month. */
  onOpen: (month: string) => void
}

/** One row for each month: what was spent in it, with what it started with, what came in and what is left. Tap one to see its transactions. */
export function MonthList({ rows, currency, currentMonth, onOpen }: Props) {
  const money = (m: number) => formatMoney(m, currency)
  // A bar's length is what was spent against what there was to spend; with nothing to compare, against the biggest month shown.
  const biggest = Math.max(...rows.map((r) => r.spentMinor), 1)

  return (
    <ul aria-label="Months" className="mt-4 space-y-3">
      {rows.map((r) => {
        const filtered = r.leftMinor === null
        const had = (r.carriedInMinor ?? 0) + r.receivedMinor
        const over = (r.overMinor ?? 0) > 0
        const share = filtered ? r.spentMinor / biggest : had > 0 ? Math.min(r.spentMinor / had, 1) : r.spentMinor > 0 ? 1 : 0
        const name = monthLabel(r.month)
        const stats: { key: string; label: string; value: string; tone?: string }[] = filtered
          ? [
              { key: 'count', label: 'Transactions', value: String(r.count) },
              { key: 'received', label: 'Received', value: money(r.receivedMinor), tone: r.receivedMinor > 0 ? 'text-good' : undefined },
            ]
          : [
              { key: 'carried', label: 'Carried in', value: money(r.carriedInMinor ?? 0) },
              { key: 'received', label: 'Received', value: money(r.receivedMinor), tone: r.receivedMinor > 0 ? 'text-good' : undefined },
              over
                ? { key: 'over', label: 'Over by', value: money(r.overMinor!), tone: 'text-critical' }
                : { key: 'left', label: r.month === currentMonth ? 'Left so far' : 'Left', value: money(r.leftMinor!), tone: 'text-good' },
            ]
        const summary = filtered
          ? `${name}. Spent ${money(r.spentMinor)}, received ${money(r.receivedMinor)}, ${r.count} ${r.count === 1 ? 'transaction' : 'transactions'}.`
          : `${name}. Spent ${money(r.spentMinor)}, carried in ${money(r.carriedInMinor ?? 0)}, received ${money(r.receivedMinor)}, ${over ? `over by ${money(r.overMinor!)}` : `${money(r.leftMinor!)} left`}.`
        return (
          <li key={r.month} data-month-row={r.month}>
            <button
              type="button"
              aria-label={`${summary} Show these transactions`}
              onClick={() => onOpen(r.month)}
              className="block w-full rounded-3xl bg-surface p-4 text-left shadow-[0_0_0_1px_var(--ring)] active:opacity-80"
            >
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-semibold leading-tight">{name}</span>
                  {r.month === currentMonth && <span className="block text-sm text-ink-2">This month</span>}
                </span>
                <span aria-hidden="true" className="shrink-0 text-ink-2">
                  <Icon name="chevRight" size={20} />
                </span>
              </span>

              <span className="mt-3 block text-sm text-ink-2">Spent</span>
              <span className="num block text-[clamp(1.5rem,7vw,1.875rem)] font-extrabold leading-none tracking-tight">{money(r.spentMinor)}</span>

              <span aria-hidden="true" className="mt-3 block h-2 overflow-hidden rounded-full bg-surface-2">
                <span data-bar className="block h-full rounded-full" style={{ width: `${Math.max(share * 100, r.spentMinor > 0 ? 2 : 0)}%`, background: over ? 'var(--critical)' : 'var(--accent)' }} />
              </span>

              <span className={`mt-3 grid gap-2 ${filtered ? 'grid-cols-2' : 'grid-cols-3'}`}>
                {stats.map((s) => (
                  <span key={s.key} data-stat={s.key} className="min-w-0 rounded-2xl bg-surface-2 px-2.5 py-2">
                    <span className="block text-sm leading-tight text-ink-2">{s.label}</span>
                    <span className={`num block truncate text-[0.9375rem] font-semibold leading-tight ${s.tone ?? ''}`}>{s.value}</span>
                  </span>
                ))}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
