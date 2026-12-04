// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { app } from '../core/store'
import * as Food from './food'
import { foodExport } from './makeExport'

const at = (daysAgo: number, hour: number) => {
  const d = new Date()
  d.setHours(hour, 0, 0, 0)
  return d.getTime() - daysAgo * 86_400_000
}

beforeEach(() => {
  for (const e of [...Food.foodEntries()]) Food.removeFood(e.id)
  app.days = 1
})

describe('foodExport', () => {
  it('is nothing when no meal was logged in the range', () => {
    Food.addFood({ at: at(3, 9), name: 'Old', kcal: 100, protein: 1, carbs: 1, fat: 1, source: 'photo' })
    expect(foodExport()).toBeUndefined()
  })

  it('adds up each day of the range and lists the meals', () => {
    app.days = 2
    Food.addFood({ at: at(0, 1), name: 'Oats', kcal: 300, protein: 10, carbs: 50, fat: 5, source: 'photo' })
    Food.addFood({ at: at(0, 2), name: 'Soup', kcal: 150, protein: 5, carbs: 20, fat: 3, source: 'manual' })
    Food.addFood({ at: at(1, 9), name: 'Dal', kcal: 500, protein: 20, carbs: 80, fat: 10, source: 'search' })
    const out = foodExport()!
    expect(out.byDay).toHaveLength(2)
    expect(out.byDay.find((d) => d.kcal === 450)).toMatchObject({ protein: 15, carbs: 70, fat: 8 })
    expect(out.meals.map((m) => `${m.name}:${m.source}`)).toEqual(['Dal:search', 'Oats:photo', 'Soup:manual'])
  })
})

describe('the food log', () => {
  it('changes a meal in place, keeping its id', () => {
    Food.addFood({ at: at(0, 3), name: 'Rice', kcal: 200, protein: 4, carbs: 40, fat: 1, source: 'manual' })
    const [meal] = Food.foodEntries()
    Food.updateFood(meal.id, { name: 'Rice and dal', kcal: 450 })
    expect(Food.foodEntries()).toEqual([{ ...meal, name: 'Rice and dal', kcal: 450 }])
  })
})
