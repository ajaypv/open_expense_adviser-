import { METRICS } from '../../../data/metrics'

/** The groups of readings Activity shows, in order. */
export const GROUPS_HERE = ['Activity', 'Body', 'Nutrition'] as const

/** What Health Connect has not been told this app may read, among what Activity shows (by the names `data.denied` uses). */
export const activityDenied = (denied: string[]) => [
  ...METRICS.filter((m) => (GROUPS_HERE as readonly string[]).includes(m.group) && denied.includes(m.label)).map((m) => m.label),
  ...denied.filter((x) => x === 'Workouts'),
]
