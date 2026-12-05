import { useMemo } from 'react'
import MonthBookings, { type CalendarEvent } from '@/components/ui/visualize-booking'
import type { LedgerTx } from '../data/buildLedger'
import { formatMoney } from '../db/money'
import type { Category } from '../db/schema'

/**
 * The month's money as a calendar: each day with something on it shows how many transactions fall on it, and the same transactions are listed
 * under it (the day under the finger first). Pressing one opens it to change, as in the list below. The list under the calendar is off to
 * start with, since the page already lists them.
 */
export function ActivityCalendar({
  txs,
  month,
  onMonth,
  minMonth,
  maxMonth,
  today,
  currency,
  categoryById,
  onOpen,
}: {
  txs: LedgerTx[]
  month: string
  onMonth: (month: string) => void
  minMonth: string
  maxMonth: string
  today: Date
  currency: string
  categoryById: Map<number, Category>
  onOpen: (tx: LedgerTx) => void
}) {
  const events = useMemo(() => {
    const out: Record<string, CalendarEvent[]> = {}
    for (const t of txs) {
      if (!t.date.startsWith(month)) continue
      const category = categoryById.get(t.categoryId)?.name
      ;(out[t.date] ??= []).push({
        id: String(t.id),
        title: t.merchant || t.note || category || 'Transaction',
        meta: `${t.kind === 'income' ? '+' : ''}${formatMoney(t.amountMinor, currency)}`,
        detail: category,
        foot: t.kind === 'income' ? 'Received' : t.kind === 'transfer' ? 'Transfer' : undefined,
        tone: t.kind === 'income' ? 'var(--good-text)' : undefined,
        onClick: () => onOpen(t),
      })
    }
    return out
  }, [txs, month, categoryById, currency, onOpen])

  return (
    <section aria-label="The month on a calendar" className="mt-4">
      <MonthBookings
        month={month}
        onMonthChange={onMonth}
        minMonth={minMonth}
        maxMonth={maxMonth}
        today={today}
        events={events}
        noun="transactions"
        listTitle="That month, by day"
        emptyText="Nothing in this month."
        defaultList={false}
      />
    </section>
  )
}
