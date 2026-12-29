import { describe, expect, it } from 'vitest'
import { TYPICAL_REGULARITY, consistencyOf, recoveryOf, recoveryZone, regularityOf, shiftedLogistic, sleepNeedOf, sleepPerformance, strainFromLoad, strainOf, strainTarget, strainZone, trimpPerMinute, type NightLike } from './performance'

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

describe('sleep regularity', () => {
  it('is perfect for the same night every day and falls as the clock times move around', () => {
    const base = steady(7)
    expect(consistencyOf(base[0], base.slice(1))).toBe(100)
    expect(regularityOf(base)).toMatchObject({ index: 100, pairs: 6 })
    // Bedtime swinging between 23:00 and 03:00 from one day to the next is far less regular.
    const swing: NightLike[] = Array.from({ length: 7 }, (_, i) => {
      const wake = 27 - i
      const start = i % 2 ? new Date(2026, 11, wake, 3, 0) : new Date(2026, 11, wake - 1, 23, 0)
      return { start: start.toISOString(), end: new Date(start.getTime() + 8 * 3_600_000).toISOString(), totalMinutes: 480, asleepMinutes: 440 }
    })
    const r = regularityOf(swing)!
    expect(r.index).toBeLessThan(65)
    expect(consistencyOf(swing[0], swing.slice(1))).toBeLessThan(65)
  })
  it('compares an awake stretch as well as a sleeping one, so a late waking counts and a short night is not free', () => {
    const base = steady(7, 23, 8)
    const short = [night(20, 23, 4), ...base.slice(1)]
    expect(regularityOf(short)!.index).toBeLessThan(regularityOf(base)!.index)
  })
  it('skips a night missing from the record, and needs three nights in a row', () => {
    const gap = [night(20, 23, 8), night(19, 23, 8), night(17, 23, 8), night(16, 23, 8)]
    // Only 20/19 and 17/16 are consecutive: two comparisons, both identical.
    expect(regularityOf(gap)).toMatchObject({ index: 100, pairs: 2 })
    expect(regularityOf(steady(2))).toBeNull()
    expect(consistencyOf(steady(1)[0], steady(2).slice(1))).toBeNull()
  })
  it('shows the index in the sleep score and notes what adults usually score', () => {
    const r = sleepPerformance(steady(10), 0)!
    expect(r.regularity?.index).toBe(100)
    expect(r.parts.find((p) => p.name === 'Consistency')!.text).toContain(String(TYPICAL_REGULARITY))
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
  it('is green for a night better than usual, red for one far worse, and good on a usual one', () => {
    const usual = recoveryOf({ hrv: series(30, 60, 4), resting: series(30, 55, 1), breathing: series(30, 15, 0.2), sleepPerformance: 80, sleepMinutes: 450 })!
    const great = recoveryOf({ hrv: series(30, 60, 4, 85), resting: series(30, 55, 1, 51), breathing: series(30, 15, 0.2), sleepPerformance: 95, sleepMinutes: 480 })!
    const poor = recoveryOf({ hrv: series(30, 60, 4, 35), resting: series(30, 55, 1, 63), breathing: series(30, 15, 0.2), sleepPerformance: 55, sleepMinutes: 380 })!
    expect(great.zone).toBe('green')
    expect(poor.zone).toBe('red')
    // An ordinary morning is "good", not a warning: a usual day sits around 74.
    expect(usual.score).toBeGreaterThanOrEqual(67)
    expect(usual.score).toBeLessThan(85)
    expect(great.score).toBeGreaterThan(usual.score)
    expect(poor.score).toBeLessThan(usual.score)
    expect(usual.capped).toBeNull()
  })
  it('puts a usual reading at 74 on the shifted curve, and punishes a drop harder than it rewards a rise', () => {
    expect(Math.round(shiftedLogistic(0) * 1000) / 10).toBe(74.1)
    expect(Math.round(shiftedLogistic(1.5) * 1000) / 10).toBe(92.8)
    expect(Math.round(shiftedLogistic(-1.5) * 1000) / 10).toBe(38.9)
    expect(Math.round(shiftedLogistic(-2.5) * 1000) / 10).toBe(19)
  })
  it('pulls the score down when breathing rises by more than half a breath, and not for a small move or a fall', () => {
    const base = { hrv: series(30, 60, 4), resting: series(30, 55, 1), sleepPerformance: 80 }
    const calm = recoveryOf({ ...base, breathing: series(30, 15, 0.3, 15) })!
    const small = recoveryOf({ ...base, breathing: series(30, 15, 0.3, 15.4) })!
    const jumped = recoveryOf({ ...base, breathing: series(30, 15, 0.3, 19) })!
    const lower = recoveryOf({ ...base, breathing: series(30, 15, 0.3, 13) })!
    expect(jumped.score).toBeLessThan(calm.score)
    expect(small.score).toBe(calm.score)
    expect(lower.score).toBe(calm.score)
  })
  it('holds the score down on a very short night, even with calm vitals', () => {
    const calm = { hrv: series(30, 60, 4), resting: series(30, 55, 1), breathing: series(30, 15, 0.2) }
    const rested = recoveryOf({ ...calm, sleepPerformance: 80, sleepMinutes: 450 })!
    const allNighter = recoveryOf({ ...calm, sleepPerformance: 45, sleepMinutes: 210 })!
    expect(allNighter.capped?.kind).toBe('sleep')
    expect(allNighter.score).toBeLessThan(rested.score * 0.6)
    expect(rested.capped).toBeNull()
  })
  it('holds the score down when heart-rate variability, resting heart rate and breathing are all off at once', () => {
    const base = { hrv: series(30, 60, 4, 36), resting: series(30, 55, 1, 63), breathing: series(30, 15, 0.2, 18), sleepPerformance: 92, sleepMinutes: 510 }
    const sick = recoveryOf(base)!
    expect(sick.capped?.kind).toBe('vitals')
    expect(sick.zone).not.toBe('green')
    // The same three off one at a time is not capped: it takes all of them together.
    const oneOff = recoveryOf({ ...base, resting: series(30, 55, 1), breathing: series(30, 15, 0.2) })!
    expect(oneOff.capped).toBeNull()
  })
  it('leaves out a signal that is missing and shares its weight, and makes no score when too little is left', () => {
    const withBreath = recoveryOf({ hrv: series(30, 60, 4), resting: series(30, 55, 1), breathing: series(30, 15, 0.2), sleepPerformance: 80 })!
    const without = recoveryOf({ hrv: series(30, 60, 4), resting: series(30, 55, 1), breathing: [], sleepPerformance: 80 })!
    expect(Math.abs(withBreath.score - without.score)).toBeLessThan(6)
    // Variability alone is 40% of the weights: not enough to say anything.
    expect(recoveryOf({ hrv: series(30, 60, 4), resting: [], breathing: [], sleepPerformance: null })).toBeNull()
  })
  it('is not fooled by one wild night in the baseline', () => {
    const clean = series(30, 60, 3)
    const spiked = clean.map((v, i) => (i === 10 ? 400 : v))
    const a = recoveryOf({ hrv: clean, resting: series(30, 55, 1), breathing: [], sleepPerformance: 80 })!
    const b = recoveryOf({ hrv: spiked, resting: series(30, 55, 1), breathing: [], sleepPerformance: 80 })!
    expect(Math.abs(a.score - b.score)).toBeLessThan(8)
  })
  it('reports the last seven nights against the usual band', () => {
    const r = recoveryOf({ hrv: [...series(23, 60, 3), ...Array(7).fill(40)], resting: series(30, 55, 1), breathing: [], sleepPerformance: 80 })!
    expect(r.hrvTrend?.position).toBe('below')
    expect(r.hrvTrend!.average).toBeCloseTo(40, 0)
    const steady = recoveryOf({ hrv: series(30, 60, 3), resting: series(30, 55, 1), breathing: [], sleepPerformance: 80 })!
    expect(steady.hrvTrend?.position).toBe('within')
  })
  it('stays within 1 to 99 and says it is calibrating until the baseline is full', () => {
    const r = recoveryOf({ hrv: series(12, 60, 3), resting: series(12, 55, 1), breathing: [], sleepPerformance: 80 })!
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
