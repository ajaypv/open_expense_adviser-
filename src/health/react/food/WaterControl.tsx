import { useReducer } from 'react'
import { RiAddLine, RiSubtractLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { r0 } from '../../core/util'
import { WATER_GOAL, WATER_STEP, addWater, waterOn } from '../../data/water'
import { useHealth } from '../HealthProvider'
import { WaterBottle } from '../kit/WaterBottle'
import { HMeter } from '../ui'

const action = 'min-h-12 flex-1 rounded-xl border-border-button-default bg-transparent text-body-2-semibold text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring'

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
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-caption-1-medium text-text-secondary">Logged</span>
          <p>
            <b className="text-title-1-bold text-text-primary tabular-nums">{r0(ml)}</b>
            <span className="text-caption-1-regular text-text-secondary">{` ml of ${r0(WATER_GOAL)}`}</span>
          </p>
        </div>
        <WaterBottle ml={ml} goal={WATER_GOAL} className="h-28 w-auto" animation="on-change" />
      </div>
      <HMeter label="Water against the daily goal" fraction={ml / WATER_GOAL} tone="var(--h-water)" />
      <p className="text-caption-1-regular text-text-secondary" aria-live="polite">
        {ml === 0 ? 'Nothing logged yet. Start with a glass.' : ml >= WATER_GOAL ? 'Daily goal logged.' : `${r0(WATER_GOAL - ml)} ml to the daily goal.`}
      </p>
      <div role="group" aria-label="Quick add water" className="flex flex-wrap gap-2">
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
          {`${WATER_STEP} ml`}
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
            <RiAddLine aria-hidden="true" className="size-4" />
            {`${v} ml`}
          </Button>
        ))}
      </div>
      {ml > 0 && (
        <Button type="button" variant="ghost" aria-label={`Remove ${WATER_STEP} ml of water`}
          onClick={() => { haptics.select(); change(-WATER_STEP) }}
          className="min-h-11 w-full rounded-xl text-caption-1-medium text-text-secondary hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring">
          <RiSubtractLine aria-hidden="true" className="size-4" />
          {`Remove ${WATER_STEP} ml`}
        </Button>
      )}
    </div>
  )
}
