import type { Workout } from '@capgo/capacitor-health'
import { Health } from './health'
import type { FoodEntry } from './food'
import type { WorkoutDetail } from './insights'
import type { SleepSession } from './types'
import type { Trends } from './insights'
import { dayKey } from '../core/util'
import { readLog } from './checkin'

/**
 * The evening, looked at from the night that followed it: how long before bed the last meal was, whether a hard workout ended in the four hours
 * before bed, and the heart rate in the hour before sleep. Each is a pattern in the person's own numbers, not a cause.
 */
const HOUR = 3_600_000
export const MEAL_GOAL_MIN = 180
export const WORKOUT_CUTOFF_H = 4

export interface MealGap { start: string; mealAt: number | null; gap: number | null }

/** The last meal in the 12 hours before sleep began, and how many minutes before bed it was. */
export function mealGaps(nights: SleepSession[], meals: Pick<FoodEntry, 'at'>[]): MealGap[] {
  return nights.map((n) => {
    const s = Date.parse(n.start)
    const last = meals.filter((m) => m.at <= s && m.at >= s - 12 * HOUR).reduce<number | null>((a, m) => (a === null || m.at > a ? m.at : a), null)
    return { start: n.start, mealAt: last, gap: last === null ? null : Math.round((s - last) / 60_000) }
  })
}

/** Hard means 10 or more minutes in the two hardest heart-rate zones, or 75% of the top heart rate over at least 20 minutes. */
export function isHard(w: Pick<Workout, 'startDate' | 'endDate'>, detail: WorkoutDetail | undefined): boolean {
  if (!detail) return false
  const minutes = (Date.parse(w.endDate) - Date.parse(w.startDate)) / 60_000
  const hardZones = (detail.zoneMinutes[3] ?? 0) + (detail.zoneMinutes[4] ?? 0)
  return hardZones >= 10 || (minutes >= 20 && detail.maxHr > 0 && detail.avg / detail.maxHr >= 0.75)
}

export interface LateWorkout { start: string; hard: boolean | null; endedBefore: number | null }

/** For each night: whether a hard workout ended in the four hours before bed, and how long before bed it ended. */
export function lateWorkouts(nights: SleepSession[], workouts: Workout[], details: Map<string, WorkoutDetail>, coverageStart = -Infinity, available = true): LateWorkout[] {
  return nights.map((n) => {
    const s = Date.parse(n.start)
    const candidates = workouts.filter((w) => { const e = Date.parse(w.endDate); return e <= s && e >= s - WORKOUT_CUTOFF_H * HOUR })
    const ends = candidates.filter((w) => isHard(w, details.get(w.startDate))).map((w) => Date.parse(w.endDate))
    const latest = ends.length ? Math.max(...ends) : null
    const unknown = !available || s - WORKOUT_CUTOFF_H * HOUR < coverageStart || candidates.some((w) => !details.has(w.startDate))
    return { start: n.start, hard: latest !== null ? true : unknown ? null : false, endedBefore: latest === null ? null : Math.round((s - latest) / 60_000) }
  })
}

const heartCache = new Map<string, number | null>()

/** The average heart rate in the hour before sleep began. Null when the watch had nothing then. Kept for the session, so a night is read once. */
export async function preBedHeart(night: SleepSession): Promise<number | null> {
  if (heartCache.has(night.start)) return heartCache.get(night.start) ?? null
  const s = Date.parse(night.start)
  let bpm: number | null = null
  try {
    const { samples } = await Health.readSamples({ dataType: 'heartRate', startDate: new Date(s - HOUR).toISOString(), endDate: new Date(s).toISOString(), limit: 400, ascending: true })
    const v = samples.map((x) => x.value).filter((x) => Number.isFinite(x) && x > 25 && x < 220)
    bpm = v.length >= 3 ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null
  } catch (error) {
    console.warn('Could not read pre-bed heart rate', error)
    return null
  }
  heartCache.set(night.start, bpm)
  return bpm
}

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

export interface Comparison { with: number; without: number; diff: number }

/** The average of `values` on flagged nights against the others; null unless there are at least 3 nights of each. */
export function compareFlagged(flags: (boolean | null)[], values: (number | null)[]): Comparison | null {
  const a: number[] = []
  const b: number[] = []
  flags.forEach((f, i) => { const v = values[i]; if (f === null || v === null || v === undefined) return; (f ? a : b).push(v) })
  if (a.length < 3 || b.length < 3) return null
  const avg = (x: number[]) => x.reduce((p, q) => p + q, 0) / x.length
  return { with: avg(a), without: avg(b), diff: avg(a) - avg(b) }
}

export interface EveningReport {
  meals: MealGap[]
  workouts: LateWorkout[]
  /** Heart rate before sleep for each night, newest first. */
  heart: (number | null)[]
  /** The person's usual, the middle of the nights that have one. */
  heartUsual: number | null
  /** Pre-bed heart rate and sleep on nights after a late hard workout, against the others. */
  workoutHeart: Comparison | null
  workoutSleep: Comparison | null
  workoutResting: Comparison | null
  workoutHrv: Comparison | null
  resting: (number | null)[]
  hrv: (number | null)[]
  /** The same for a last meal under three hours before bed. */
  mealHeart: Comparison | null
  mealSleep: Comparison | null
  alcoholHeart: Comparison | null
}

export function eveningDay(start: string): string {
  const date = new Date(start)
  if (date.getHours() < 12) date.setDate(date.getDate() - 1)
  return dayKey(date)
}

export function wakingDayValues(nights: SleepSession[], trends?: Pick<Trends, 'days' | 'resting' | 'hrv'>) {
  const dayIndexes = new Map(trends?.days.map((day, i) => [day, i]) ?? [])
  const onWakeDay = (values: (number | null)[] | undefined) => nights.map((n) => {
    const index = dayIndexes.get(dayKey(n.end))
    return index === undefined ? null : values?.[index] ?? null
  })
  return { resting: onWakeDay(trends?.resting), hrv: onWakeDay(trends?.hrv) }
}

export async function eveningReport(nights: SleepSession[], meals: Pick<FoodEntry, 'at'>[], workouts: Workout[], details: Map<string, WorkoutDetail>, trends?: Pick<Trends, 'days' | 'resting' | 'hrv'>, coverageStart = -Infinity, workoutsAvailable = true): Promise<EveningReport> {
  const gaps = mealGaps(nights, meals)
  const late = lateWorkouts(nights, workouts, details, coverageStart, workoutsAvailable)
  const heart: (number | null)[] = []
  for (const n of nights) heart.push(await preBedHeart(n))
  const have = heart.filter((x): x is number => x !== null)
  const asleep = nights.map((n) => n.asleepMinutes)
  const { resting, hrv } = wakingDayValues(nights, trends)
  const quick = gaps.map((g) => g.gap !== null && g.gap < MEAL_GOAL_MIN)
  const mealKnown = gaps.map((g) => g.gap !== null)
  const log = readLog()
  const alcohol = nights.map((n) => log[eveningDay(n.start)]?.alcohol ?? null)
  const pick = <T,>(v: T[]) => v.filter((_, i) => mealKnown[i])
  return {
    meals: gaps,
    workouts: late,
    heart,
    heartUsual: have.length >= 3 ? Math.round(median(have)) : null,
    workoutHeart: compareFlagged(late.map((l) => l.hard), heart),
    workoutSleep: compareFlagged(late.map((l) => l.hard), asleep),
    workoutResting: compareFlagged(late.map((l) => l.hard), resting),
    workoutHrv: compareFlagged(late.map((l) => l.hard), hrv),
    resting,
    hrv,
    mealHeart: compareFlagged(pick(quick), pick(heart)),
    mealSleep: compareFlagged(pick(quick), pick(asleep)),
    alcoholHeart: compareFlagged(alcohol, heart),
  }
}
