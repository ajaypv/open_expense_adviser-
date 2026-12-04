import { useReducer } from 'react'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { totalsOf } from '../../../data/food'
import { calorieGoal, macroTargets } from '../../../data/goals'
import { WATER_GOAL, WATER_STEP, addWater, waterOn } from '../../../data/water'
import { HealthIcon } from '../../../ui/HealthIcon'
import type { IconName } from '../../../ui/icons'
import { HButton, HCard, HMeter } from '../../ui'
import { useHealthUi } from '../../HealthUi'
import { Ring } from '../../kit'
import { mealsOf, useHomeUi } from './homeData'
import { OverviewReveal } from './OverviewReveal'

const r0 = (n: number) => Math.round(n).toLocaleString()

export function FoodAndWater() {
  const { day } = useHomeUi()
  const { openSheet } = useHealthUi()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const goal = calorieGoal()
  const t = macroTargets(goal)
  const tot = totalsOf(mealsOf(day))
  const left = goal - tot.kcal
  const over = left < 0
  const ml = waterOn(day)
  const waterProgress = ml / WATER_GOAL
  const change = (by: number) => {
    addWater(day, by)
    redraw()
    requestRefresh()
  }
  const macros: { name: string; v: number; target: number; tone: string; icon: IconName }[] = [
    { name: 'Protein', v: tot.protein, target: t.protein, tone: '#e0523f', icon: 'meat' },
    { name: 'Carbs', v: tot.carbs, target: t.carbs, tone: '#d9730d', icon: 'flower' },
    { name: 'Fat', v: tot.fat, target: t.fat, tone: '#3b82c4', icon: 'droplet' },
  ]

  return (
    <section aria-label="Food and water" className="mt-4 grid gap-3">
      <OverviewReveal>
        <HCard className="health-overview-nutrition">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold text-ink">
              <span aria-hidden="true" className="health-overview-icon grid size-9 shrink-0 place-items-center rounded-xl text-[var(--h-nutrition)]">
                <HealthIcon name="flame" size={18} />
              </span>
              Nutrition
            </h2>
            <HButton tone="soft" onClick={() => openSheet('food')} className="health-overview-press text-sm">
              Food log
            </HButton>
          </div>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-2">
            <b className="num text-3xl leading-tight tracking-tight text-ink">{r0(Math.abs(left))}</b>
            <span className="text-sm font-semibold text-ink-2">{over ? 'Calories over' : 'Calories left'}</span>
          </div>
          <p className="text-sm text-ink-2">{`${r0(tot.kcal)} eaten of ${r0(goal)}`}</p>
          <div className="health-overview-meter mt-2.5">
            <HMeter label={`Calories, ${r0(tot.kcal)} eaten of ${r0(goal)}`} fraction={tot.kcal / goal} tone={over ? 'var(--critical)' : 'var(--h-nutrition)'} />
          </div>
          <ul aria-label="Macronutrients" className="health-overview-macros mt-4 grid grid-cols-3 gap-1.5 sm:gap-2">
            {macros.map((m) => {
              const past = m.v > m.target
              return (
                <li key={m.name} className="grid min-w-0 justify-items-center gap-1 rounded-2xl bg-surface-2 px-1 py-2.5 text-center">
                  <Ring pct={m.v / m.target} size={40} stroke={4} tone={m.tone} over={past}>
                    <span aria-hidden="true" className="text-ink"><HealthIcon name={m.icon} size={15} /></span>
                  </Ring>
                  <b className="num text-base leading-tight tracking-tight text-ink">{`${r0(Math.abs(m.target - m.v))}g`}</b>
                  <span className="text-xs leading-tight text-ink-2">{`${m.name} ${past ? 'over' : 'left'}`}</span>
                </li>
              )
            })}
          </ul>
        </HCard>
      </OverviewReveal>

      <OverviewReveal>
        <HCard className="health-overview-water">
          <section aria-label="Water" className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-semibold text-ink">
                <span aria-hidden="true" className="health-overview-icon grid size-9 shrink-0 place-items-center rounded-xl text-[var(--h-water)]">
                  <HealthIcon name="droplet" size={18} />
                </span>
                Water
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink-2">
                {ml >= WATER_GOAL && <span aria-hidden="true"><HealthIcon name="check" size={14} /></span>}
                {ml >= WATER_GOAL ? 'Goal reached' : `${Math.floor(waterProgress * 100)}% of goal`}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <p aria-live="polite">
                <b className="num text-2xl tracking-tight text-ink">{r0(ml)}</b>
                <small className="text-sm text-ink-2">{` ml of ${r0(WATER_GOAL)}`}</small>
              </p>
              <div className="ml-auto flex items-center gap-2">
                {ml > 0 && (
                  <button
                    type="button"
                    aria-label={`Remove ${WATER_STEP} ml of water`}
                    onClick={() => {
                      haptics.select()
                      change(-WATER_STEP)
                    }}
                    className="health-overview-press grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-xl font-semibold text-ink active:opacity-70"
                  >
                    −
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Add ${WATER_STEP} ml of water`}
                  onClick={() => {
                    haptics.tap()
                    change(WATER_STEP)
                  }}
                  className="health-overview-press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-btn px-3 text-sm font-semibold text-btn-ink active:opacity-80"
                >
                  <span aria-hidden="true"><HealthIcon name="plus" size={15} /></span>
                  Log water
                </button>
              </div>
            </div>
            <div className="health-overview-meter">
              <HMeter label={`Water, ${r0(ml)} of ${r0(WATER_GOAL)} ml`} fraction={waterProgress} tone="var(--h-water)" />
            </div>
          </section>
        </HCard>
      </OverviewReveal>
    </section>
  )
}
