import { useId, useReducer, useState } from 'react'
import { MotionConfig, motion } from 'motion/react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { BTN, CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { totalsOf } from '../../../data/food'
import { calorieGoal, macroTargets } from '../../../data/goals'
import { WATER_GOAL, WATER_STEP, addWater, waterOn } from '../../../data/water'
import { HealthIcon } from '../../../ui/HealthIcon'
import type { IconName } from '../../../ui/icons'
import { useHealthUi } from '../../HealthUi'
import { CountTo } from '../../kit/CountTo'
import { mealsOf, useHomeUi } from './homeData'
import { OverviewReveal } from './OverviewReveal'

const r0 = (n: number) => Math.round(n).toLocaleString()
const EASE = [0.2, 0.8, 0.2, 1] as const

/** A thin bar for how far along something is. It says the same thing in words beside it, so it is a meter for a screen reader too. */
function Thin({ label, fraction, tone, className }: { label: string; fraction: number; tone: string; className?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100)
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className={cn('h-1.5 overflow-hidden rounded-full bg-surface-2', className)}>
      <motion.div className="h-full rounded-full" style={{ background: tone }} initial={false} animate={{ width: `${Math.max(pct > 0 ? 2 : 0, pct)}%` }} transition={{ duration: 0.6, ease: EASE }} />
    </div>
  )
}

/** A small grey icon in a circle, as in front of every line of the Money home. */
const Chip = ({ icon }: { icon: IconName }) => (
  <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-ink">
    <HealthIcon name={icon} size={17} />
  </span>
)

/**
 * Food and water for the day, in the same plain language as the Money home: a white card for each, a small grey icon, one big figure, a
 * thin bar, and grey tiles for the smaller numbers. Black is the only accent; a macro's colour appears only as a dot in the detail.
 */
export function FoodAndWater() {
  const { day } = useHomeUi()
  const { openSheet } = useHealthUi()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [more, setMore] = useState(false)
  const moreId = useId()
  const goal = calorieGoal()
  const t = macroTargets(goal)
  const todays = mealsOf(day)
  const tot = totalsOf(todays)
  const meals = todays.length
  const left = goal - tot.kcal
  const over = left < 0
  const ml = waterOn(day)
  const waterProgress = ml / WATER_GOAL
  const change = (by: number) => {
    addWater(day, by)
    redraw()
    requestRefresh()
  }
  const macros = [
    { name: 'Protein', v: tot.protein, target: t.protein, tone: '#e0523f' },
    { name: 'Carbs', v: tot.carbs, target: t.carbs, tone: '#d9730d' },
    { name: 'Fat', v: tot.fat, target: t.fat, tone: '#3b82c4' },
  ]

  return (
    <MotionConfig reducedMotion="user">
      <section aria-label="Food and water" className="mt-8 grid gap-3">
        <OverviewReveal>
          <Card className={CARD}>
            <CardContent className="px-4">
              <div className="flex items-center gap-3">
                <Chip icon="flame" />
                <h2 className="min-w-0 flex-1 truncate text-[1.0625rem] text-ink">Nutrition</h2>
                <Button
                  variant="secondary"
                  onClick={() => {
                    haptics.tap()
                    openSheet('food')
                  }}
                  className="min-h-10 rounded-full bg-surface-2! px-4 text-sm font-semibold text-ink!"
                >
                  Food log
                </Button>
              </div>
              <div className="mt-4 flex flex-wrap items-baseline gap-x-2">
                <b className="num text-[2.5rem] font-semibold leading-none tracking-tight text-ink">
                  <CountTo value={Math.abs(left)} />
                </b>
                <span className="text-base text-ink-2">{over ? 'Calories over' : 'Calories left'}</span>
              </div>
              <p className="mt-1.5 text-[0.9375rem] text-ink-2">{`${r0(tot.kcal)} eaten of ${r0(goal)}`}</p>
              <Thin label={`Calories, ${r0(tot.kcal)} eaten of ${r0(goal)}`} fraction={tot.kcal / goal} tone={over ? 'var(--critical)' : 'var(--ink)'} className="mt-3" />
              <ul aria-label="Macronutrients" className="mt-4 grid grid-cols-3 gap-2">
                {macros.map((m) => {
                  const past = m.v > m.target
                  return (
                    <li key={m.name} className="min-w-0 rounded-2xl bg-surface-2 px-3 py-2.5">
                      <span className="block truncate text-[0.8125rem] text-ink-2">{`${m.name} ${past ? 'over' : 'left'}`}</span>
                      <b className="num mt-0.5 block text-[1.0625rem] font-semibold text-ink">{`${r0(Math.abs(m.target - m.v))}g`}</b>
                    </li>
                  )
                })}
              </ul>

              <Collapsible
                open={more}
                onOpenChange={(o) => {
                  haptics.select()
                  setMore(o)
                }}
              >
                <CollapsibleTrigger aria-controls={moreId} className="group mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-ink-2 outline-none focus-visible:bg-surface-2 active:bg-surface-2">
                  {more ? 'Show less' : 'Show more'}
                  <span aria-hidden="true" className="transition-transform duration-200 group-data-[state=open]:-rotate-90 motion-reduce:transition-none">
                    <HealthIcon name="chevron" size={16} />
                  </span>
                </CollapsibleTrigger>
                <CollapsibleContent id={moreId} className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down motion-reduce:animate-none">
                  <ul aria-label="Against your targets" className="mt-2 grid gap-3.5 border-t border-line pt-4">
                    {macros.map((m) => (
                      <li key={m.name}>
                        <div className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
                          <span className="flex items-center gap-2 text-ink">
                            <span aria-hidden="true" className="size-2 rounded-full" style={{ background: m.tone }} />
                            {m.name}
                          </span>
                          <span className="num text-ink-2">{`${r0(m.v)} of ${r0(m.target)} g`}</span>
                        </div>
                        <div aria-hidden="true" className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-2">
                          <motion.div className="h-full origin-left rounded-full" style={{ background: m.tone, width: `${Math.max(3, Math.min(100, Math.round((m.v / m.target) * 100)))}%` }} initial={{ scaleX: 0 }} animate={{ scaleX: more ? 1 : 0 }} transition={{ duration: 0.6, ease: EASE }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-sm text-ink-2">{meals === 0 ? 'No meals logged yet today.' : meals === 1 ? '1 meal logged.' : `${meals} meals logged.`}</p>
                </CollapsibleContent>
              </Collapsible>
            </CardContent>
          </Card>
        </OverviewReveal>

        <OverviewReveal>
          <Card className={CARD}>
            <CardContent className="px-4">
              <section aria-label="Water" className="grid gap-3.5">
                <div className="flex items-center gap-3">
                  <Chip icon="droplet" />
                  <h2 className="min-w-0 flex-1 truncate text-[1.0625rem] text-ink">Water</h2>
                  <span className="inline-flex items-center gap-1 text-[0.9375rem] text-ink-2">
                    {ml >= WATER_GOAL && (
                      <span aria-hidden="true">
                        <HealthIcon name="check" size={14} />
                      </span>
                    )}
                    {ml >= WATER_GOAL ? 'Goal reached' : `${Math.floor(waterProgress * 100)}% of goal`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <p aria-live="polite">
                    <b className="num text-[1.75rem] font-semibold tracking-tight text-ink">{r0(ml)}</b>
                    <small className="text-[0.9375rem] text-ink-2">{` ml of ${r0(WATER_GOAL)}`}</small>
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
                        className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-xl font-semibold text-ink active:opacity-70"
                      >
                        −
                      </button>
                    )}
                    <Button
                      aria-label={`Add ${WATER_STEP} ml of water`}
                      onClick={() => {
                        haptics.tap()
                        change(WATER_STEP)
                      }}
                      className={cn(BTN, 'gap-1.5 px-4 text-sm')}
                    >
                      <HealthIcon name="plus" size={15} />
                      Log water
                    </Button>
                  </div>
                </div>
                <Thin label={`Water, ${r0(ml)} of ${r0(WATER_GOAL)} ml`} fraction={waterProgress} tone="var(--h-water)" />
              </section>
            </CardContent>
          </Card>
        </OverviewReveal>
      </section>
    </MotionConfig>
  )
}
