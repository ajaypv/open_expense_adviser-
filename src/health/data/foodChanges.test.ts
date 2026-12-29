// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { addFood, FOOD_CHANGED, loadFood, removeFood, updateFood } from './food'
import type { MealChange } from '../../native/breakReminders'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.removeItem('h2ai.food.v1')
  loadFood()
})

it('emits meal changes without including meal details', () => {
  localStorage.removeItem('h2ai.food.v1')
  loadFood()
  const listener = vi.fn()
  window.addEventListener(FOOD_CHANGED, listener)
  const id = addFood({ at: 100, name: 'Lunch', kcal: 400, protein: 10, carbs: 20, fat: 5, source: 'manual' })
  updateFood(id, { at: 200 })
  removeFood(id)
  expect(listener.mock.calls.map(([event]: [CustomEvent<MealChange>]) => event.detail)).toEqual([
    { action: 'added', id, at: 100 },
    { action: 'updated', id, at: 200 },
    { action: 'removed', id, at: 200 },
  ])
  window.removeEventListener(FOOD_CHANGED, listener)
})
