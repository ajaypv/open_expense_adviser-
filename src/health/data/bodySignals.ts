import { dayKey, num } from '../core/util'
import { bodyReadings } from './bodyReadings'
import type { AppData } from './health'
import { fmtMinutes } from './metrics'
import type { RegionId } from './nutrients'

export interface BodySignal {
  id: 'movement' | 'sleep' | 'heart' | 'oxygen'
  region: RegionId
  label: string
  value: string
  headline: string
  detail: string
  source: string
  at: string | null
  fresh: boolean
  action: 'walk' | 'activity' | 'sleep' | 'heart'
  actionLabel: string
}

/** Compare a reading only with earlier calendar days, never with itself or a partial current day. */
function previousWeek(d: AppData, series: (number | null)[] | undefined, at: string) {
  const end = dayKey(at)
  const start = new Date(at)
  start.setDate(start.getDate() - 7)
  const first = dayKey(start)
  const values = (d.insights?.trends.days ?? []).flatMap((day, i) => {
    const value = series?.[i]
    return day >= first && day < end && num(value) && value > 0 ? [value] : []
  })
  return values.length >= 3 ? { mean: values.reduce((sum, n) => sum + n, 0) / values.length, count: values.length } : null
}

export function bodySignals(d: AppData | null, goal: number, now = Date.now()): BodySignal[] {
  if (!d) return []
  const readings = bodyReadings(d, now)
  const signals: BodySignal[] = []
  const find = (id: string) => readings.find(r => r.id === id && r.status === 'available')
  const sleep = find('sleep')
  if (sleep) {
    const day = sleep.at ? dayKey(sleep.at) : ''
    const total = d.insights?.trends.sleep[d.insights.trends.days.indexOf(day)]
    const hasTotal = num(total) && total > 0
    const history = sleep.at && hasTotal && !sleep.older ? previousWeek(d, d.insights?.trends.sleep, sleep.at) : null
    const difference = hasTotal && history ? Math.round(total - history.mean) : null
    signals.push({
      id: 'sleep', region: 'brain', label: 'Sleep', value: history ? fmtMinutes(total!) : sleep.value!,
      headline: sleep.older ? 'Your latest sleep record is older' : difference === null ? 'Your latest night, recorded' : difference === 0 ? 'Sleep matches your recent average' : `${fmtMinutes(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'} sleep than your recent average`,
      detail: history ? `Recorded sleep ending ${day}, compared with ${history.count} prior daily totals in the previous 7 days (average ${fmtMinutes(history.mean)}).` : 'A daily sleep total and at least 3 earlier days in the previous 7 days are needed for a comparison. You can still review your recorded sleep.',
      source: history ? 'Health Connect daily sleep totals' : sleep.source, at: sleep.at, fresh: !sleep.older, action: 'sleep', actionLabel: 'Review sleep',
    })
  }
  const steps = find('steps')
  const count = d.results.find(r => r.id === 'steps')?.daily?.find(day => day.date === dayKey(new Date(now)))?.value
  if (steps && num(count) && Number.isFinite(goal) && goal > 0) {
    const remaining = Math.max(0, Math.ceil(goal - count))
    signals.push({
      id: 'movement', region: 'muscles', label: 'Movement', value: `${steps.value} steps`,
      headline: steps.older ? 'This step total needs a refresh' : remaining ? `${remaining.toLocaleString()} steps left to your goal` : 'Your step goal is reached',
      detail: `${Math.floor(count / goal * 100)}% of your ${goal.toLocaleString()}-step goal so far today. Change your goal in Activity.`,
      source: steps.source, at: null, fresh: !steps.older, action: remaining ? 'walk' : 'activity', actionLabel: remaining ? 'Start a walk' : 'View activity',
    })
  }
  const resting = find('restingHeartRate')
  const pulse = find('heartRate')
  const heart = resting && !resting.older ? resting : pulse && !pulse.older ? pulse : resting ?? pulse
  if (heart) {
    const latest = d.results.find(r => r.id === heart.id)?.latest?.value
    const history = heart.id === 'restingHeartRate' && heart.at && !heart.older ? previousWeek(d, d.insights?.trends.resting, heart.at) : null
    const difference = history && num(latest) ? Math.round((latest - history.mean) * 10) / 10 : null
    signals.push({
      id: 'heart', region: 'heart', label: heart.id === 'restingHeartRate' ? 'Resting heart rate' : 'Heart rate', value: heart.value!,
      headline: heart.older ? 'Your latest heart reading is older' : difference === null ? 'A heart reading, not a health score' : difference === 0 ? 'Resting rate matches your recent average' : `Resting rate is ${Math.abs(difference)} bpm ${difference > 0 ? 'above' : 'below'} your recent average`,
      detail: history ? `Compared with ${history.count} prior daily averages in the previous 7 days (${Math.round(history.mean * 10) / 10} bpm). Health Connect sources and recording conditions may differ; a change is not a diagnosis.` : 'At least 3 prior daily resting-rate averages are needed for comparison. A single pulse reading cannot measure stress or heart health.',
      source: heart.source, at: heart.at, fresh: !heart.older, action: 'heart', actionLabel: 'Review heart readings',
    })
  }
  const oxygen = find('oxygenSaturation')
  if (oxygen) signals.push({
    id: 'oxygen', region: 'lungs', label: 'Blood oxygen', value: oxygen.value!,
    headline: oxygen.older ? 'Your latest oxygen reading is older' : 'Your latest reported oxygen reading',
    detail: 'A consumer-device estimate, not a lung-function test. If you feel unwell or short of breath, seek medical care rather than relying on this number.',
    source: oxygen.source, at: oxygen.at, fresh: !oxygen.older, action: 'heart', actionLabel: 'Review vitals',
  })
  return signals.sort((a, b) => Number(b.fresh) - Number(a.fresh))
}
