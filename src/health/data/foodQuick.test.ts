import { describe, expect, it } from 'vitest'
import { frequentMeals, loggedDays, mealOf, type FoodEntry } from './food'

const at = (daysAgo: number, hour: number) => { const d = new Date(2026, 11, 29 - daysAgo, hour, 0); return d.getTime() }
const meal = (id: string, name: string, daysAgo: number, hour: number, kcal = 400): FoodEntry => ({ id, at: at(daysAgo, hour), name, kcal, protein: 20, carbs: 50, fat: 10, source: 'manual' })
const NOW = at(0, 13)

describe('mealOf', () => {
  it('names the part of the day', () => {
    expect([7, 12, 16, 20, 23, 2].map((h) => mealOf(new Date(2026, 11, 1, h).getTime()))).toEqual(['Breakfast', 'Lunch', 'Snack', 'Dinner', 'Snack', 'Snack'])
  })
})

describe('frequentMeals', () => {
  it('puts what is eaten often and near this hour first, each name once, with its latest numbers', () => {
    const list = [
      meal('a', 'Dal rice', 3, 13, 500), meal('b', 'dal  rice', 1, 13, 560), meal('c', 'Dal rice', 9, 12.5, 520),
      meal('d', 'Oats with banana', 1, 8, 340), meal('e', 'Oats with banana', 2, 8, 340), meal('f', 'Oats with banana', 5, 8, 340),
      meal('g', 'Paneer wrap', 2, 13),
    ]
    const r = frequentMeals(list, NOW)
    expect(r.map((x) => x.entry.name.toLowerCase().replace(/\s+/g, ' '))).toEqual(['dal rice', 'paneer wrap', 'oats with banana'])
    expect(r[0].times).toBe(3)
    expect(r[0].entry.kcal).toBe(560)
  })
  it('leaves out blanks and zero-calorie entries and respects the limit', () => {
    const list = [meal('a', '  ', 1, 13), meal('b', 'Water', 1, 13, 0), ...Array.from({ length: 10 }, (_, i) => meal(`m${i}`, `Meal ${i}`, 1, 13))]
    const r = frequentMeals(list, NOW, 4)
    expect(r).toHaveLength(4)
    expect(r.some((x) => x.entry.name.trim() === '' || x.entry.kcal === 0)).toBe(false)
  })
})

describe('loggedDays', () => {
  it('counts a day as kept from two logs, oldest first with today last', () => {
    const list = [meal('a', 'x', 0, 8), meal('b', 'y', 0, 13), meal('c', 'z', 1, 20), meal('d', 'p', 3, 9), meal('e', 'q', 3, 19)]
    const d = loggedDays(list, NOW, 7)
    expect(d).toHaveLength(7)
    expect(d[6]).toMatchObject({ logs: 2, kept: true })
    expect(d[5]).toMatchObject({ logs: 1, kept: false })
    expect(d[3]).toMatchObject({ logs: 2, kept: true })
    expect(d.filter((x) => x.kept)).toHaveLength(2)
  })
})
