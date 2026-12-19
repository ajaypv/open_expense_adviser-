/**
 * Quick water logging for today or props.day, expanding in place for editable daily history.
 */
import { useReducer, useState } from 'react'
import { Button } from '@/components/motion/button/base'
import { cx } from '@/utils/cx'
import { useToday } from '../../../data/useToday'
import { dayKey, r0, startOfDay } from '../../core/util'
import { haptics } from '../../core/haptics'
import { WATER_GOAL, waterOn } from '../../data/water'
import { WaterControl } from '../food/WaterControl'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { ExpandableSheet } from '../kit/ExpandableSheet'
import { HMeter } from '../ui'
import type { SheetViewProps } from './index'

const dayLabel = (d: Date) => d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })

export default function WaterSheet({ onClose, props }: SheetViewProps) {
  const today = useToday()
  useHealth()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const { openSheet } = useHealthUi()
  const [expanded, setExpanded] = useState(false)
  const asked = typeof props.day === 'number' ? new Date(props.day) : null
  const day = startOfDay(asked ?? today)
  const isToday = day.getTime() === startOfDay(today).getTime()
  const week = Array.from({ length: 7 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - i))
  const selectDay = (next: Date) => {
    haptics.select()
    openSheet('water', { day: next.getTime() })
  }

  return (
    <ExpandableSheet title="Water" expanded={expanded} onExpandedChange={setExpanded} onClose={onClose} resetKey={dayKey(day)}>
      <div className="flex flex-col gap-6">
        <section className={cx('flex flex-col gap-4', expanded && 'rounded-3xl border border-border-button-default p-4')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-body-semibold text-text-primary">{isToday ? 'Water today' : `Water on ${dayLabel(day)}`}</h2>
            {!isToday && <Button variant="ghost" onClick={() => selectDay(today)}
              className="min-h-11 rounded-xl px-3 text-caption-1-semibold text-text-primary hover:bg-background-secondary-default">Back to today</Button>}
          </div>
          <WaterControl day={day} extra={[500]} onChange={redraw} />
        </section>
        {expanded && (
          <section aria-label="The last 7 days" className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="text-body-semibold text-text-primary">The last 7 days</h2>
              <p className="text-caption-1-regular text-text-secondary">Choose a day to view or adjust its water log.</p>
            </div>
            <ul className="flex flex-col gap-1">
              {week.map((d, index) => {
                const ml = waterOn(d)
                const selected = dayKey(d) === dayKey(day)
                return (
                  <li key={dayKey(d)}>
                    <Button variant="ghost" aria-pressed={selected}
                      aria-label={`${dayLabel(d)}, ${r0(ml)} ml. View water log.`}
                      onClick={() => selectDay(d)}
                      className={cx('min-h-16 w-full flex-col items-stretch gap-2 rounded-xl px-3 py-3 text-text-primary hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring', selected && 'bg-background-secondary-default')}>
                      <span className="flex items-center justify-between gap-3">
                        <span className="text-body-2-medium">{index === 0 ? 'Today' : index === 1 ? 'Yesterday' : dayLabel(d)}</span>
                        <span className="text-body-2-semibold tabular-nums">{`${r0(ml)} ml`}</span>
                      </span>
                      <HMeter label={`${dayLabel(d)}, water`} fraction={ml / WATER_GOAL} tone="var(--h-water)" />
                    </Button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {expanded && <p className="text-caption-2-regular text-text-secondary">Amounts reflect your water log, not measured hydration.</p>}
      </div>
    </ExpandableSheet>
  )
}
