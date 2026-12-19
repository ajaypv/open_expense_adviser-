import { useMemo, useState } from 'react'
import MonthBookings, { type CalendarEvent } from '@/components/ui/visualize-booking'
import { dayKey } from '../../../core/util'
import { allSlots, slotDone } from '../../../data/slots'

const clock = (min: number) => new Date(2000, 0, 1, Math.floor(min / 60) % 24, min % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const shift = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + by, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * The person's own gym and office times laid over a month: each day a gym session or office hours fall on is marked, and listed under the
 * calendar with its time. Gym times already ticked off say so. Nothing is shown until at least one is set up.
 */
export function SlotsMonth({ today }: { today: Date }) {
  const now = dayKey(today).slice(0, 7)
  const [month, setMonth] = useState(now)
  const slots = allSlots().sort((a, b) => a.start - b.start)

  const events = useMemo(() => {
    const out: Record<string, CalendarEvent[]> = {}
    const [y, m] = month.split('-').map(Number)
    const days = new Date(y, m, 0).getDate()
    for (let d = 1; d <= days; d++) {
      const date = new Date(y, m - 1, d)
      const key = dayKey(date)
      for (const s of slots) {
        if (!s.days.includes(date.getDay())) continue
        const span = s.end ? `${clock(s.start)} to ${clock(s.end)}` : clock(s.start)
        ;(out[key] ??= []).push({
          id: `${s.id}|${key}`,
          title: s.title,
          meta: span,
          detail: s.kind === 'office' && s.commute ? `${s.commute} min walk first` : undefined,
          foot: s.kind === 'gym' ? (slotDone(s.id, date) ? 'Done' : 'Gym time') : 'Office hours',
          tone: s.kind === 'gym' ? 'var(--h-activity, var(--good-text))' : 'var(--h-body, var(--accent))',
        })
      }
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, slots.length, slots.map((s) => `${s.id}${s.start}${s.end}${s.days.join('')}`).join()])

  if (slots.length === 0) return null
  return (
    <section aria-label="Gym and office hours this month" className="mt-5">
      <MonthBookings
        month={month}
        onMonthChange={setMonth}
        minMonth={shift(now, -1)}
        maxMonth={shift(now, 3)}
        today={today}
        events={events}
        noun="times"
        listTitle="Gym and office, by day"
        emptyText="Nothing set for this month."
        defaultList={false}
      />
    </section>
  )
}
