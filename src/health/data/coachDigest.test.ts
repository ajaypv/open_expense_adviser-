// @vitest-environment jsdom
/** The figures the coach is given are worked out in code from the logs; they follow the privacy switches and say when there is too little data. */
import { beforeEach, describe, expect, it } from 'vitest'
import { DAY, dayKey, startOfDay } from '../core/util'
import { setCtx } from './aiContext'
import { coachDigest, coachFacts, coachSignals } from './coachDigest'
import * as Food from './food'
import type { AppData } from './health'
import { addScan, resetScansForTest } from './bodyScan'
import { logWeight, removeWeight, setWeightGoal, weightEntries } from './weight'

const today = startOfDay(new Date())
const ago = (n: number) => new Date(today.getTime() - n * DAY)

function data(sleepMinutes: number[] = []): AppData {
  const sleep = sleepMinutes.map((m, i) => {
    const end = new Date(ago(i + 1).getTime() + 6.5 * 3_600_000)
    const start = new Date(end.getTime() - (m + 20) * 60_000)
    return { start: start.toISOString(), end: end.toISOString(), totalMinutes: m + 20, asleepMinutes: m, stages: {}, source: 't' }
  })
  return { now: new Date(), days: 7, byId: new Map(), withData: [], results: [], sleep, workouts: [], stress: null, spo2: null, insights: null, empty: [], denied: [], problems: [] } as unknown as AppData
}

function meals(days: number, protein: number, kcal = 1800) {
  for (let i = 1; i <= days; i++) Food.addFood({ at: ago(i).getTime() + 12 * 3_600_000, name: 'Rice and dal', kcal, protein, carbs: 200, fat: 50, source: 'manual' })
}

beforeEach(() => {
  localStorage.clear()
  for (const e of [...Food.foodEntries()]) Food.removeFood(e.id)
  for (const e of [...weightEntries()]) removeWeight(e.day)
  setWeightGoal(null)
  resetScansForTest()
})

describe('the food in the digest', () => {
  it('works out the averages against the person\'s own goal and says what stands out', () => {
    meals(5, 40)
    const f = coachFacts(data())
    expect(f.food).toMatchObject({ days: 5, kcal: 1800, protein: 40, goalKcal: 2000, proteinTarget: 125 })
    const text = coachDigest(data()).join('\n')
    expect(text).toContain('Food over 5 logged days of the last 7: average 1,800 kcal (goal 2,000) and 40 g protein (target about 125 g)')
    expect(coachSignals(data()).map((s) => s.id)).toContain('protein')
  })

  it('does not judge a pattern from two days', () => {
    meals(2, 40)
    const text = coachDigest(data()).join('\n')
    expect(text).toContain('too few to judge a pattern')
    expect(coachSignals(data()).map((s) => s.id)).not.toContain('protein')
  })

  it('counts the late meals', () => {
    for (let i = 1; i <= 4; i++) Food.addFood({ at: ago(i).getTime() + 22 * 3_600_000, name: 'Noodles', kcal: 600, protein: 15, carbs: 80, fat: 20, source: 'manual' })
    expect(coachFacts(data()).food?.lateDays).toBe(4)
    expect(coachSignals(data()).map((s) => s.id)).toContain('late')
  })
})

describe('the weight in the digest', () => {
  it('gives the pace, the distance to the goal and the weeks it would take', () => {
    ;[28, 21, 14, 7, 0].forEach((back, i) => logWeight(dayKey(ago(back)), 76 - i * 0.5))
    setWeightGoal(70)
    const w = coachFacts(data()).weight!
    expect(w.latest).toBe(74)
    expect(w.perWeek).toBeCloseTo(-0.5, 1)
    expect(w.toGo).toBeCloseTo(4, 1)
    expect(Math.round(w.weeksLeft!)).toBe(8)
    const text = coachDigest(data()).join('\n')
    expect(text).toContain('latest 74 kg; down 0.5 kg a week')
    expect(text).toContain('Goal 70 kg, 4 kg to lose; at this pace about 8 weeks')
  })

  it('gives the weight plan by the rule of thumb, with its limits, and a question to ask about it', () => {
    ;[28, 0].forEach((back, i) => logWeight(dayKey(ago(back)), 75 - i))
    setWeightGoal(70)
    const text = coachDigest(data()).join('\n')
    expect(text).toContain('Weight plan (a rough rule of thumb, an estimate and not a promise): 74 kg to 70 kg is 4 kg, about 30,800 kcal')
    expect(text).toContain('about 2,220 a day (weight x 30)')
    expect(text).toMatch(/Never suggest a gap bigger than about 800 kcal a day/)
    expect(coachSignals(data()).find((s) => s.id === 'goalplan')?.ask).toBe('Walk me through my plan to reach my goal')
    setWeightGoal(74)
    expect(coachDigest(data()).join('\n')).not.toContain('Weight plan')
  })

  it('calls a very fast change fast, and says nothing of a trend from one reading', () => {
    ;[14, 7, 0].forEach((back, i) => logWeight(dayKey(ago(back)), 80 - i * 2))
    setWeightGoal(70)
    expect(coachSignals(data()).find((s) => s.id === 'weight')?.text).toMatch(/fast/)
    for (const e of [...weightEntries()]) removeWeight(e.day)
    logWeight(dayKey(today), 80)
    expect(coachFacts(data()).weight?.perWeek).toBeNull()
  })
})

describe('the body scan in the digest', () => {
  it('gives the scale’s own numbers with the word under them, and what moved since the scan before', () => {
    addScan({ day: dayKey(ago(20)), values: { weight: 77.4, bodyFat: 25.2, bmr: 1629 }, source: 'typed' })
    addScan({ day: dayKey(ago(1)), values: { weight: 76.2, bodyFat: 24.1, bmr: 1629, metabolicAge: 28 }, labels: { bodyFat: 'HIGH' }, about: { age: 24 }, source: 'typed' })
    const text = coachDigest(data()).join('\n')
    expect(text).toContain("Body scan from the person's smart scale")
    expect(text).toContain('body fat 24.10 % (high)')
    expect(text).toContain('metabolic age 28 years')
    expect(text).toContain('The person is 24.')
    expect(text).toMatch(/Since the scan on \d{4}-\d{2}-\d{2}: body weight −1\.20, body fat −1\.10\./)
  })

  it('is left out with the body switch off, and when there is no scan', () => {
    expect(coachDigest(data()).join('\n')).not.toContain('Body scan')
    addScan({ day: dayKey(ago(1)), values: { weight: 76.2, bodyFat: 24.1, bmr: 1629 }, source: 'typed' })
    setCtx('body', false)
    expect(coachFacts(data()).scan).toBeUndefined()
  })
})

describe('sleep in the digest', () => {
  it('averages the nights and notes a short run', () => {
    const f = coachFacts(data([300, 320, 310, 330]))
    expect(f.sleep).toMatchObject({ nights: 4, short: 4 })
    expect(Math.round(f.sleep!.avg)).toBe(315)
    expect(coachSignals(data([300, 320, 310, 330])).map((s) => s.id)).toContain('sleep')
    expect(coachDigest(data([300, 320, 310, 330])).join('\n')).toMatch(/Sleep: average 5h 15m over the last 4 nights/)
  })
})

describe('the privacy switches', () => {
  it('leave out what is switched off', () => {
    meals(5, 40)
    logWeight(dayKey(today), 74)
    setCtx('food', false)
    setCtx('body', false)
    setCtx('sleep', false)
    const f = coachFacts(data([300, 300, 300]))
    expect(f.food).toBeUndefined()
    expect(f.weight).toBeUndefined()
    expect(f.sleep).toBeUndefined()
    expect(coachDigest(data([300, 300, 300])).join('\n')).not.toMatch(/Food|Weight|Sleep/)
  })

  it('give no figures for what has no data (only today\'s plan is left)', () => {
    const text = coachDigest(data()).join('\n')
    expect(text).not.toMatch(/Food|Weight|Sleep|Steps|Workouts/)
  })
})
