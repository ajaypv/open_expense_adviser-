import { Card, CardContent } from '@/components/ui/card'
import { CARD } from '@/lib/look'
import { haptics } from '../../../core/haptics'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { weightGoal, weightPoints } from '../../../data/weight'
import { HealthIcon } from '../../../ui/HealthIcon'
import { useHealthUi } from '../../HealthUi'
import { useVersion } from '../../kit/useVersion'
import { kgText, r1, short, signed } from './WeightPanel'

const DAY_MS = 86_400_000

/**
 * Weight on Home: one compact row, the latest reading, how it moved over the last 30 days and, with a goal, how far there is to go. Tapping
 * it opens the Weight screen (its own page, `WeightSheet`) with the chart, the goal and the log.
 */
export function WeightCard({ data }: { data: AppData | null }) {
  useVersion() // a reading was logged, changed or removed: draw again
  const { openSheet } = useHealthUi()
  const all = weightPoints(data?.insights?.trends.weight)
  const goal = weightGoal()
  const now = all[all.length - 1]
  const since = dayKey(new Date(Date.now() - 30 * DAY_MS))
  const from = all.find((p) => p.day >= since)
  const change = now && from && from !== now ? now.kg - from.kg : null
  const start = all[0]
  const toGo = goal !== null && now ? now.kg - goal : null
  const reached = toGo !== null && start && (start.kg > goal! ? now.kg <= goal! : now.kg >= goal!)

  return (
    <section aria-label="Weight" className="mt-8">
      <h2 className="mb-2 min-w-0 truncate text-[1.375rem] font-medium leading-tight text-ink">Weight</h2>
      <Card className={`${CARD} gap-0`}>
        <CardContent className="px-4">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              haptics.select()
              openSheet('weight')
            }}
            className="flex w-full items-center gap-3 rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            {now ? (
              <>
                <span className="flex items-baseline gap-1.5">
                  <span className="num text-[2.25rem] font-semibold leading-none text-ink">{kgText(now.kg)}</span>
                  <span className="text-ink-2">kg</span>
                </span>
                <span className="min-w-0 flex-1 text-right text-sm text-ink-2">
                  {change !== null && <b className="block text-base font-semibold text-ink">{signed(change)}</b>}
                  <span>{change !== null ? 'in 30 days' : `on ${short(now.day)}`}</span>
                </span>
              </>
            ) : (
              <span className="min-w-0 flex-1 text-ink-2">No weight yet. Tap to log today’s.</span>
            )}
            <span aria-hidden="true" className="shrink-0 text-ink-2">
              <HealthIcon name="chevron" size={20} />
            </span>
          </button>
          {toGo !== null && <p className="mt-1 text-sm text-ink-2">{reached ? 'Goal reached' : `${Math.abs(r1(toGo)).toFixed(1)} kg to go to ${kgText(goal!)} kg`}</p>}
          {goal === null && now && <p className="mt-1 text-sm text-ink-2">No goal yet. Open it to set one.</p>}
        </CardContent>
      </Card>
    </section>
  )
}
