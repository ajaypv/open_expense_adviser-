import { useReducer } from 'react'
import { RiAddLine, RiDropLine, RiSubtractLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { r0 } from '../../core/util'
import { WATER_GOAL, WATER_STEP, addWater, waterOn } from '../../data/water'
import { useHealth } from '../HealthProvider'
import { HMeter } from '../ui'

const action = 'min-h-11 rounded-xl border-border-button-default bg-transparent text-body-2-medium text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring'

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
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-background-secondary-default" style={{ color: 'var(--h-water)' }}>
          <RiDropLine className="size-5" />
        </span>
        <p className="min-w-0 flex-1">
          <b className="text-title-2-bold text-text-primary tabular-nums">{r0(ml)}</b>
          <span className="text-caption-1-regular text-text-secondary">{` ml of ${r0(WATER_GOAL)}`}</span>
        </p>
      </div>
      <HMeter label="Water against the daily goal" fraction={ml / WATER_GOAL} tone="var(--h-water)" />
      <div className="flex flex-wrap gap-2">
        {ml > 0 && (
          <Button
            type="button"
            variant="secondary"
            aria-label={`Remove ${WATER_STEP} ml of water`}
            onClick={() => {
              haptics.select()
              change(-WATER_STEP)
            }}
            className={action}
          >
            <RiSubtractLine aria-hidden="true" className="size-4" />
            {`${WATER_STEP} ml`}
          </Button>
        )}
        <Button
          type="button"
          variant="secondary"
          aria-label={`Add ${WATER_STEP} ml of water`}
          onClick={() => {
            haptics.tap()
            change(WATER_STEP)
          }}
          className={action}
        >
          <RiAddLine aria-hidden="true" className="size-4" />
          Log water
        </Button>
        {extra.map((v) => (
          <Button
            key={v}
            type="button"
            variant="secondary"
            aria-label={`Add ${v} ml of water`}
            onClick={() => {
              haptics.tap()
              change(v)
            }}
            className={action}
          >
            {`+ ${v} ml`}
          </Button>
        ))}
      </div>
    </div>
  )
}
