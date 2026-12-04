/** Small text and number helpers the kit's cards share. */
import { DAY, dayKey } from '../../core/util'
import type { MetricResult } from '../../data/types'
import { fmtMinutes } from '../../data/metrics'

/** "42.9 ml/kg/min" becomes the big number and the small unit. Text like "6h 44m" is left whole. */
export function splitUnit(text: string): [string, string] {
  const hit = /^(-?[\d.,/]+)\s+(\S.*)$/.exec(text)
  return hit ? [hit[1], hit[2]] : [text, '']
}

/** One value for each of the last `days` days up to and including `to`, 0 where a day has no reading. */
export function series(r: MetricResult, days: number, to: Date): number[] {
  const map = new Map((r.daily ?? []).map((d) => [d.date, d.value]))
  return Array.from({ length: days }, (_, i) => map.get(dayKey(new Date(to.getTime() - (days - 1 - i) * DAY))) ?? 0)
}

/** Minutes as "7h 5m", rounded. */
export const hm = (min: number) => fmtMinutes(Math.round(min))

/** A whole number with thousands separators. */
export const n0 = (v: number) => Math.round(v).toLocaleString()

/** The hour of the day as "6 am" / "3 pm". */
export const hour12 = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`

/** "Mon 3 Nov". */
export const dayName = (d: Date) => d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
