import { describe, expect, it } from 'vitest'
import { bedtimeWindow, offsetFrom } from './bedtime'
import { compareFlagged, eveningDay, isHard, lateWorkouts, mealGaps, wakingDayValues } from './eveningHabits'
import { isGoodAnswer } from './checkin'
import type { SleepSession } from './types'

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).toISOString()
const night = (start: string, asleep = 420): SleepSession => ({ start, end: start, totalMinutes: asleep, asleepMinutes: asleep, stages: {} })
const TARGET = 22 * 60 + 30

describe('bedtime window', () => {
  it('goes round midnight', () => {
    expect(offsetFrom(0, at(1, 23, 50))).toBe(-10)
    expect(offsetFrom(23 * 60 + 50, at(2, 0, 10))).toBe(20)
    expect(offsetFrom(TARGET, at(1, 22, 45))).toBe(15)
  })
  it('counts the nights in a row within 30 minutes, newest first, and stops at the first miss', () => {
    const w = bedtimeWindow([night(at(7, 22, 40)), night(at(6, 22, 20)), night(at(5, 23, 30)), night(at(4, 22, 30))], TARGET)
    expect(w.streak).toBe(2)
    expect(w.within).toBe(3)
    expect(w.nights[2].within).toBe(false)
  })
  it('does not count a nap as a night', () => {
    expect(bedtimeWindow([night(at(7, 14, 0), 60), night(at(6, 22, 30))], TARGET).nights).toHaveLength(1)
  })
  it('breaks a streak at a missing night and does not count duplicate wake days twice', () => {
    const result = bedtimeWindow([night(at(7, 22, 30)), night(at(7, 22, 20)), night(at(5, 22, 30))], TARGET)
    expect(result.streak).toBe(1)
    expect(result.nights).toHaveLength(2)
  })
})

describe('last meal before bed', () => {
  it('associates a sleep starting after midnight with the preceding evening check-in', () => {
    expect(eveningDay(at(7, 0, 30))).toBe('2026-12-06')
    expect(eveningDay(at(7, 22, 30))).toBe('2026-12-07')
  })
  it('finds the last meal in the 12 hours before sleep and the gap', () => {
    const g = mealGaps([night(at(7, 22, 30)), night(at(6, 22, 30))], [{ at: +new Date(at(7, 19, 30)) }, { at: +new Date(at(7, 12, 0)) }, { at: +new Date(at(6, 8, 0)) }])
    expect(g[0].gap).toBe(180)
    expect(g[1].gap).toBeNull()
  })
})

describe('hard workouts before bed', () => {
  const w = (day: number, from: number, to: number) => ({ startDate: at(day, from), endDate: at(day, to) }) as never
  const hard = { avg: 150, max: 175, maxHr: 180, zoneMinutes: [5, 10, 10, 12, 3] }
  const easy = { avg: 105, max: 120, maxHr: 180, zoneMinutes: [20, 20, 0, 0, 0] }
  it('tells a hard session from an easy one', () => {
    expect(isHard(w(7, 18, 19), hard)).toBe(true)
    expect(isHard(w(7, 18, 19), easy)).toBe(false)
    expect(isHard(w(7, 18, 19), undefined)).toBe(false)
  })
  it('flags a night that followed a hard workout ending within 4 hours of bed', () => {
    const wk = [w(7, 19, 20), w(6, 9, 10)]
    const d = new Map([[at(7, 19), hard], [at(6, 9), hard]])
    const r = lateWorkouts([night(at(7, 22, 30)), night(at(6, 22, 30))], wk, d)
    expect(r[0]).toMatchObject({ hard: true, endedBefore: 150 })
    expect(r[1].hard).toBe(false)
  })
  it('keeps missing workout details or history unknown', () => {
    const sessions = [night(at(7, 22, 30)), night(at(6, 22, 30))]
    expect(lateWorkouts(sessions, [w(7, 19, 20)], new Map())[0].hard).toBeNull()
    expect(lateWorkouts(sessions, [], new Map(), Date.parse(at(7, 0)))[1].hard).toBeNull()
    expect(lateWorkouts(sessions, [], new Map(), -Infinity, false)[0].hard).toBeNull()
  })
  it('aligns HRV and resting heart rate with the waking day, preserving missing readings', () => {
    const sessions = [{ ...night(at(6, 22)), end: at(7, 7) }, { ...night(at(5, 22)), end: at(6, 7) }]
    expect(wakingDayValues(sessions, { days: ['2026-12-06', '2026-12-07'], resting: [null, 54], hrv: [35, 40] }))
      .toEqual({ resting: [54, null], hrv: [40, 35] })
  })
})

describe('compareFlagged', () => {
  it('needs three nights of each, then gives the difference', () => {
    expect(compareFlagged([true, true, false, false, false], [1, 2, 3, 4, 5])).toBeNull()
    const c = compareFlagged([true, true, true, false, false, false], [400, 410, 420, 450, 460, 470])
    expect(c?.diff).toBeCloseTo(-50)
  })
  it('does not count unknown classifications as a comparison group', () => {
    expect(compareFlagged([true, true, true, false, false, null], [1, 2, 3, 4, 5, 6])).toBeNull()
  })
})

describe('good answers', () => {
  it('is no for the habits to avoid and yes for the habits to do', () => {
    expect(isGoodAnswer('alcohol', false)).toBe(true)
    expect(isGoodAnswer('alcohol', true)).toBe(false)
    expect(isGoodAnswer('morningLight', true)).toBe(true)
  })
})
