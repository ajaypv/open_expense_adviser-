import type { Workout } from '@capgo/capacitor-health'
import { dayKey, DEMO } from '../core/util'
import type { WorkoutDetail } from './insights'

export const PILLAR_TARGETS = { zone2: 150, hard: 75, strength: 3 } as const
export type PillarTarget = keyof typeof PILLAR_TARGETS
export type MovementPillar = 'mobility' | 'balance'
const KEY = 'h2ai.exercise.pillars.v1'
const GOALS_KEY = 'h2ai.exercise.goals.v1'
let demoLog: Record<string, Partial<Record<MovementPillar, boolean>>> = {}
let demoGoals: Partial<Record<PillarTarget, number>> = {}

export function weeklyExerciseGoals(): Record<PillarTarget, number> {
  const raw = DEMO ? demoGoals : JSON.parse(localStorage.getItem(GOALS_KEY) ?? '{}') as unknown
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Exercise goals are invalid.')
  const saved = raw as Partial<Record<PillarTarget, unknown>>
  const result: Record<PillarTarget, number> = { ...PILLAR_TARGETS }
  for (const key of Object.keys(result) as PillarTarget[]) {
    const value = saved[key]
    if (value === undefined) continue
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 1000) throw new Error('Exercise goals are invalid.')
    result[key] = value
  }
  return result
}

export function setWeeklyExerciseGoal(key: PillarTarget, value: number) {
  if (!Number.isInteger(value) || value < 1 || value > 1000) throw new RangeError('Choose a goal from 1 to 1000.')
  const next = { ...weeklyExerciseGoals(), [key]: value }
  if (DEMO) demoGoals = next
  else localStorage.setItem(GOALS_KEY, JSON.stringify(next))
}

export function weekStart(now: Date): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  start.setDate(start.getDate() - 6)
  return start
}

export function weeklyPillars(workouts: Workout[], details: Map<string, WorkoutDetail>, now: Date) {
  const from = weekStart(now).getTime()
  const eligible = workouts.filter((w) => {
    const at = Date.parse(w.startDate)
    return Number.isFinite(at) && at >= from && at <= now.getTime()
  })
  let zone2 = 0
  let hard = 0
  let measured = 0
  let strength = 0
  for (const w of eligible) {
    if (w.workoutType === 'strengthTraining') strength++
    const zones = details.get(w.startDate)?.zoneMinutes
    if (!zones || zones.length < 5 || zones.some((value) => !Number.isFinite(value) || value < 0)) continue
    measured++
    zone2 += zones[1]
    hard += zones[3] + zones[4]
  }
  return { zone2, hard, strength, measured, workouts: eligible.length }
}

function log() {
  if (DEMO) return demoLog
  const raw = localStorage.getItem(KEY)
  if (!raw) return {}
  const parsed: unknown = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Movement history is invalid.')
  return parsed as Record<string, Partial<Record<MovementPillar, boolean>>>
}

export function pillarDone(pillar: MovementPillar, day: Date): boolean {
  return log()[dayKey(day)]?.[pillar] === true
}

export function setPillarDone(pillar: MovementPillar, day: Date, done: boolean) {
  const current = log()
  const key = dayKey(day)
  const next = { ...current, [key]: { ...current[key], [pillar]: done } }
  if (DEMO) demoLog = next
  else localStorage.setItem(KEY, JSON.stringify(next))
}
