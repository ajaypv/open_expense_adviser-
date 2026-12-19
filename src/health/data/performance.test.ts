import { describe, expect, it } from 'vitest'
import { consistencyOf, recoveryOf, recoveryZone, sleepNeedOf, sleepPerformance, strainFromLoad, strainOf, strainTarget, strainZone, trimpPerMinute, type NightLike } from './performance'

const night = (day: number, bedHour: number, hours: number, efficiency = 0.92): NightLike => {
  const start = new Date(2026, 11, day, bedHour, 0)
  const end = new Date(start.getTime() + hours * 3_600_000)
  return { start: start.toISOString(), end: end.toISOString(), totalMinutes: hours * 60, asleepMinutes: Math.round(hours * 60 * efficiency) }
}
/** Nights newest first, one a day, all alike. */
const steady = (n: number, bedHour = 23, hours = 8) => Array.from({ length: n }, (_, i) => night(20 - i, bedHour, hours))

describe('sleep need', () => {
  it('is the usual, plus effort, plus a share of the lost sleep', () => {
    const need = sleepNeedOf(steady(14), 21)
    expect(need.baseline).toBeGreaterThanOrEqual(420)
    expect(need.baseline).toBeLessThanOrEqual(510)
    expect(need.strainAdd).toBe(45)
    expect(need.total).toBe(need.baseline + 45 + need.debt)
  })
  it('asks for nothing extra after an easy day with no debt', () => {
    const nights = steady(14, 22, 9)
    const need = sleepNeedOf(nights, 0)
    expect(need.strainAdd).toBe(0)
    expect(need.debt).toBe(0)
  })
  it('caps the catch-up at an hour', () => {
    const short = Array.from({ length: 10 }, (_, i) => ({ ...night(20 - i, 1, 4), asleepMinutes: 200 }))
    expect(sleepNeedOf(short, null).debt).toBeLessThanOrEqual(60)
  })
})

describe('sleep consistency', () => {
  it('is perfect for the same night and falls as bedtime drifts', () => {
    const base = steady(6)
    expect(consistencyOf(base[0], base.slice(1))).toBe(100)
    const late = [night(20, 2, 8), ...base.slice(1)]
    const drift = consistencyOf(late[0], late.slice(1))!
    expect(drift).toBeLessThan(80)
  })
  it('needs at least two earlier nights', () => {
    expect(consistencyOf(steady(1)[0], steady(2).slice(1))).toBeNull()
  })
})

describe('sleep performance', () => {
  it('scores a full, regular, efficient night highly and a short one lower', () => {
    const good = sleepPerformance(steady(10), 0)!
    const bad = sleepPerformance([{ ...night(21, 1, 4.5), asleepMinutes: 200 }, ...steady(9)], 0)!
    expect(good.score).toBeGreaterThan(85)
    expect(bad.score).toBeLessThan(good.score - 30)
    expect(good.parts.map((p) => p.name)).toEqual(['Sufficiency', 'Consistency', 'Efficiency'])
  })
  it('works with one night and leaves out what it cannot measure', () => {
    const one = sleepPerformance(steady(1), null)!
    expect(one.parts.map((p) => p.name)).toEqual(['Sufficiency', 'Efficiency'])
  })
})

const series = (n: number, base: number, wobble: number, latest?: number) =>
  Array.from({ length: n }, (_, i) => (i === n - 1 && latest !== undefined ? latest : base + (i % 2 ? wobble : -wobble)))

describe('recovery', () => {
  it('is green for a night better than usual, red for one far worse, and about the middle on a usual one', () => {
    const usual = recoveryOf({ hrv: series(30, 60, 4), resting: series(30, 55, 1), breathing: series(30, 15, 0.2), sleepPerformance: 80 })!
    const great = recoveryOf({ hrv: series(30, 60, 4, 85), resting: series(30, 55, 1, 51), breathing: series(30, 15, 0.2), sleepPerformance: 95 })!
    const poor = recoveryOf({ hrv: series(30, 60, 4, 35), resting: series(30, 55, 1, 63), breathing: series(30, 15, 0.2), sleepPerformance: 55 })!
    expect(great.zone).toBe('green')
    expect(poor.zone).toBe('red')
    expect(usual.score).toBeGreaterThan(45)
    expect(usual.score).toBeLessThan(75)
    expect(great.score).toBeGreaterThan(usual.score)
    expect(poor.score).toBeLessThan(usual.score)
  })
  it('pulls the score down when breathing jumps, and only then', () => {
    const base = { hrv: series(30, 60, 4), resting: series(30, 55, 1), sleepPerformance: 80 }
    const calm = recoveryOf({ ...base, breathing: series(30, 15, 0.3, 15) })!
    const jumped = recoveryOf({ ...base, breathing: series(30, 15, 0.3, 19) })!
    expect(jumped.score).toBeLessThan(calm.score)
  })
  it('stays within 1 to 99 and says it is calibrating until the baseline is full', () => {
    const r = recoveryOf({ hrv: series(12, 60, 3), resting: series(12, 55, 1), breathing: [], sleepPerformance: null })!
    expect(r.score).toBeGreaterThanOrEqual(1)
    expect(r.score).toBeLessThanOrEqual(99)
    expect(r.calibrating).toBe(true)
  })
  it('returns nothing without a week of readings', () => {
    expect(recoveryOf({ hrv: series(5, 60, 3), resting: [], breathing: [], sleepPerformance: 80 })).toBeNull()
  })
  it('puts the zones where WHOOP does', () => {
    expect([1, 33, 34, 66, 67, 99].map(recoveryZone)).toEqual(['red', 'red', 'yellow', 'yellow', 'green', 'green'])
  })
})

describe('strain', () => {
  it('rises with effort and never reaches 21', () => {
    expect(strainFromLoad(0)).toBe(0)
    expect(strainFromLoad(100)).toBeLessThan(strainFromLoad(300))
    expect(strainFromLoad(100000)).toBeLessThan(21.01)
    expect(strainFromLoad(56)).toBeLessThan(6)
  })
  it('weights hard minutes far more than easy ones', () => {
    expect(trimpPerMinute(150, 55, 185)).toBeGreaterThan(trimpPerMinute(100, 55, 185) * 4)
    expect(trimpPerMinute(50, 55, 185)).toBe(0)
  })
  it('names the zones at 10, 14 and 18', () => {
    expect([0, 9.9, 10, 13.9, 14, 17.9, 18, 20].map(strainZone)).toEqual(['light', 'light', 'moderate', 'moderate', 'high', 'high', 'all-out', 'all-out'])
  })
  const quiet = Array.from({ length: 24 }, (_, h) => ({ start: new Date(2026, 11, 20, h).toISOString(), hr: 62 }))
  it('is low on a quiet day and higher with a hard workout', () => {
    const base = { hours: quiet, rest: 55, max: 185, steps: null, activeKcal: null }
    const calm = strainOf({ ...base, workouts: [] })!
    const run = strainOf({ ...base, workouts: [{ start: new Date(2026, 11, 20, 7).toISOString(), end: new Date(2026, 11, 20, 8).toISOString(), minutes: 60, zoneMinutes: [5, 10, 25, 20, 0] }] })!
    expect(calm.source).toBe('heart')
    expect(calm.strain).toBeLessThan(7)
    expect(run.strain).toBeGreaterThan(calm.strain + 3)
    expect(run.fromWorkouts).toBeGreaterThan(0.3)
  })
  it('falls back to steps and calories without heart rate, and to nothing without either', () => {
    const none = { hours: [], workouts: [], rest: 55, max: 185 }
    expect(strainOf({ ...none, steps: null, activeKcal: null })).toBeNull()
    const guess = strainOf({ ...none, steps: 10_000, activeKcal: 400 })!
    expect(guess.source).toBe('estimate')
    expect(guess.strain).toBeGreaterThan(5)
  })
  it('aims higher the better recovered you are', () => {
    expect(strainTarget('green')[0]).toBeGreaterThan(strainTarget('yellow')[0])
    expect(strainTarget('yellow')[0]).toBeGreaterThan(strainTarget('red')[0])
  })
})
