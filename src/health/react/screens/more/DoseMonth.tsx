import { useMemo, useState } from 'react'
import MonthBookings, { type CalendarEvent } from '@/components/ui/visualize-booking'
import { dayKey } from '../../../core/util'
import { activeMedications, dosesOn, intakeFor } from '../../../data/records'

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const shift = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + by, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * The medicine doses of a month on a calendar: a day shows its doses, and under the calendar each one says taken, skipped, missed or still to
 * come. Past months go back as far as the person asks; only the days since the medicine was added show doses. Nothing without medicines.
 */
export function DoseMonth({ now }: { now: number }) {
  const today = new Date(now)
  const thisMonth = dayKey(today).slice(0, 7)
  const [month, setMonth] = useState(thisMonth)
  const count = activeMedications().length

  const events = useMemo(() => {
    const out: Record<string, CalendarEvent[]> = {}
    const [y, m] = month.split('-').map(Number)
    const days = new Date(y, m, 0).getDate()
    for (let d = 1; d <= days; d++) {
      const date = new Date(y, m - 1, d)
      const key = dayKey(date)
      for (const { med, at } of dosesOn(date)) {
        const hit = intakeFor(med.id, at)
        const late = at < now - 3_600_000
        const state = hit ? (hit.status === 'taken' ? 'Taken' : 'Skipped') : late ? 'Missed' : 'To come'
        ;(out[key] ??= []).push({
          id: `${med.id}|${at}`,
          title: med.name,
          meta: clock(at),
          detail: med.dose || (med.kind === 'supplement' ? 'Supplement' : 'Medicine'),
          foot: state,
          tone: hit ? (hit.status === 'taken' ? 'var(--good-text)' : 'var(--ink-2, #888)') : late ? 'var(--critical)' : 'var(--h-heart, var(--accent))',
        })
      }
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, count, Math.floor(now / 60_000)])

  if (count === 0) return null
  return (
    <div className="mb-3">
      <MonthBookings
        month={month}
        onMonthChange={setMonth}
        minMonth={shift(thisMonth, -6)}
        maxMonth={shift(thisMonth, 1)}
        today={today}
        events={events}
        noun="doses"
        listTitle="Doses, by day"
        emptyText="No doses in this month."
        defaultList={false}
      />
    </div>
  )
}
