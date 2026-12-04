import { useReducer } from 'react'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { r0 } from '../../core/util'
import { WATER_GOAL, WATER_STEP, addWater, waterOn } from '../../data/water'
import { HealthIcon } from '../../ui/HealthIcon'
import { useHealth } from '../HealthProvider'
import { HMeter } from '../ui'

const round = 'flex min-h-11 items-center justify-center rounded-full px-5 font-semibold active:opacity-80 disabled:opacity-50'

/**
 * The water drunk on one day: how much against the goal, and buttons to add or take away a glass (250 ml). The old Home page had the
 * same: "Log water" and a minus that only shows once there is something to take away.
 */
export function WaterControl({ day, extra = [], onChange }: { day: Date; /** More amounts to add in one tap, in ml (for example 500). */ extra?: number[]; /** Called after the amount changed, for whatever shows it elsewhere. */ onChange?: () => void }) {
  useHealth()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const ml = waterOn(day)
  const change = (by: number) => {
    addWater(day, by)
    redraw()
    onChange?.()
    requestRefresh()
  }
  return (
    <div>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2" style={{ color: 'var(--h-water)' }}>
          <HealthIcon name="droplet" size={20} />
        </span>
        <p className="min-w-0 flex-1">
          <b className="type-greeting tabular-nums">{r0(ml)}</b>
          <span className="text-ink-2">{` ml of ${r0(WATER_GOAL)}`}</span>
        </p>
      </div>
      <div className="mt-3">
        <HMeter label="Water against the daily goal" fraction={ml / WATER_GOAL} tone="var(--h-water)" />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {ml > 0 && (
          <button
            type="button"
            aria-label={`Remove ${WATER_STEP} ml of water`}
            onClick={() => {
              haptics.select()
              change(-WATER_STEP)
            }}
            className={`${round} bg-surface-2 text-ink`}
          >
            {`− ${WATER_STEP} ml`}
          </button>
        )}
        <button
          type="button"
          aria-label={`Add ${WATER_STEP} ml of water`}
          onClick={() => {
            haptics.tap()
            change(WATER_STEP)
          }}
          className={`${round} bg-btn text-btn-ink`}
        >
          Log water
        </button>
        {extra.map((v) => (
          <button
            key={v}
            type="button"
            aria-label={`Add ${v} ml of water`}
            onClick={() => {
              haptics.tap()
              change(v)
            }}
            className={`${round} bg-surface-2 text-ink`}
          >
            {`+ ${v} ml`}
          </button>
        ))}
      </div>
    </div>
  )
}
