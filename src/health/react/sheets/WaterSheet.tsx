/**
 * Water for a day: how much, against the goal, with buttons to add a glass. Opened with `openSheet('water')` for today, or
 * `openSheet('water', { day: <ms> })` for another day. Below it, the last week, so a number is always beside its bar.
 */
import { useReducer } from 'react'
import { useToday } from '../../../data/useToday'
import { DAY, r0, startOfDay } from '../../core/util'
import { WATER_GOAL, waterOn } from '../../data/water'
import { WaterControl } from '../food/WaterControl'
import { useHealth } from '../HealthProvider'
import { HCard, HCardHead, HMeter, HSheet } from '../ui'
import type { SheetViewProps } from './index'

const dayLabel = (d: Date) => d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })

export default function WaterSheet({ onClose, props }: SheetViewProps) {
  const today = useToday()
  useHealth()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const asked = typeof props.day === 'number' ? new Date(props.day) : null
  const day = startOfDay(asked ?? today)
  const isToday = day.getTime() === startOfDay(today).getTime()
  const week = Array.from({ length: 7 }, (_, i) => new Date(startOfDay(today).getTime() - i * DAY))

  return (
    <HSheet open onClose={onClose} title="Water">
      <div className="flex flex-col gap-4">
        <HCard>
          <HCardHead icon="droplet" label={isToday ? 'Water today' : `Water on ${dayLabel(day)}`} tone="var(--h-water)" />
          <div className="mt-3">
            <WaterControl day={day} extra={[500]} onChange={redraw} />
          </div>
        </HCard>
        <section aria-label="The last 7 days">
          <h3 className="mb-2 text-sm font-semibold text-ink-2">The last 7 days</h3>
          <ul className="grid gap-2">
            {week.map((d) => {
              const ml = waterOn(d)
              return (
                <li key={d.getTime()} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3">
                  <span className="text-sm text-ink">{d.getTime() === startOfDay(today).getTime() ? 'Today' : dayLabel(d)}</span>
                  <HMeter label={`${dayLabel(d)}, water`} fraction={ml / WATER_GOAL} tone="var(--h-water)" />
                  <span className="text-sm tabular-nums text-ink-2">{`${r0(ml)} ml`}</span>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </HSheet>
  )
}
