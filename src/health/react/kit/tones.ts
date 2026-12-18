/**
 * The colours the kit draws with. They come from the Health side's own variables (`--h-*` in health.css, set on `.health-root`) and
 * the app's tokens, so light and dark both work. A colour is never the only thing that says something: the number or word is beside it.
 */

import type { Metric } from '../../data/metrics'
import type { DietBalance } from '../../data/dietBalance'
import { recoveryZone, sleepZone, strainZone, type StrainZone } from '../../data/performance'

export type Slug = 'activity' | 'sleep' | 'heart' | 'stress' | 'body' | 'food' | 'workout' | 'today' | 'water'

/** The colour of each part of the body. */
export const TONE: Record<Slug, string> = {
  activity: 'var(--h-activity)',
  sleep: 'var(--h-sleep)',
  heart: 'var(--h-heart)',
  stress: 'var(--h-stress)',
  body: 'var(--h-body)',
  food: 'var(--h-nutrition)',
  workout: 'var(--h-activity)',
  today: 'var(--h-body)',
  water: 'var(--h-water)',
}

/** Sleep stages. Fixed shades of purple, orange and grey that read on both the light and the dark surface. */
export const STAGE_TONE: Record<string, string> = {
  deep: '#4f46e5',
  light: '#818cf8',
  rem: '#c084fc',
  awake: '#fb923c',
  inBed: '#94a3b8',
  asleep: '#94a3b8',
}

/** Heart-rate zones, easy to max. */
export const ZONE_TONE = ['#8a8f98', 'var(--h-nutrition)', 'var(--h-body)', 'var(--h-activity)', 'var(--h-heart)']

/** Stress levels (0 relaxed to 3 high); blood oxygen uses slots 0, 2 and 3. */
export const LEVEL_TONE = ['var(--h-body)', 'var(--h-activity)', 'var(--h-nutrition)', 'var(--h-heart)']

/** Good, so-so, bad, and nothing to say. */
export type Tone = 'good' | 'warn' | 'bad' | 'none'
export const STATUS_TONE: Record<Tone, string> = {
  good: 'var(--h-activity)',
  warn: 'var(--h-nutrition)',
  bad: 'var(--h-heart)',
  none: 'var(--line)',
}

export const SLEEP_SCORE_COLORS = { poor: STATUS_TONE.bad, fair: STATUS_TONE.warn, good: STATUS_TONE.good }
const RECOVERY_SCORE_COLORS = { red: STATUS_TONE.bad, yellow: STATUS_TONE.warn, green: STATUS_TONE.good }
const STRAIN_SCORE_COLORS: Record<StrainZone, string> = {
  light: 'var(--h-water)',
  moderate: 'var(--health-strain, var(--h-water))',
  high: STATUS_TONE.warn,
  'all-out': STATUS_TONE.bad,
}

export const sleepScoreColor = (score: number) => SLEEP_SCORE_COLORS[sleepZone(score)]
export const recoveryScoreColor = (score: number) => RECOVERY_SCORE_COLORS[recoveryZone(score)]
export const strainScoreColor = (score: number) => STRAIN_SCORE_COLORS[strainZone(score)]
export const dietBalanceColor = (balance: Pick<DietBalance, 'score' | 'status'>) =>
  balance.score === null ? 'var(--ink-2)' : balance.status === 'Balanced' ? 'var(--h-activity)' : 'var(--h-nutrition)'

/** Which part of the body a group of measurements belongs to. */
export const GROUP_SLUG: Record<Metric['group'], Slug> = { Activity: 'activity', 'Heart & stress': 'heart', Body: 'body', Nutrition: 'food' }

/** The colour of a part of the body, as a CSS value. */
export const toneOf = (slug: Slug | undefined) => (slug ? TONE[slug] : 'var(--ink-2)')
