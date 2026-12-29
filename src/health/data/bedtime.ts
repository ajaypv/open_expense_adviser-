import type { SleepSession } from './types'

/**
 * A bedtime the person chooses, and how steady they keep it. The guide behind this: the same bedtime every night, within half an hour, weekends too.
 * The chosen time replaces the suggested one everywhere (the plan, the wind-down nudge, the Sleep page); with none chosen the suggestion is used.
 */
const KEY = 'h2ai.bedtime.v1'
export const WINDOW_MIN = 30
/** The wind-down nudge comes this long before bed. */
export const WIND_DOWN_MIN = 60

export function bedtimeTarget(): number | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === null) return null
    const v = Number(raw)
    return Number.isFinite(v) && v >= 0 && v < 1440 ? v : null
  } catch {
    return null
  }
}

/** Minutes after midnight, or null to go back to the suggested time. */
export function setBedtimeTarget(min: number | null) {
  try {
    if (min === null) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, String((((Math.round(min) % 1440) + 1440) % 1440)))
  } catch { /* blocked */ }
}

/** Nights that count (a nap or a broken scrap of sleep does not): at least 3 hours asleep, newest first. */
export const mainNights = (sleep: SleepSession[], n = 14) => sleep.filter((s) => s.asleepMinutes >= 180).slice(0, n)

export const minutesOfDay = (iso: string) => {
  const d = new Date(iso)
  return d.getHours() * 60 + d.getMinutes()
}

/** How far from the target the sleep began: minutes, negative is earlier. Goes round midnight (23:50 against 00:10 is 20 minutes early). */
export const offsetFrom = (target: number, startIso: string) => ((((minutesOfDay(startIso) - target + 720) % 1440) + 1440) % 1440) - 720

export interface BedNight { start: string; offset: number; within: boolean }
export interface BedtimeWindow {
  /** The last seven nights, newest first. */
  nights: BedNight[]
  /** Nights in a row, counting back from the last one, that began within the window. */
  streak: number
  within: number
}

export function bedtimeWindow(sleep: SleepSession[], target: number): BedtimeWindow {
  const seen = new Set<number>()
  const all = mainNights(sleep, 14).flatMap((s) => {
    const wake = new Date(s.end)
    const day = Date.UTC(wake.getFullYear(), wake.getMonth(), wake.getDate()) / 86_400_000
    if (!Number.isFinite(day) || seen.has(day)) return []
    seen.add(day)
    const offset = offsetFrom(target, s.start)
    return [{ start: s.start, offset, within: Math.abs(offset) <= WINDOW_MIN, day }]
  })
  let streak = 0
  for (const [i, n] of all.entries()) {
    if (!n.within || (i > 0 && all[i - 1].day - n.day !== 1)) break
    streak++
  }
  const nights = all.slice(0, 7).map(({ day: _day, ...night }) => night)
  return { nights, streak, within: nights.filter((n) => n.within).length }
}
