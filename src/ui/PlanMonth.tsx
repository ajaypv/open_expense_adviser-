import { useMemo } from 'react'
import MonthBookings, { type CalendarEvent } from '@/components/ui/visualize-booking'
import type { useLedger } from '../data/useLedger'
import { formatMoney, localDateString, parseLocalDate } from '../db/money'
import type { Recurring } from '../db/schema'
import { shiftMonth } from '../insights/aggregates'
import { billsFrom, type Bill, type BillState } from '../insights/bills'
import { describeWhen, TAG_LABELS, upcomingPayments } from '../insights/upcoming'

type Ledger = ReturnType<typeof useLedger>

const DAY_MS = 86_400_000
const TONE: Record<BillState, string> = { upcoming: 'var(--accent)', late: 'var(--critical)', paid: 'var(--good-text)' }
const BACK = 3
const AHEAD = 12

const statusOf = (b: Bill) => (b.state === 'paid' ? (b.kind === 'income' ? 'Received' : 'Paid') : b.state === 'late' ? `Overdue, ${describeWhen(b.daysLeft ?? 0)}` : describeWhen(b.daysLeft ?? 0))

/**
 * The regular payments of a month as a calendar of counts, with the payments listed under it: a dot under a day for each (blue to come,
 * red late, green paid), the day under the finger first in the list, and pressing one opens it to change.
 */
export function PlanMonth({ ledger, today, onEdit, month, onMonth }: { ledger: Ledger; today: Date; onEdit: (rule: Recurring) => void; month: string; onMonth: (m: string) => void }) {
  const { recurring, currency, rates, categoryById, expenses, income } = ledger
  const todayKey = localDateString(today)
  const thisMonth = todayKey.slice(0, 7)

  const events = useMemo(() => {
    const [y, m] = month.split('-').map(Number)
    const end = new Date(y, m, 0).getTime()
    const left = Math.max(0, Math.round((end - parseLocalDate(todayKey).getTime()) / DAY_MS))
    const items = upcomingPayments(recurring, todayKey, left, { currency, rates })
    const bills = billsFrom([...expenses, ...income], items, recurring, (id) => categoryById.get(id)?.name)
    const out: Record<string, CalendarEvent[]> = {}
    for (const b of bills) {
      if (!b.date.startsWith(month)) continue
      ;(out[b.date] ??= []).push({
        id: b.key,
        title: b.name,
        meta: `${b.kind === 'income' ? '+' : ''}${formatMoney(b.amountMinor, currency)}`,
        detail: TAG_LABELS[b.tag],
        foot: statusOf(b),
        tone: TONE[b.state],
        onClick: b.rule ? () => onEdit(b.rule!) : undefined,
      })
    }
    return out
  }, [recurring, todayKey, month, currency, rates, expenses, income, categoryById, onEdit])

  return (
    <MonthBookings
      month={month}
      onMonthChange={onMonth}
      minMonth={shiftMonth(thisMonth, -BACK)}
      maxMonth={shiftMonth(thisMonth, AHEAD)}
      today={today}
      events={events}
      noun="payments"
      listTitle="Payments that month"
      listHint="Press one to change it."
      emptyText="No regular payments in this month."
    />
  )
}
