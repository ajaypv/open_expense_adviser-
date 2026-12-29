// @vitest-environment jsdom
import type { Workout } from '@capgo/capacitor-health'
import { afterEach, describe, expect, it } from 'vitest'
import { pillarDone, setPillarDone, setWeeklyExerciseGoal, weekStart, weeklyExerciseGoals, weeklyPillars } from './exercisePillars'
import type { WorkoutDetail } from './insights'

afterEach(() => {
  localStorage.removeItem('h2ai.exercise.pillars.v1')
  localStorage.removeItem('h2ai.exercise.goals.v1')
})

describe('weekly exercise pillars', () => {
  it('counts zone minutes and strength only in the rolling calendar week', () => {
    const now = new Date(2026, 11, 29, 12)
    const workout = (at: Date, workoutType: string) => ({ startDate: at.toISOString(), workoutType }) as Workout
    const a = workout(new Date(2026, 11, 29, 9), 'strengthTraining')
    const b = workout(new Date(2026, 11, 25, 9), 'running')
    const old = workout(new Date(2026, 11, 22, 23), 'strengthTraining')
    const future = workout(new Date(2026, 11, 29, 13), 'strengthTraining')
    const details = new Map<string, WorkoutDetail>([[a.startDate, { avg: 120, max: 180, maxHr: 180, zoneMinutes: [1, 25, 2, 8, 3] }]])
    expect(weekStart(now).getDate()).toBe(23)
    expect(weeklyPillars([a, b, old, future], details, now)).toEqual({ zone2: 25, hard: 11, strength: 1, measured: 1, workouts: 2 })
  })

  it('persists independent daily mobility and balance ticks', () => {
    const day = new Date(2026, 11, 29)
    setPillarDone('mobility', day, true)
    expect(pillarDone('mobility', day)).toBe(true)
    expect(pillarDone('balance', day)).toBe(false)
    setPillarDone('mobility', day, false)
    expect(pillarDone('mobility', day)).toBe(false)
  })

  it('keeps reference goals editable and validates changes', () => {
    expect(weeklyExerciseGoals()).toEqual({ zone2: 150, hard: 75, strength: 3 })
    setWeeklyExerciseGoal('zone2', 120)
    expect(weeklyExerciseGoals().zone2).toBe(120)
    expect(() => setWeeklyExerciseGoal('strength', 0)).toThrow(RangeError)
  })
})
