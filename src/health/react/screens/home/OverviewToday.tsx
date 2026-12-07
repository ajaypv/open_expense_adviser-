import { Card, CardContent } from '@/components/ui/card'
import { CARD } from '@/lib/look'
import { useMinute } from '../more/placesInit'
import { useSeen } from '../../../../ui/motion'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'
import { currentWalking, statsFor, stepGoal } from '../../../data/walking'
import { WATER_GOAL, waterOn } from '../../../data/water'
import { useVersion } from '../../kit/useVersion'
import { stepsOn } from './homeData'
import { OV } from './overviewColors'
import { HealthIcon } from '../../../ui/HealthIcon'

/** One ring of the card: how far along, 0 to 1 and over. */
interface Goal {
  id: string
  name: string
  color: string
  pct: number
  text: string
}

const SIZE = 132
const STROKE = 11
const GAP = 5

/** Concentric rings, the outer one first, each with its colour, drawn once as they come into view (one short grow, nothing left running). */
function Rings({ goals, seen }: { goals: Goal[]; seen: boolean }) {
  const mid = SIZE / 2
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-[8.25rem] shrink-0 -rotate-90" aria-hidden="true">
      {goals.map((g, i) => {
        const r = mid - STROKE / 2 - i * (STROKE + GAP)
        const len = 2 * Math.PI * r
        const filled = Math.min(1, Math.max(0, g.pct))
        return (
          <g key={g.id}>
            <circle cx={mid} cy={mid} r={r} fill="none" stroke={g.color} strokeOpacity={0.16} strokeWidth={STROKE} />
            <circle
              cx={mid}
              cy={mid}
              r={r}
              fill="none"
              stroke={g.color}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={len}
              strokeDashoffset={seen ? len * (1 - filled) : len}
              style={{ opacity: filled > 0 ? 1 : 0, transition: 'stroke-dashoffset 900ms cubic-bezier(0.22, 1, 0.36, 1)' }}
              className="motion-reduce:transition-none"
            />
          </g>
        )
      })}
    </svg>
  )
}

/**
 * Today as three rings inside each other, as on a watch face: steps against the goal, water against the day's goal, and last night's sleep
 * against the time to aim for. A pill says how many days in a row the step goal was reached, and each ring has its own bar and figures beside it.
 */
export function OverviewToday({ data }: { data: AppData }) {
  useVersion() // something was logged: read again
  const now = useMinute()
  const [watch, seen] = useSeen(0.2)
  const goal = stepGoal()
  const steps = stepsOn(data, new Date(now)) ?? 0
  const water = waterOn(new Date(now))
  const asleep = data.sleep[0]?.asleepMinutes ?? 0
  const walk = currentWalking()
  const run = walk ? statsFor(walk.days, goal).streak : 0

  const goals: Goal[] = [
    { id: 'move', name: 'Move', color: OV.pink, pct: steps / goal, text: `${steps.toLocaleString()} / ${goal.toLocaleString()}` },
    { id: 'water', name: 'Water', color: OV.amber, pct: water / WATER_GOAL, text: `${(water / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} / ${WATER_GOAL / 1000} L` },
    { id: 'sleep', name: 'Sleep', color: OV.teal, pct: asleep / SLEEP_TARGET, text: asleep ? `${fmtMinutes(asleep)} / ${fmtMinutes(SLEEP_TARGET)}` : 'No sleep yet' },
  ]
  const summary = goals.map((g) => `${g.name} ${Math.round(Math.min(1, g.pct) * 100)} percent`).join(', ')

  return (
    <section aria-label="Today" className="mt-8">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-[1.375rem] font-medium leading-tight text-ink">Today</h2>
        {run > 0 && (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-[0.8125rem] font-semibold text-ink">
            <span aria-hidden="true" style={{ color: 'var(--h-nutrition)' }}>
              <HealthIcon name="flame" size={14} />
            </span>
            {run}-day streak
          </span>
        )}
      </div>
      <Card className={`${CARD} gap-0`}>
        <CardContent ref={watch} className="flex items-center gap-5 px-4">
          <div role="img" aria-label={summary}>
            <Rings goals={goals} seen={seen} />
          </div>
          <ul className="grid min-w-0 flex-1 gap-3">
            {goals.map((g) => (
              <li key={g.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[0.9375rem] font-medium text-ink">{g.name}</span>
                  <span className="num truncate text-[0.8125rem] text-ink-2">{g.text}</span>
                </div>
                <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full" style={{ background: `color-mix(in oklab, ${g.color} 16%, transparent)` }}>
                  <div
                    className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
                    style={{ width: seen ? `${Math.min(1, Math.max(0, g.pct)) * 100}%` : 0, background: g.color }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  )
}
