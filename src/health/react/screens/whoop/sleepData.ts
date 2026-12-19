import type { WhoopMockDay } from './mockData'

export type SleepMetricId = 'performance' | 'hours' | 'consistency' | 'efficiency' | 'stress' | 'latency' | 'wakes' | 'respiratory'
export type SleepRange = 'week' | 'month' | 'six-months'
export type SleepContributorId = 'hours' | 'consistency' | 'efficiency' | 'stress'
export type SleepQuality = 'poor' | 'sufficient' | 'optimal'

export const SLEEP_METRICS: Record<SleepMetricId, { title: string; unit: string; description: string; comparison: string; history: number[] }> = {
  performance: { title: 'Sleep performance', unit: '%', description: 'The sample sleep score displayed for this day. This prototype does not implement WHOOP scoring.', comparison: 'Sample usual range: 75-90%', history: [79, 84, 78, 92, 73, 81] },
  hours: { title: 'Hours vs. needed', unit: '%', description: 'Recorded time asleep as a percentage of this mock night\'s sleep need. This ratio does not calculate the overall Sleep Performance score. Time in bed also includes awake time.', comparison: '85% or more is optimal; 70% to below 85% is sufficient; below 70% is poor.', history: [81, 85, 79, 92, 73, 83] },
  consistency: { title: 'Sleep consistency', unit: '%', description: 'A fictional measure of how regular bedtimes and wake times have been. It is not calculated from your schedule.', comparison: 'Sample usual range: 70-90%', history: [75, 79, 82, 93, 71, 84] },
  efficiency: { title: 'Sleep efficiency', unit: '%', description: 'The recorded sample percentage of time in bed spent asleep. Editing this demo does not reprocess the recording.', comparison: 'Sample usual range: 88-96%', history: [90, 92, 91, 96, 89, 93] },
  stress: { title: 'High sleep stress', unit: '%', description: 'The fictional percentage of this sleep period spent in high stress, not an average stress score on the Stress Monitor\'s 0-3 scale. Lower percentages represent less time in high stress.', comparison: 'Below 1% is optimal; 1-5% is sufficient; above 5% is poor.', history: [1.5, 0.4, 2.6, 0.2, 4.2, 0.8] },
  latency: { title: 'Sleep latency', unit: 'min', description: 'The fictional time between getting into bed and falling asleep in the original sample recording.', comparison: 'Sample usual range: 5-15 minutes', history: [12, 9, 14, 6, 12, 10] },
  wakes: { title: 'Wake events', unit: 'events', description: 'The number of fictional awakenings in the original sample recording. The sampled graph is illustrative, not a complete event log.', comparison: 'Sample usual range: 2-5 events', history: [4, 3, 4, 2, 5, 3] },
  respiratory: { title: 'Respiratory rate', unit: 'br/min', description: 'The sample overnight breathing rate. This demo reading and its comparison range are not a medical assessment.', comparison: 'Sample usual range: 14.0-15.5 br/min', history: [14.9, 14.6, 15, 14.4, 15.1, 14.8] },
}

export const STAGE_NAMES = ['Deep', 'Light', 'REM', 'Awake']

export function sleepMetricValue(day: WhoopMockDay, id: SleepMetricId): number {
  const { sleep, metrics, scores } = day
  return {
    performance: scores.sleep,
    hours: sleep.session.asleepMinutes / sleep.needMinutes * 100,
    consistency: sleep.consistency,
    efficiency: sleep.efficiency,
    stress: sleep.session.highStressPercent,
    latency: sleep.session.latency,
    wakes: sleep.session.wakeEvents,
    respiratory: metrics.respiratoryRate,
  }[id]
}

export function sleepQuality(id: SleepContributorId | 'performance', value: number): SleepQuality {
  if (id === 'stress') return value < 1 ? 'optimal' : value <= 5 ? 'sufficient' : 'poor'
  const [optimal, sufficient] = id === 'consistency' ? [80, 70] : id === 'efficiency' ? [90, 80] : [85, 70]
  return value >= optimal ? 'optimal' : value >= sufficient ? 'sufficient' : 'poor'
}

export function formatSleepMinutes(minutes: number): string {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
}

export function formatSleepClock(minutes: number): string {
  const clock = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(clock / 60)).padStart(2, '0')}:${String(clock % 60).padStart(2, '0')}`
}

export function sleepWindowMinutes(bedtime: number, wakeTime: number): number {
  return (wakeTime - bedtime + 1440) % 1440
}

export function sleepTrend(day: WhoopMockDay, id: SleepMetricId, range: SleepRange, today: Date, days: readonly WhoopMockDay[]) {
  const count = { week: 7, month: 28, 'six-months': 26 }[range]
  const stride = range === 'six-months' ? 7 : 1
  const seed = SLEEP_METRICS[id].history
  const categories = Array.from({ length: count }, (_, index) => {
    const date = new Date(today)
    date.setDate(date.getDate() - day.daysAgo - (count - 1 - index) * stride)
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date)
  })
  const values = Array.from({ length: count }, (_, index) => {
    const daysAgo = day.daysAgo + (count - 1 - index) * stride
    const sample = days.find((item) => item.daysAgo === daysAgo)
    return sample ? sleepMetricValue(sample, id) : seed[daysAgo % seed.length]
  })
  return { categories, values }
}
