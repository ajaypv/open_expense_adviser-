// @vitest-environment jsdom
import '../../test/dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { calorieGoal } from './goals'
import { STEPS_MAX, STEPS_MIN, applyGoalPlan, cachedGoalPlan, parseGoalPlan, planInUse } from './goalPlan'
import { stepGoal } from './walking'

const good = { steps: 9300, kcal: 1930, activeMinutes: 42, focus: 'lose', headline: 'Walk a little more each day to lose weight steadily.', why: ['You walk 7,400 steps now.', 'Your goal is 70 kg.'] }

describe('parseGoalPlan', () => {
  it('reads the goals, rounding steps to 500, calories to 50 and minutes to 5', () => {
    const p = parseGoalPlan(JSON.stringify(good), 5)
    expect(p).toMatchObject({ at: 5, steps: 9500, kcal: 1950, activeMinutes: 40, focus: 'lose' })
    expect(p.why).toHaveLength(2)
  })

  it('reads JSON that has words around it', () => {
    expect(parseGoalPlan(`Here you go: ${JSON.stringify(good)} Good luck!`).steps).toBe(9500)
  })

  it('keeps the goals within what is sensible', () => {
    expect(parseGoalPlan(JSON.stringify({ ...good, steps: 90_000 })).steps).toBe(STEPS_MAX)
    expect(parseGoalPlan(JSON.stringify({ ...good, steps: 400 })).steps).toBe(STEPS_MIN)
    expect(parseGoalPlan(JSON.stringify({ ...good, kcal: 300 })).kcal).toBeNull()
    expect(parseGoalPlan(JSON.stringify({ ...good, kcal: null })).kcal).toBeNull()
    expect(parseGoalPlan(JSON.stringify({ ...good, activeMinutes: 900, focus: 'nonsense' }))).toMatchObject({ activeMinutes: 120, focus: 'fitness' })
  })

  it('refuses an answer with no steps or no headline', () => {
    expect(() => parseGoalPlan('not json')).toThrow(/Could not read the goals/)
    expect(() => parseGoalPlan(JSON.stringify({ ...good, steps: 'many' }))).toThrow()
    expect(() => parseGoalPlan(JSON.stringify({ ...good, headline: '' }))).toThrow()
  })
})

describe('using a plan', () => {
  beforeEach(() => localStorage.clear())

  it('sets the step goal and the calorie goal, and knows it is in use', () => {
    const p = parseGoalPlan(JSON.stringify(good))
    expect(planInUse(p)).toBe(false)
    applyGoalPlan(p)
    expect(stepGoal()).toBe(9500)
    expect(calorieGoal()).toBe(1950)
    expect(planInUse(p)).toBe(true)
  })

  it('leaves the calorie goal alone when the plan has none', () => {
    const before = calorieGoal()
    applyGoalPlan(parseGoalPlan(JSON.stringify({ ...good, kcal: null })))
    expect(calorieGoal()).toBe(before)
  })

  it('has no kept plan to begin with', () => {
    expect(cachedGoalPlan()).toBeNull()
  })
})
