/** The weight plan by the rule of thumb: 1 kg of fat is 7,700 kcal, maintenance is weight x 30, 10,000 steps burn 500 kcal. */
import { describe, expect, it } from 'vitest'
import { spanOf, wayText, weightPlan } from './weightPlan'

describe('the worked example: 90 kg to 80 kg', () => {
  const p = weightPlan(90, 80)!

  it('has the kcal and the maintenance of the example', () => {
    expect(p.toLose).toBe(10)
    expect(p.totalKcal).toBe(77_000)
    expect(p.maintenance).toBe(2700)
    expect(p.cap).toBe(1000)
  })

  it('walking only or eating 500 kcal less takes 154 days, both together 77', () => {
    const [walk, diet, both] = p.ways
    expect(walk).toMatchObject({ id: 'walk', deficit: 500, intake: null, steps: 10_000, days: 154 })
    expect(diet).toMatchObject({ id: 'diet', deficit: 500, intake: 2200, steps: null, days: 154 })
    expect(both).toMatchObject({ id: 'both', deficit: 1000, intake: 2200, steps: 10_000, days: 77, kgPerWeek: 0.9 })
  })

  it('says it in words', () => {
    expect(wayText(p.ways[2])).toBe('Eat about 2,200 kcal a day and walk about 10,000 steps a day')
    expect(wayText(p.ways[0])).toBe('Walk about 10,000 steps a day')
    expect(spanOf(154)).toBe('5 months')
    expect(spanOf(77)).toBe('2.5 months')
    expect(spanOf(9)).toBe('9 days')
    expect(spanOf(35)).toBe('5 weeks')
  })
})

describe('keeping it gentle', () => {
  it('never asks for a gap over 1% of the body weight a week', () => {
    const p = weightPlan(60, 55)! // 1% of 60 kg a week is about 0.6 kg, about 650 kcal a day
    expect(p.cap).toBe(650)
    for (const w of p.ways) expect(w.deficit).toBeLessThanOrEqual(p.cap)
    expect(p.ways[2].deficit).toBe(650)
    expect(p.ways[2].intake).toBe(60 * 30 - 150) // 650 under, of which 500 is walking
  })

  it('never says to eat under 1,200 kcal', () => {
    const p = weightPlan(45, 40)! // maintenance 1,350, so eating less can take off only 150
    for (const w of p.ways) if (w.intake !== null) expect(w.intake).toBeGreaterThanOrEqual(1200)
  })

  it('has no plan when the goal is not below the weight', () => {
    expect(weightPlan(70, 70)).toBeNull()
    expect(weightPlan(60, 70)).toBeNull()
    expect(weightPlan(70, 0)).toBeNull()
  })
})
