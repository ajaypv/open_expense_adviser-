import { useReducer, useState, type ReactNode } from 'react'
import { useToday } from '../../../data/useToday'
import { useCountUp } from '../../../ui/motion'
import { requestRefresh } from '../../core/events'
import { DAY, startOfDay } from '../../core/util'
import * as Food from '../../data/food'
import { calorieGoal, macroTargets, setCalorieGoal } from '../../data/goals'
import { useHealthUi } from '../HealthUi'
import { n0 } from './format'
import { CardHead, KitCard } from './primitives'
import { GoalSheet, Ring } from './Ring'
import { useVersion } from './useVersion'

export interface NutritionRingProps {
  /** How far round, 0 to 1. */
  pct: number
  size: number
  tone: string
  /** Past the target: the arc turns red. */
  over?: boolean
  /** The figure in the middle. */
  value: ReactNode
  /** A word under the figure (only fits in the big ring). */
  caption?: string
}

/** A ring with a figure in the middle: the big calorie ring, or one of the three small macro rings. */
export function NutritionRing({ pct, size, tone, over, value, caption }: NutritionRingProps) {
  const big = size >= 90
  return (
    <Ring pct={pct} size={size} stroke={big ? 11 : 6} tone={tone} over={over}>
      <b className={`font-bold tabular-nums tracking-tight text-ink ${big ? 'text-[1.7rem]' : 'text-[0.82rem]'}`}>{value}</b>
      {caption && <span className="text-xs font-semibold text-muted">{caption}</span>}
    </Ring>
  )
}

function Macro({ label, v, target, tone }: { label: string; v: number; target: number; tone: string }) {
  return (
    <div className="grid justify-items-center gap-0.5 text-center" role="group" aria-label={`${label}, ${n0(v)} of ${target} g`}>
      <NutritionRing pct={v / target} size={52} tone={tone} value={n0(v)} />
      <span className="mt-1 text-sm font-semibold text-ink">{label}</span>
      <small className="text-xs text-ink-2">of {target} g</small>
    </div>
  )
}

export interface NutritionRingsProps {
  /** Tapping the card opens this. Defaults to the food log sheet (`openSheet('food')`). The goal button always opens the goal editor. */
  onOpen?: () => void
}

/**
 * Calories left today as one big ring and protein, carbs and fat as three small rings against targets worked out from the calorie goal
 * (25% protein, 50% carbs, 25% fat). Tap the card for the food log; "Goal" opens a small sheet to change the daily calories. Reads the
 * meals itself and redraws when one is added.
 */
export function NutritionRings({ onOpen }: NutritionRingsProps) {
  useVersion()
  const { openSheet } = useHealthUi()
  const today = useToday()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [editing, setEditing] = useState(false)
  const goal = calorieGoal()
  const t = macroTargets(goal)
  const from = startOfDay(today).getTime()
  const meals = Food.inRange(from, from + DAY - 1)
  const eaten = Food.totalsOf(meals)
  const left = goal - eaten.kcal
  const over = left < 0
  const shown = useCountUp(Math.abs(Math.round(left)), 'nutrition-left')
  return (
    <>
      <KitCard slug="food" onOpen={onOpen ?? (() => openSheet('food'))} openLabel="Food log">
        <CardHead
          icon="food"
          label="Calories today"
          slug="food"
          aside={
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="relative z-10 -my-2 flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-ink underline decoration-ink/30 underline-offset-4"
            >
              Goal {n0(goal)}
            </button>
          }
        />
        <div className="mt-3 flex items-center gap-5">
          <NutritionRing pct={eaten.kcal / goal} size={124} tone="var(--ink)" over={over} value={Math.round(shown).toLocaleString()} caption={over ? 'over' : 'left'} />
          <div className="grid gap-3">
            <div>
              <b className="block text-xl font-bold tabular-nums text-ink">{n0(eaten.kcal)}</b>
              <span className="text-sm text-ink-2">eaten</span>
            </div>
            <div>
              <b className="block text-xl font-bold tabular-nums text-ink">{n0(goal)}</b>
              <span className="text-sm text-ink-2">goal</span>
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          <Macro label="Protein" v={eaten.protein} target={t.protein} tone="#2e9d6b" />
          <Macro label="Carbs" v={eaten.carbs} target={t.carbs} tone="#d9730d" />
          <Macro label="Fat" v={eaten.fat} target={t.fat} tone="#3b82c4" />
        </div>
        {!meals.length && <p className="mt-3 text-[0.9375rem] text-ink-2">Nothing logged yet today. Tap + and take a photo of your meal.</p>}
      </KitCard>
      {editing && (
        <GoalSheet
          title="Daily calorie goal"
          label="Calories a day"
          value={goal}
          min={800}
          max={6000}
          step={50}
          rangeText="Pick a goal between 800 and 6,000 calories."
          hint="Protein, carbs and fat targets follow from this (25% protein, 50% carbs, 25% fat). A dietitian can set a better number for you."
          onSave={(v) => {
            setCalorieGoal(v)
            redraw()
            requestRefresh()
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  )
}
