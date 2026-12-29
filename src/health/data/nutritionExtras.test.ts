// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { nutritionCoverage, nutritionFields, nutritionGoals, readNutritionFields, setNutritionGoals } from './nutritionExtras'
import { parseEstimate } from './gemini'
import type { FoodEntry } from './food'

afterEach(() => localStorage.removeItem('h2ai.nutrition.extra-goals.v1'))

describe('optional nutrition', () => {
  it('distinguishes unknown from zero and reports partial totals', () => {
    const base = { id: 'a', at: 1, name: 'Oats', kcal: 100, protein: 3, carbs: 10, fat: 1, source: 'manual' } satisfies FoodEntry
    expect(nutritionCoverage([{ ...base, fiber: 0 }, { ...base, id: 'b' }], 'fiber')).toEqual({ total: 0, recorded: 1, meals: 2 })
    expect(readNutritionFields({ fiber: '', addedSugar: '0', ultraProcessed: '' })).toEqual({ fiber: undefined, addedSugar: 0, ultraProcessed: undefined })
    expect(() => readNutritionFields({ fiber: '-1', addedSugar: '', ultraProcessed: '' })).toThrow()
  })

  it('keeps unknown model values unknown and accepts explicit zero and false', () => {
    const estimate = parseEstimate(JSON.stringify({ calories: 100, fiber_g: null, added_sugar_g: 0, ultra_processed: false }), [])
    expect(nutritionFields(estimate)).toEqual({ fiber: '', addedSugar: '0', ultraProcessed: 'no' })
  })

  it('stores editable targets and rejects invalid goals', () => {
    expect(nutritionGoals()).toEqual({ fiber: 30, proteinPerKg: 1.6 })
    setNutritionGoals({ fiber: 35, proteinPerKg: 1.2 })
    expect(nutritionGoals()).toEqual({ fiber: 35, proteinPerKg: 1.2 })
    expect(() => setNutritionGoals({ fiber: 0, proteinPerKg: 1.6 })).toThrow()
  })
})
