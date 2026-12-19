/**
 * The daily goals: steps and calories. Kept on the phone and used across the app (the walking card, the calorie ring, the AI summary).
 * Opened with `openSheet('goals')`, or `openSheet('goals', { focus: 'steps' | 'calories' })` to start on one of them.
 */
import { useRef, useState } from 'react'
import { requestRefresh } from '../../core/events'
import { haptics } from '../../core/haptics'
import { toast } from '../../core/notify'
import { calorieGoal, macroTargets, setCalorieGoal } from '../../data/goals'
import { setStepGoal, stepGoal } from '../../data/walking'
import { WATER_GOAL } from '../../data/water'
import { HButton, HSheet } from '../ui'
import { Field, Small } from '../screens/more/common'
import { inputClass } from '../screens/more/formUtil'
import type { SheetViewProps } from './index'

const STEP_RANGE = [1000, 50_000] as const
const CALORIE_RANGE = [800, 6000] as const

export default function GoalsSheet({ onClose, props }: SheetViewProps) {
  const [steps, setSteps] = useState(() => String(stepGoal()))
  const [kcal, setKcal] = useState(() => String(calorieGoal()))
  const stepBox = useRef<HTMLInputElement>(null)
  const kcalBox = useRef<HTMLInputElement>(null)
  const macros = macroTargets(Number(kcal) >= CALORIE_RANGE[0] && Number(kcal) <= CALORIE_RANGE[1] ? Number(kcal) : calorieGoal())

  function save() {
    const s = Number(steps)
    const k = Number(kcal)
    if (!(s >= STEP_RANGE[0] && s <= STEP_RANGE[1])) {
      toast('Pick a goal between 1,000 and 50,000 steps.')
      stepBox.current?.focus()
      return
    }
    if (!(k >= CALORIE_RANGE[0] && k <= CALORIE_RANGE[1])) {
      toast('Pick a goal between 800 and 6,000 calories.')
      kcalBox.current?.focus()
      return
    }
    setStepGoal(s)
    setCalorieGoal(k)
    haptics.tap()
    onClose()
    requestRefresh()
  }

  return (
    <HSheet open onClose={onClose} title="Daily goals">
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <Field id="goal-steps" label="Steps a day" hint="About 8,000 steps a day is a common reference. The best goal is one you can keep.">
          <input
            ref={stepBox}
            id="goal-steps"
            type="number"
            inputMode="numeric"
            min={STEP_RANGE[0]}
            max={STEP_RANGE[1]}
            step={500}
            autoFocus={props.focus !== 'calories'}
            value={steps}
            onChange={(e) => setSteps(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field id="goal-kcal" label="Calories a day" hint="Protein, carbs and fat targets follow from this (25% protein, 50% carbs, 25% fat). A dietitian can set a better number for you.">
          <input
            ref={kcalBox}
            id="goal-kcal"
            type="number"
            inputMode="numeric"
            min={CALORIE_RANGE[0]}
            max={CALORIE_RANGE[1]}
            step={50}
            autoFocus={props.focus === 'calories'}
            value={kcal}
            onChange={(e) => setKcal(e.target.value)}
            className={inputClass}
          />
        </Field>
        <p className="text-ink" aria-live="polite">{`Targets: protein ${macros.protein} g, carbs ${macros.carbs} g, fat ${macros.fat} g a day`}</p>
        <Small>{`Water: ${WATER_GOAL.toLocaleString()} ml a day. This one is fixed for now.`}</Small>
        <HButton type="submit">Save goals</HButton>
      </form>
    </HSheet>
  )
}
