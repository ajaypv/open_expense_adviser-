/**
 * What Home's Timeline is made of, with no drawing in it. One entry for each day, newest first. A day is scored by how it went (steps
 * against the goal, sleep against what you aim for), a day with nothing recorded is "quiet", and quiet days that follow each other
 * are folded into one line. The old app's rules (`screens/timeline.ts`) are kept: the same score, the same idea of quiet.
 */
import { dayKey, startOfDay } from '../../../core/util'
import * as Food from '../../../data/food'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET } from '../../../data/insights'
import { firstWaterDay, waterOn } from '../../../data/water'
import { mealsOf, stepsOn } from './homeData'

/** How many days it shows to begin with (the days steps, sleep and heart rate are read for), and how many more each press adds. */
export const DAYS = 30
export const STEP = 30

export interface HealthDay {
  date: Date
  /** `YYYY-MM-DD`, the day as the dot writes it. */
  key: string
  /** 0 for today. */
  ago: number
  steps: number | null
  /** Minutes asleep that night. */
  sleep: number | null
  resting: number | null
  kcal: number
  /** Millilitres of water. */
  water: number
  /** 0 to 1 for how the day went, or null when there is nothing to judge it by. */
  score: number | null
  quiet: boolean
}

const mix = (from: string, to: string, share: number) => `color-mix(in oklab, ${to} ${Math.round(share * 100)}%, ${from})`

/** The colour of a day: red for a lighter day, through amber, to green for one that was on track. Grey when there is nothing to judge by. */
export function colourOf(score: number | null): string {
  if (score === null) return 'var(--edge)'
  if (score < 0.5) return mix('var(--critical)', 'var(--warn-ui)', score / 0.5)
  return mix('var(--warn-ui)', 'var(--good-text)', Math.min(1, (score - 0.5) / 0.5))
}

/** The colour in words, so it is never the only thing that says how the day went. */
export function verdictOf(score: number | null): string | null {
  if (score === null) return null
  return score >= 0.8 ? 'On track' : score >= 0.5 ? 'Getting there' : 'A lighter day'
}

/** How far the day got, as a share of what it aims for, written out: "Steps 86% of goal, sleep 94% of 7h 30m". */
export const shareOf = (v: number, of: number) => Math.round(Math.min(1, v / of) * 100)

/** The days from today back, `span` of them, with their readings, scored against `stepGoal` and the sleep target. */
export function collectDays(d: AppData, today: Date, span: number, stepGoal: number): HealthDay[] {
  const t = d.insights?.trends
  const at = new Map((t?.days ?? []).map((k, i) => [k, i]))
  const start = startOfDay(today)
  const out: HealthDay[] = []
  for (let ago = 0; ago < span; ago++) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() - ago)
    const key = dayKey(date)
    const i = at.get(key)
    const raw = stepsOn(d, date, today)
    const steps = raw === null ? null : Math.round(raw)
    const sleep = i !== undefined ? (t!.sleep[i] ?? null) : null
    const resting = i !== undefined ? (t!.resting[i] ?? null) : null
    const kcal = Food.totalsOf(mealsOf(date)).kcal
    const water = waterOn(date)
    out.push({ date, key, ago, steps, sleep, resting, kcal, water, score: null, quiet: false })
  }
  return scoreDays(out, stepGoal)
}

/** Scores the days against the goals: each mark is how far the day got, up to 1, and the score is their average. */
function scoreDays(days: HealthDay[], stepGoal: number): HealthDay[] {
  return days.map((x) => {
    const marks: number[] = []
    if (x.steps !== null && x.steps > 0) marks.push(Math.min(1, x.steps / stepGoal))
    if (x.sleep !== null && x.sleep > 0) marks.push(Math.min(1, x.sleep / SLEEP_TARGET))
    const score = marks.length ? marks.reduce((a, b) => a + b, 0) / marks.length : null
    const quiet = score === null && x.kcal === 0 && x.water === 0 && x.resting === null
    return { ...x, score, quiet }
  })
}

/** How many days back there is anything recorded, counting today as 1: the steps, sleep and heart rate cover 30, meals and water can go further. */
export function daysAvailable(today: Date): number {
  const start = startOfDay(today).getTime()
  const back = (from: number | null | undefined) => (from === null || from === undefined ? 0 : Math.round((start - startOfDay(new Date(from)).getTime()) / 86_400_000) + 1)
  const meal = Food.foodEntries()[0]?.at
  const water = firstWaterDay()
  return Math.max(DAYS, back(meal), back(water?.getTime()))
}

export type TimelineRow =
  | { kind: 'month'; key: string; month: string; average: number | null }
  | { kind: 'day'; key: string; day: HealthDay }
  /** A run of days with nothing recorded, folded into one line. `from` is the oldest of them and `to` the newest. */
  | { kind: 'quiet'; key: string; from: Date; to: Date; count: number }

/** The average steps of the days of a month that have steps, or null when none do. */
function monthAverage(days: HealthDay[], month: string): number | null {
  const steps = days.filter((y) => y.key.slice(0, 7) === month).map((y) => y.steps).filter((v): v is number => v !== null && v > 0)
  return steps.length ? steps.reduce((a, b) => a + b, 0) / steps.length : null
}

/** The rows the Timeline draws: a heading where a month starts (with the month's average steps), a row for each day with something in it, and one line for each run of quiet days. */
export function timelineRows(days: HealthDay[]): TimelineRow[] {
  const rows: TimelineRow[] = []
  let month = ''
  let i = 0
  while (i < days.length) {
    const x = days[i]
    const m = x.key.slice(0, 7)
    if (m !== month) {
      month = m
      rows.push({ kind: 'month', key: `m-${m}`, month: m, average: monthAverage(days, m) })
    }
    if (!x.quiet) {
      rows.push({ kind: 'day', key: x.key, day: x })
      i++
      continue
    }
    // A quiet run goes on to the next day that has something, or to the end of the month.
    let j = i
    while (j + 1 < days.length && days[j + 1].quiet && days[j + 1].key.slice(0, 7) === month) j++
    rows.push({ kind: 'quiet', key: `q-${x.key}`, from: days[j].date, to: x.date, count: j - i + 1 })
    i = j + 1
  }
  return rows
}
