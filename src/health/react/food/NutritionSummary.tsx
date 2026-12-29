import { useState } from 'react'
import { GoalEditor } from '../kit/GoalEditor'
import { dayKey, errText, startOfDay } from '../../core/util'
import * as Food from '../../data/food'
import { nutritionCoverage, nutritionGoals, setNutritionGoals, type NutritionGoals } from '../../data/nutritionExtras'
import { validKg, weightEntries } from '../../data/weight'
import { useHealth } from '../HealthProvider'
import { useVersion } from '../kit/useVersion'

export function NutritionSummary() {
  const { data } = useHealth()
  useVersion()
  const [, redraw] = useState(0)
  const [error, setError] = useState('')
  const now = new Date()
  const meals = Food.inRange(startOfDay(now).getTime(), now.getTime())
  const fiber = nutritionCoverage(meals, 'fiber')
  const sugar = nutritionCoverage(meals, 'addedSugar')
  const knownProcessing = meals.filter((meal) => typeof meal.ultraProcessed === 'boolean')
  const localWeight = weightEntries().filter((point) => point.day <= dayKey(now) && validKg(point.kg)).at(-1)
  const healthWeight = data?.byId.get('weight')?.latest
  const healthDate = healthWeight ? new Date(healthWeight.at) : null
  const usableHealthWeight = healthWeight && healthDate && Number.isFinite(healthDate.getTime()) && healthDate <= now && validKg(healthWeight.value)
    ? { kg: healthWeight.value, day: dayKey(healthDate) } : null
  const weight = localWeight && (!usableHealthWeight || localWeight.day >= usableHealthWeight.day) ? localWeight.kg : usableHealthWeight?.kg
  let goals: NutritionGoals | null = null
  let readError = ''
  try { goals = nutritionGoals() } catch (e) { readError = `Could not read nutrition goals: ${errText(e)}` }
  const change = (key: keyof NutritionGoals, amount: number) => {
    if (!goals) return
    try {
      const current = goals[key]
      const next = Math.round((current + amount) * 10) / 10
      setNutritionGoals({ ...goals, [key]: next })
      setError('')
      redraw((value) => value + 1)
    } catch (e) { setError(`Could not save nutrition goals: ${errText(e)}`) }
  }
  const coverage = (recorded: number) => recorded === meals.length ? 'All meals' : `${recorded} of ${meals.length} logged meals`
  const protein = Food.totalsOf(meals).protein
  const metrics = [
    { label: 'Fiber', value: fiber.recorded ? `${Math.round(fiber.total * 10) / 10} g` : 'Not logged', detail: goals ? `Goal ${goals.fiber} g` : '', recorded: fiber.recorded },
    { label: 'Protein per kg', value: weight ? `${Math.round(protein / weight * 100) / 100} g/kg` : 'Need weight', detail: goals ? `Goal ${goals.proteinPerKg} g/kg` : '', recorded: 0 },
    { label: 'Added sugar', value: sugar.recorded ? `${Math.round(sugar.total * 10) / 10} g` : 'Not logged', detail: '', recorded: sugar.recorded },
    { label: 'Ultra-processed', value: knownProcessing.length ? `${knownProcessing.filter((meal) => meal.ultraProcessed).length} marked yes` : 'Not logged', detail: '', recorded: knownProcessing.length },
  ]
  return (
    <section aria-label="Today's nutrition targets" className="flex flex-col gap-3 rounded-3xl border border-border-button-default p-4">
      <h2 className="text-body-semibold text-text-primary">Today’s nutrition</h2>
      {meals.length ? <dl className="grid grid-cols-2 gap-3">
        {metrics.map(({ label, value, detail, recorded }) => (
          <div key={label} className="flex min-w-0 flex-col gap-1 border-t border-separator-border pt-3">
            <dt className="text-caption-1-medium text-text-secondary">{label}</dt>
            <dd className="text-headline-semibold text-text-primary tabular-nums wrap-anywhere">{value}</dd>
            {detail && <dd className="text-caption-1-regular text-text-secondary">{detail}</dd>}
            {recorded > 0 && <dd className="text-caption-1-regular text-text-secondary">{coverage(recorded)}</dd>}
          </div>
        ))}
      </dl> : <p className="text-body-2-regular text-text-secondary">Log your first meal to see fiber, protein and added sugar.</p>}
      {goals && <p className="text-caption-1-regular text-text-secondary">{weight ? `At ${Math.round(weight * 10) / 10} kg, your weight-based protein goal is ${Math.round(weight * goals.proteinPerKg)} g. This is separate from your calorie-based macros.` : 'Log your weight to see a weight-based protein goal.'}</p>}
      {goals && <GoalEditor title="Edit nutrition goals" goals={[
        { label: 'Fiber', value: goals.fiber, unit: 'g', step: 1, min: 1, max: 100, change: (by) => change('fiber', by) },
        { label: 'Protein per kg', value: goals.proteinPerKg, unit: 'g/kg', step: 0.1, min: 0.1, max: 4, change: (by) => change('proteinPerKg', by) },
      ]} />}
      {(readError || error) && <p role="alert" className="text-caption-1-regular text-text-error-primary">{error || readError}</p>}
    </section>
  )
}
