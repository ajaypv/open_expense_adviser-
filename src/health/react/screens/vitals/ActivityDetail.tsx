import { MotionConfig } from 'motion/react'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { METRICS } from '../../../data/metrics'
import { currentWalking, stepGoal } from '../../../data/walking'
import { useVersion } from '../../kit/useVersion'
import { DetailBlock, DetailHead, DetailLine } from '../../kit/detail'
import { HourlyBars } from './DayCharts'

const fmt = (id: string, v: number) => METRICS.find((m) => m.id === id)?.format(v) ?? String(Math.round(v))

/**
 * Today's movement in the Sleep page's layout: the steps hour by hour as columns, then plain lines (steps against the goal, distance, active
 * calories, floors, workouts). A line is left out when there is nothing for it.
 */
export function ActivityDetail({ data: d }: { data: AppData }) {
  useVersion() // walking is read again when it changes
  const goal = stepGoal()
  const steps = d.byId.get('steps')?.today
  const dist = d.byId.get('distance')?.today
  const kcal = d.byId.get('calories')?.today
  const floors = d.byId.get('flightsClimbed')?.today
  const workouts = d.workouts.filter((w) => dayKey(new Date(w.startDate)) === dayKey(d.now)).length
  const hourly = currentWalking()?.hourly ?? []
  const total = hourly.reduce<number>((a, v) => a + (v ?? 0), 0)
  const rows = [
    steps != null && <DetailLine key="steps" icon="steps" title="Steps" sub={`Goal ${goal.toLocaleString()} · ${Math.round(Math.min(1, steps / goal) * 100)}% of it`} value={Math.round(steps).toLocaleString()} />,
    dist ? <DetailLine key="dist" icon="walk" title="Distance" value={fmt('distance', dist)} /> : null,
    kcal ? <DetailLine key="kcal" icon="flame" title="Active calories" sub="Burned by moving, not counting rest" value={`${Math.round(kcal).toLocaleString()} kcal`} /> : null,
    floors ? <DetailLine key="floors" icon="mountain" title="Floors climbed" value={Math.round(floors).toLocaleString()} /> : null,
    <DetailLine key="wk" icon="dumbbell" title={workouts === 1 ? 'Workout' : 'Workouts'} sub="Today" value={String(workouts)} />,
  ].filter(Boolean)
  if (steps == null && total <= 0) return null

  return (
    <MotionConfig reducedMotion="user">
      <div className="mt-8">
        <DetailBlock title="Today" className="">
          {total > 0 && (
            <div className="mt-4">
              <DetailHead icon="steps" title="Steps by hour" aside={total.toLocaleString()} sub="(so far)" />
              <HourlyBars values={hourly} unit="Steps" label={`Steps by hour today, ${total.toLocaleString()} so far`} />
            </div>
          )}
          <div className="mt-3">{rows}</div>
        </DetailBlock>
      </div>
    </MotionConfig>
  )
}
