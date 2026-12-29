import { DEMO } from '../core/util'
import type { FoodEntry } from './food'

export type NutritionExtras = Pick<FoodEntry, 'fiber' | 'addedSugar' | 'ultraProcessed'>
export type NutritionFields = { fiber: string; addedSugar: string; ultraProcessed: '' | 'yes' | 'no' }

export function nutritionFields(value: NutritionExtras = {}): NutritionFields {
  return {
    fiber: value.fiber === undefined ? '' : String(value.fiber),
    addedSugar: value.addedSugar === undefined ? '' : String(value.addedSugar),
    ultraProcessed: value.ultraProcessed === undefined ? '' : value.ultraProcessed ? 'yes' : 'no',
  }
}

export function readNutritionFields(fields: NutritionFields): NutritionExtras {
  const amount = (text: string, label: string) => {
    if (!text.trim()) return undefined
    const value = Number(text)
    if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a non-negative number.`)
    return value
  }
  return {
    fiber: amount(fields.fiber, 'Fiber'),
    addedSugar: amount(fields.addedSugar, 'Added sugar'),
    ultraProcessed: fields.ultraProcessed === '' ? undefined : fields.ultraProcessed === 'yes',
  }
}

/** Totals are explicitly partial when some logged meals have no amount. */
export function nutritionCoverage(entries: FoodEntry[], key: 'fiber' | 'addedSugar') {
  const recorded = entries.flatMap((entry) => {
    const value = entry[key]
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? [value] : []
  })
  return { total: recorded.reduce((sum, value) => sum + value, 0), recorded: recorded.length, meals: entries.length }
}

export type NutritionGoals = { fiber: number; proteinPerKg: number }
const GOALS_KEY = 'h2ai.nutrition.extra-goals.v1'
const DEFAULT_GOALS: NutritionGoals = { fiber: 30, proteinPerKg: 1.6 }
let demoGoals: NutritionGoals = { ...DEFAULT_GOALS }

export function nutritionGoals(): NutritionGoals {
  const raw: unknown = DEMO ? demoGoals : JSON.parse(localStorage.getItem(GOALS_KEY) ?? 'null')
  if (raw === null) return { ...DEFAULT_GOALS }
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Nutrition goals are invalid.')
  const value = raw as Partial<NutritionGoals>
  if (typeof value.fiber !== 'number' || !Number.isFinite(value.fiber) || value.fiber < 1 || value.fiber > 100 ||
      typeof value.proteinPerKg !== 'number' || !Number.isFinite(value.proteinPerKg) || value.proteinPerKg < 0.1 || value.proteinPerKg > 4) {
    throw new Error('Nutrition goals are invalid.')
  }
  return { fiber: value.fiber, proteinPerKg: value.proteinPerKg }
}

export function setNutritionGoals(value: NutritionGoals) {
  if (!Number.isFinite(value.fiber) || value.fiber < 1 || value.fiber > 100 ||
      !Number.isFinite(value.proteinPerKg) || value.proteinPerKg < 0.1 || value.proteinPerKg > 4) {
    throw new RangeError('Choose fiber from 1 to 100 g and protein from 0.1 to 4 g/kg.')
  }
  if (DEMO) demoGoals = value
  else localStorage.setItem(GOALS_KEY, JSON.stringify(value))
}
