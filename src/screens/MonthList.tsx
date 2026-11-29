import { SALARY_CATEGORY } from '../db/defaultCategories'
import { formatMoney } from '../db/money'
import type { Category, Transaction } from '../db/schema'
import { monthLabel, shiftMonth } from '../insights/aggregates'
import { monthBreakdown } from '../insights/trends'
import { Icon } from '../ui/Icon'

export interface MonthRow {
  month: string
  /** How many transactions are in it, among the ones being looked at. */
  count: number
  spentMinor: number
  /** Money received that was a salary, and every other kind of money in (refunds, gifts, interest, anything else). */
  salaryMinor: number
  otherInMinor: number
  /** What was left from earlier months at the start of it; null when a filter is on, as that is no longer one month's whole story. */
  carriedInMinor: number | null
  /** What is left of it (carried in, plus received, less spent), 0 when it went over; null when a filter is on. It goes on to the next month. */
  leftMinor: number | null
  /** More was spent than there was to spend (null when a filter is on). */
  overMinor: number | null
}

const sum = (rows: Transaction[]) => rows.reduce((a, t) => a + t.amountMinor, 0)

/**
 * One row for each month that has transactions, the latest first. With nothing narrowing the list, each month also says what it
 * started with from earlier months and what is left to carry on; with a search, a category or a type chosen, a month is only what
 * matched. Money in is told as salary and everything else.
 */
export function buildMonthRows(
  rows: Transaction[],
  all: { expenses: Transaction[]; income: Transaction[] },
  categoryById: Map<number, Category>,
  narrowed: boolean,
): MonthRow[] {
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
    const income = list.filter((t) => t.kind === 'income')
    const salaryMinor = sum(income.filter((t) => categoryById.get(t.categoryId)?.name === SALARY_CATEGORY))
    const base = {
      month,
      count: list.length,
      spentMinor: sum(list.filter((t) => t.kind === 'expense')),
      salaryMinor,
      otherInMinor: sum(income) - salaryMinor,
    }
    if (narrowed) return { ...base, carriedInMinor: null, leftMinor: null, overMinor: null }
    // A month before any money came in has nothing carried in.
    const carriedIn = step?.carriedInMinor ?? 0
    const had = carriedIn + base.salaryMinor + base.otherInMinor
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

type Line = { key: string; label: string; value: string; tone?: string; strong?: boolean; rule?: boolean }

/**
 * One row for each month, told as a sum: what it started with from earlier months, the salary and other money that came in, what
 * that left to spend, what was spent, and what is left to carry on to the next month (or how far over it went). Tap one to see its
 * transactions.
 */
export function MonthList({ rows, currency, currentMonth, onOpen }: Props) {
  const money = (m: number) => formatMoney(m, currency)
  // A bar's length is what was spent against what there was to spend; with nothing to compare, against the biggest month shown.
  const biggest = Math.max(...rows.map((r) => r.spentMinor), 1)

  return (
    <ul aria-label="Months" className="mt-4 space-y-3">
      {rows.map((r) => {
        const filtered = r.leftMinor === null
        const carried = r.carriedInMinor ?? 0
        const had = carried + r.salaryMinor + r.otherInMinor
        const over = (r.overMinor ?? 0) > 0
        const share = filtered ? r.spentMinor / biggest : had > 0 ? Math.min(r.spentMinor / had, 1) : r.spentMinor > 0 ? 1 : 0
        const name = monthLabel(r.month)
        const prevName = monthLabel(shiftMonth(r.month, -1)).split(' ')[0]
        const nextName = monthLabel(shiftMonth(r.month, 1)).split(' ')[0]
        const now = r.month === currentMonth

        const lines: Line[] = []
        if (filtered) {
          if (r.salaryMinor > 0) lines.push({ key: 'salary', label: 'Salary', value: `+${money(r.salaryMinor)}`, tone: 'text-good' })
          if (r.otherInMinor > 0) lines.push({ key: 'other', label: 'Other money in', value: `+${money(r.otherInMinor)}`, tone: 'text-good' })
          lines.push({ key: 'count', label: 'Transactions', value: String(r.count) })
        } else {
          if (carried > 0) lines.push({ key: 'carried', label: `Carried in from ${prevName}`, value: money(carried) })
          if (r.salaryMinor > 0) lines.push({ key: 'salary', label: 'Salary', value: `+${money(r.salaryMinor)}`, tone: 'text-good' })
          if (r.otherInMinor > 0) lines.push({ key: 'other', label: 'Other money in', value: `+${money(r.otherInMinor)}`, tone: 'text-good' })
          if (carried === 0 && r.salaryMinor === 0 && r.otherInMinor === 0) lines.push({ key: 'nothing', label: 'Nothing came in', value: money(0) })
          lines.push({ key: 'had', label: 'Had to spend', value: money(had), strong: true, rule: true })
          lines.push({ key: 'spent', label: 'Spent', value: `−${money(r.spentMinor)}` })
          lines.push(
            over
              ? { key: 'over', label: 'Over by', value: money(r.overMinor!), tone: 'text-critical', strong: true, rule: true }
              : { key: 'left', label: r.leftMinor! > 0 ? (now ? `Left so far, carries on to ${nextName}` : `Carries on to ${nextName}`) : 'Nothing left to carry on', value: money(r.leftMinor!), tone: r.leftMinor! > 0 ? 'text-good' : undefined, strong: true, rule: true },
          )
        }

        const summary = filtered
          ? `${name}. Spent ${money(r.spentMinor)}, received ${money(r.salaryMinor + r.otherInMinor)}, ${r.count} ${r.count === 1 ? 'transaction' : 'transactions'}.`
          : `${name}. Carried in ${money(carried)}, salary ${money(r.salaryMinor)}, other money in ${money(r.otherInMinor)}, spent ${money(r.spentMinor)}, ${over ? `over by ${money(r.overMinor!)}` : `${money(r.leftMinor!)} left to carry on`}.`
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
                  {now && <span className="block text-sm text-ink-2">This month</span>}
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

              <span className="mt-3 block rounded-2xl bg-surface-2 px-3.5 py-1.5">
                {lines.map((l) => (
                  <span
                    key={l.key}
                    data-line={l.key}
                    className={`flex items-baseline justify-between gap-3 py-1.5 ${l.rule ? 'mt-1 border-t border-line pt-2.5' : ''} ${l.strong ? 'font-semibold' : ''}`}
                  >
                    <span className={`min-w-0 ${l.strong ? '' : 'text-ink-2'}`}>{l.label}</span>
                    <span className={`num shrink-0 ${l.tone ?? ''}`}>{l.value}</span>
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
