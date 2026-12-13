import type { HealthDataType } from '@capgo/capacitor-health'
import { dayKey, num } from '../core/util'
import type { AppData } from './health'
import { METRICS, fmtMinutes } from './metrics'
import type { RegionId } from './nutrients'

export interface BodyReading {
  id: string
  label: string
  value: string | null
  status: 'available' | 'missing' | 'denied' | 'error'
  source: string
  at: string | null
  period: string
  older: boolean
  explanation: string
  category: 'activity' | 'recovery' | 'nutrition' | 'body'
  region?: RegionId
}

const CORE: HealthDataType[] = ['steps', 'heartRate', 'restingHeartRate', 'weight', 'oxygenSaturation', 'distance', 'calories', 'heartRateVariability', 'respiratoryRate', 'bloodPressure', 'bodyFat']
const HEART: HealthDataType[] = ['heartRate', 'restingHeartRate', 'heartRateVariability', 'bloodPressure']
const LUNGS: HealthDataType[] = ['oxygenSaturation', 'respiratoryRate', 'vo2Max']
const LIMITS: Partial<Record<HealthDataType, string>> = {
  heartRate: 'A device reading, not a measure of heart health. Activity, medication and other factors affect it.',
  restingHeartRate: 'Compare readings taken under similar conditions. A change alone is not a diagnosis.',
  heartRateVariability: 'Device-reported RMSSD. Methods and recording conditions differ; this is not a stress score.',
  oxygenSaturation: 'Consumer readings can be inaccurate. Do not rely on this number if you feel unwell or short of breath.',
  calories: 'An estimate from your source app or device, not a direct measurement of energy use.',
  bodyFat: 'An estimate from your source device; results depend on the measurement method.',
}

function absence(d: AppData | null, label: string): Pick<BodyReading, 'status' | 'explanation'> {
  if (!d) return { status: 'missing', explanation: 'Connect Health Connect to read data shared by your watch and apps.' }
  const failure = d.problems.find(p => p.startsWith(`${label}:`))
  if (failure) return { status: 'error', explanation: failure }
  if (d.denied.includes(label)) return { status: 'denied', explanation: `Allow ${label.toLowerCase()} access in Health Connect.` }
  return { status: 'missing', explanation: 'No reading reported in this period. Missing data is not a zero or a health verdict.' }
}

export function bodyReadings(d: AppData | null, now = Date.now()): BodyReading[] {
  const today = dayKey(new Date(now))
  const results = d?.results ?? []
  const ids = [...CORE, ...METRICS.filter(m => !CORE.includes(m.id) && results.some(r => r.id === m.id && r.count > 0)).map(m => m.id)]
  const rows: BodyReading[] = ids.map(id => {
    const metric = METRICS.find(m => m.id === id)!
    const result = results.find(r => r.id === id)
    const daily = result?.daily?.find(r => r.date === today)
    const latest = result?.latest
    const atMs = latest ? Date.parse(latest.at) : NaN
    const value = metric.kind === 'sum' ? daily?.value : latest?.value
    const valid = metric.kind === 'sum'
      ? num(value) && value >= 0
      : ((num(value) && value > 0) || (id === 'bloodPressure' && !!latest?.text)) && Number.isFinite(atMs) && atMs <= now
    const state = absence(d, metric.label)
    const available = valid && state.status !== 'denied' && state.status !== 'error'
    const category = metric.group === 'Activity' ? 'activity' : metric.group === 'Heart & stress' ? 'recovery' : metric.group === 'Nutrition' ? 'nutrition' : 'body'
    return {
      id, label: metric.label, value: available ? latest?.text && metric.kind !== 'sum' ? latest.text : metric.format(value!) : null,
      status: available ? 'available' : state.status,
      source: metric.kind === 'sum' ? 'Health Connect daily total' : latest?.source?.trim() || 'Health Connect (source not supplied)',
      at: available && metric.kind !== 'sum' ? latest!.at : null,
      period: metric.kind === 'sum' ? 'Today' : 'Latest reading',
      older: available && (metric.kind === 'sum' ? dayKey(d!.now) !== today : now - atMs > 24 * 3_600_000),
      explanation: available ? LIMITS[id] ?? 'Reported by your source app. This does not assess an organ or diagnose a condition.' : state.explanation,
      category,
      region: HEART.includes(id) ? 'heart' : LUNGS.includes(id) ? 'lungs' : category === 'activity' ? 'muscles' : undefined,
    } satisfies BodyReading
  })
  const sleep = d?.sleep.filter(s => num(s.asleepMinutes) && s.asleepMinutes > 0 && Date.parse(s.end) <= now)
    .sort((a, b) => Date.parse(b.end) - Date.parse(a.end))[0]
  const state = absence(d, 'Sleep')
  const available = sleep && state.status !== 'denied' && state.status !== 'error'
  rows.splice(1, 0, {
    id: 'sleep', label: 'Sleep', value: available ? fmtMinutes(sleep.asleepMinutes) : null,
    status: available ? 'available' : state.status,
    source: sleep?.source?.trim() || 'Health Connect (source not supplied)',
    at: available ? sleep.end : null, period: 'Latest sleep session',
    older: !!available && now - Date.parse(sleep.end) > 36 * 3_600_000,
    explanation: available ? 'Duration reported by your device, not a measure of brain recovery. Most adults 18-60 need at least 7 hours; needs vary with age.' : state.explanation,
    category: 'recovery', region: 'brain',
  })
  return rows
}
