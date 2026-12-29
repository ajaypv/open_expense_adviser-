import { beforeEach, describe, expect, it } from 'vitest'
import { dietBalanceOn, dietBalanceTrend, yesterdayFoodDay } from './dietBalance'
import * as Food from './food'

const NOW = new Date(2026, 11, 29, 10, 0)
const yesterday = yesterdayFoodDay(NOW)
const at = (h: number) => new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate(), h).getTime()
const add = (name: string, h: number, kcal: number, protein: number, carbs: number, fat: number) => Food.addFood({ at: at(h), name, kcal, protein, carbs, fat, source: 'manual' })

describe('diet balance', () => {
  beforeEach(() => {
    Food.skipPersist()
    for (const e of [...Food.foodEntries()]) Food.removeFood(e.id)
  })

  it('says nothing about a day with no meals or one meal, and never scores it low', () => {
    expect(dietBalanceOn(yesterday).score).toBeNull()
    add('Oats with banana', 8, 340, 11, 62, 6)
    const one = dietBalanceOn(yesterday)
    expect(one.score).toBeNull()
    expect(one.status).toBe('Limited data')
    expect(one.reason).toMatch(/at least two/)
  })

  it('scores a finished day by itself once two meals are logged: nothing to mark complete', () => {
    add('Oats with banana', 8, 340, 11, 62, 6)
    add('Dal rice', 20, 560, 20, 90, 12)
    const two = dietBalanceOn(yesterday)
    expect(two.reason).not.toMatch(/Confirm|complete/i)
    expect(two.score).not.toBeNull()
    expect(two.parts).toHaveLength(4)
  })

  it('does not score a day still in progress', () => {
    const today = new Date()
    Food.addFood({ at: today.getTime(), name: 'Oats with banana', kcal: 340, protein: 11, carbs: 62, fat: 6, source: 'manual' })
    Food.addFood({ at: today.getTime() + 1000, name: 'Dal rice', kcal: 560, protein: 20, carbs: 90, fat: 12, source: 'manual' })
    expect(dietBalanceOn(today).score).toBeNull()
  })

  it('counts the earlier days that could be scored in its trend, with no marking either', () => {
    expect(dietBalanceTrend(yesterday).days).toBe(0)
  })
})
