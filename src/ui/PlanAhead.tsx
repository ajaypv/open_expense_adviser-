import { useMemo } from 'react'
import type { useLedger } from '../data/useLedger'
import { formatMoney, localDateString, parseLocalDate } from '../db/money'
import type { RecurringTag } from '../db/schema'
import { monthLabel, shiftMonth } from '../insights/aggregates'
import { tagOf, upcomingPayments, type UpcomingPayment } from '../insights/upcoming'
import { BrandMark, brandOf } from './brands'
import { categoryIcon } from './categoryIcon'
import { Icon, type IconName } from './Icon'
import { HORIZON_DAYS } from './planAheadCards'
import { paymentName, signedAmount } from './upcomingText'

type Ledger = ReturnType<typeof useLedger>

interface Props {
  ledger: Ledger
  today: Date
  /** Opens the whole plan on a page of its own. */
  onOpen?: () => void
  /** With nothing set up, a quiet line that leads to adding the first regular payment; without it there is nothing to show. */
  onSetUp?: () => void
}

const WEEKDAY_FMT = new Intl.DateTimeFormat(undefined, { weekday: 'long' })
const MONTH_FMT = new Intl.DateTimeFormat(undefined, { month: 'long' })

/** Formats a YYYY-MM-DD key as "Wednesday, 1 July" to stay readable across locales. */
function fullDayLabel(dateKey: string): string {
  const d = parseLocalDate(dateKey)
  return `${WEEKDAY_FMT.format(d)}, ${d.getDate()} ${MONTH_FMT.format(d)}`
}

interface VisualSpec {
  icon: IconName
  bg: string
}

const MATCHERS: { test: RegExp; visual: VisualSpec }[] = [
  { test: /\b(rent|house|housing|home|lease|mortgage|maintenance|society)\b/i, visual: { icon: 'home', bg: 'linear-gradient(145deg, #5ccfc4, #289e9a)' } },
  { test: /\b(phone|mobile|recharge|sim|postpaid|prepaid|dth|telecom)\b/i, visual: { icon: 'recharge', bg: 'linear-gradient(145deg, #7f8ea3, #4a5568)' } },
  { test: /\b(electric|electricity|power|eb|bescom|water|gas|utility|utilities|wifi|internet|broadband|fiber)\b/i, visual: { icon: 'bolt', bg: 'linear-gradient(145deg, #f8c65a, #e29524)' } },
  { test: /\b(gym|fitness|yoga|workout|health|club|pilates|crossfit|medic|doctor|pharmacy|hospital)\b/i, visual: { icon: 'heart', bg: 'linear-gradient(145deg, #f28477, #d94d4d)' } },
  { test: /\b(emi|loan|instal|credit|card)\b/i, visual: { icon: 'emi', bg: 'linear-gradient(145deg, #9b8cf5, #6752dc)' } },
  { test: /\b(car|bike|fuel|petrol|diesel|transport|metro|commute|parking|toll|insurance)\b/i, visual: { icon: 'car', bg: 'linear-gradient(145deg, #6bb6f5, #2f7fd9)' } },
  { test: /\b(food|dining|meal|tiffin|coffee|restaurant)\b/i, visual: { icon: 'utensils', bg: 'linear-gradient(145deg, #f7a26a, #e06a2b)' } },
  { test: /\b(grocer|milk|water can|supermarket|mart)\b/i, visual: { icon: 'cart', bg: 'linear-gradient(145deg, #67cf95, #269c5f)' } },
  { test: /\b(salary|income|payroll|dividend|stipend)\b/i, visual: { icon: 'arrowDown', bg: 'linear-gradient(145deg, #52c98d, #1f8e59)' } },
]

function visualForPayment(tag: RecurringTag, name: string, categoryName?: string): VisualSpec {
  const hay = `${name} ${categoryName ?? ''}`
  for (const m of MATCHERS) {
    if (m.test.test(hay)) return m.visual
  }
  switch (tag) {
    case 'loan':
      return { icon: 'emi', bg: 'linear-gradient(145deg, #9b8cf5, #6752dc)' }
    case 'autopay':
      return { icon: 'autopay', bg: 'linear-gradient(145deg, #6bb6f5, #2f7fd9)' }
    case 'subscription':
      return { icon: 'repeat', bg: 'linear-gradient(145deg, #8b8df0, #595cd6)' }
    case 'income':
      return { icon: 'arrowDown', bg: 'linear-gradient(145deg, #52c98d, #1f8e59)' }
    case 'bill':
      return { icon: 'receipt', bg: 'linear-gradient(145deg, #7f8ea3, #4a5568)' }
    default:
      return { icon: categoryIcon(categoryName), bg: 'linear-gradient(145deg, #7f8ea3, #4a5568)' }
  }
}

function UpcomingIcon({ payment, name, categoryName }: { payment: UpcomingPayment; name: string; categoryName?: string }) {
  const tag = tagOf(payment.rule)
  const brand = brandOf(name, tag)
  if (brand) {
    return (
      <span
        aria-hidden="true"
        data-brand={brand.id}
        className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full shadow-sm"
        style={{ background: brand.bg, boxShadow: brand.light ? 'inset 0 0 0 1px var(--ring)' : undefined }}
      >
        <BrandMark brand={brand} size={22} />
      </span>
    )
  }
  const visual = visualForPayment(tag, name, categoryName)
  return (
    <span
      aria-hidden="true"
      data-icon={visual.icon}
      className="flex size-10 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
      style={{ background: payment.overdue ? 'linear-gradient(145deg, #f27474, #cf3636)' : visual.bg }}
    >
      <Icon name={visual.icon} size={20} weight={1.9} />
    </span>
  )
}

/**
 * Simple monthly list of upcoming recurring bills on Home:
 * "Coming up in <Month>", tinted circular icon rows with full readable dates and amounts,
 * and a single "Paid in <PrevMonth>" footer row that opens the full Plan ahead page.
 */
export function PlanAhead({ ledger, today, onOpen, onSetUp }: Props) {
  const todayKey = localDateString(today)
  const monthKey = todayKey.slice(0, 7)
  const prevMonthKey = shiftMonth(monthKey, -1)
  const currentMonthName = monthLabel(monthKey).split(' ')[0]
  const prevMonthName = monthLabel(prevMonthKey).split(' ')[0]

  const { recurring, currency, rates, categoryById, expenses } = ledger
  const allItems = useMemo(() => upcomingPayments(recurring, todayKey, HORIZON_DAYS, { currency, rates }), [recurring, todayKey, currency, rates])

  const { rows, inCurrentMonth } = useMemo(() => {
    const outOnly = allItems.filter((p) => p.kind === 'expense')
    const pool = outOnly.length > 0 ? outOnly : allItems
    const thisMonth = pool.filter((p) => p.overdue || p.date.slice(0, 7) === monthKey)
    if (thisMonth.length > 0) return { rows: thisMonth, inCurrentMonth: true }
    return { rows: pool, inCurrentMonth: false }
  }, [allItems, monthKey])

  const paidPrevMinor = useMemo(
    () => expenses.reduce((sum, e) => (e.source === 'recurring' && e.date.slice(0, 7) === prevMonthKey ? sum + e.amountMinor : sum), 0),
    [expenses, prevMonthKey],
  )

  if (!recurring.some((r) => r.active)) {
    return onSetUp ? (
      <button
        type="button"
        onClick={onSetUp}
        className="mt-8 flex min-h-12 w-full items-center gap-3 rounded-3xl bg-surface px-4 py-2.5 text-left shadow-[0_0_0_1px_var(--ring)]"
      >
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2">
          <Icon name="repeat" size={18} />
        </span>
        <span className="min-w-0 flex-1 font-semibold">Track loans, auto-payments and salary</span>
        <span aria-hidden="true" className="text-ink-2">
          <Icon name="chevRight" size={20} />
        </span>
      </button>
    ) : null
  }

  const heading = inCurrentMonth ? `Coming up in ${currentMonthName}` : 'Coming up next'
  const money = (minor: number) => formatMoney(minor, currency)

  return (
    <section aria-label="Plan ahead" className="mt-8 rounded-3xl bg-surface px-4 pt-4 pb-1 shadow-[0_0_0_1px_var(--ring)]">
      <h2 className="text-[1.0625rem] font-bold tracking-[-0.015em] text-ink">{heading}</h2>

      {rows.length === 0 ? (
        <p className="py-4 text-[0.9375rem] text-ink-2">{`Nothing coming up in ${currentMonthName}.`}</p>
      ) : (
        <ul className="mt-2">
          {rows.map((p) => {
            const catName = categoryById.get(p.rule.categoryId)?.name
            const name = paymentName(p, catName)
            const dateText = fullDayLabel(p.date)
            const subtitle = p.overdue ? `Overdue · ${dateText}` : dateText
            const content = (
              <>
                <UpcomingIcon payment={p} name={name} categoryName={catName} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem] font-semibold leading-snug text-ink">{name}</span>
                  <span className={`block truncate text-[0.8125rem] leading-snug ${p.overdue ? 'font-medium text-critical' : 'text-ink-2'}`}>{subtitle}</span>
                </span>
                <span className={`shrink-0 text-[0.9375rem] font-semibold tabular-nums ${p.kind === 'income' ? 'text-good' : 'text-ink'}`}>
                  {signedAmount(p, currency)}
                </span>
              </>
            )
            return (
              <li key={p.key}>
                {onOpen ? (
                  <button
                    type="button"
                    onClick={onOpen}
                    className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3.5 rounded-2xl px-2 py-2.5 text-left transition-colors active:bg-surface-2"
                  >
                    {content}
                  </button>
                ) : (
                  <div className="flex items-center gap-3.5 py-2.5">{content}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Paid in ${prevMonthName}: ${money(paidPrevMinor)}. View plan ahead`}
          className="mt-1 flex min-h-12 w-full items-center justify-between gap-3 border-t border-line py-3 text-left transition-opacity active:opacity-70"
        >
          <span className="text-[0.9375rem] font-medium text-ink-2">{`Paid in ${prevMonthName}`}</span>
          <span className="flex items-center gap-1.5">
            <span className="text-[0.9375rem] font-semibold tabular-nums text-ink">{money(paidPrevMinor)}</span>
            <span aria-hidden="true" className="text-ink-2">
              <Icon name="chevRight" size={16} />
            </span>
          </span>
        </button>
      ) : (
        <div className="mt-1 flex min-h-12 w-full items-center justify-between gap-3 border-t border-line py-3">
          <span className="text-[0.9375rem] font-medium text-ink-2">{`Paid in ${prevMonthName}`}</span>
          <span className="text-[0.9375rem] font-semibold tabular-nums text-ink">{money(paidPrevMinor)}</span>
        </div>
      )}
    </section>
  )
}
