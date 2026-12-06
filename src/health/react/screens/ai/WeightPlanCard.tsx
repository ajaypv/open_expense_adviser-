import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { CARD } from '@/lib/look'
import { haptics } from '../../../core/haptics'
import { weightEntries, weightGoal } from '../../../data/weight'
import { KCAL_PER_10K_STEPS, KCAL_PER_KG, MAINTENANCE_PER_KG, spanOf, wayText, weightPlan } from '../../../data/weightPlan'
import { useHealthUi } from '../../HealthUi'
import { HSection } from '../../ui'

const r0 = (n: number) => n.toLocaleString('en-US')

/**
 * How long the weight goal takes, three ways (walk, eat less, or both), from the latest weight the person typed in and their goal, by the
 * usual rule of thumb. It says plainly that these are estimates, and it never shows a pace over 1% of the body weight a week.
 */
export function WeightPlanCard() {
  const { openSheet } = useHealthUi()
  const latest = weightEntries().at(-1)
  const goal = weightGoal()
  const plan = latest && goal !== null ? weightPlan(latest.kg, goal) : null
  if (!plan) return null

  return (
    <HSection title="Your plan to goal">
      <Card className={CARD}>
        <CardContent className="grid gap-3">
          <p className="text-base font-semibold text-ink">{`${plan.kg} kg to ${plan.goal} kg: ${plan.toLose} kg to go, about ${r0(plan.totalKcal)} kcal`}</p>
          <ul className="grid gap-2" aria-label="Ways to reach your goal">
            {plan.ways.map((w) => (
              <li key={w.id} className="flex items-start justify-between gap-3 rounded-2xl bg-surface px-3.5 py-3 shadow-[0_0_0_1px_var(--ring)]">
                <span className="min-w-0 text-[0.9375rem] leading-snug text-ink">
                  <b className="block font-semibold">{w.id === 'both' ? 'Both together' : w.id === 'walk' ? 'Walking only' : 'Eating less only'}</b>
                  {wayText(w)}
                </span>
                <span className="shrink-0 text-right text-[0.9375rem] font-semibold text-ink">{spanOf(w.days)}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm leading-relaxed text-ink-2">
            {`A rule of thumb, not a promise. 1 kg of fat is about ${r0(KCAL_PER_KG)} kcal, the calories that keep your weight steady are about ${MAINTENANCE_PER_KG} times your weight (about ${r0(plan.maintenance)} a day), and 10,000 steps burn about ${KCAL_PER_10K_STEPS} kcal. It never asks for more than about ${r0(plan.cap)} kcal a day under that, or less than 1,200 kcal eaten. Your own numbers will differ.`}
          </p>
          <Button
            type="button"
            variant="secondary"
            className="min-h-11 w-fit rounded-full px-4"
            onClick={() => {
              haptics.select()
              openSheet('chat', { start: 'type', question: 'Walk me through my plan to reach my goal' })
            }}
          >
            Ask your coach about this plan
          </Button>
        </CardContent>
      </Card>
    </HSection>
  )
}
