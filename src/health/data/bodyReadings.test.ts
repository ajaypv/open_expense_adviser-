import { describe, expect, it } from 'vitest'
import { bodyReadings } from './bodyReadings'
import type { AppData } from './health'
import type { MetricResult } from './types'
import { dayKey } from '../core/util'

const now = new Date('2026-12-13T10:00:00Z')
function data(results: MetricResult[] = [], extra: Partial<AppData> = {}): AppData {
  return { now, days: 1, results, withData: results, byId: new Map(results.map(r => [r.id, r])), sleep: [], workouts: [], stress: null, spo2: null, insights: null, empty: [], denied: [], problems: [], ...extra }
}
const heart: MetricResult = { id: 'heartRate', label: 'Heart rate', kind: 'stat', group: 'Heart & stress', count: 1, latest: { value: 68, at: '2026-12-13T09:50:00Z', source: 'Example watch app' } }

describe('Body readings use reported evidence, not organ scores', () => {
  it('preserves source and timestamp without turning a reading into a health verdict', () => {
    const rows = bodyReadings(data([heart]), now.getTime())
    expect(rows.find(r => r.id === 'heartRate')).toMatchObject({ value: '68 bpm', source: 'Example watch app', at: heart.latest!.at, older: false, status: 'available' })
    expect(rows.find(r => r.id === 'restingHeartRate')).toMatchObject({ value: null, status: 'missing' })
  })

  it('separates an explicit zero today from absent daily samples and past totals', () => {
    const steps: MetricResult = { id: 'steps', label: 'Steps', kind: 'sum', group: 'Activity', count: 1, today: 0, daily: [{ date: '2026-12-10', value: 8000 }] }
    expect(bodyReadings(data([steps]), now.getTime()).find(r => r.id === 'steps')?.value).toBeNull()
    steps.daily!.push({ date: dayKey(now), value: 0 })
    expect(bodyReadings(data([steps]), now.getTime()).find(r => r.id === 'steps')).toMatchObject({ value: '0', status: 'available', period: 'Today' })
  })

  it('does not expose stale cached values after denial or a failed read', () => {
    expect(bodyReadings(data([heart], { denied: ['Heart rate'] }), now.getTime()).find(r => r.id === 'heartRate')).toMatchObject({ value: null, status: 'denied' })
    expect(bodyReadings(data([heart], { problems: ['Heart rate: sensor disconnected'] }), now.getTime()).find(r => r.id === 'heartRate')).toMatchObject({ value: null, status: 'error', explanation: 'Heart rate: sensor disconnected' })
  })

  it('labels older readings and rejects invalid or future samples', () => {
    const withTime = (at: string, value = 68) => data([{ ...heart, latest: { value, at } }])
    expect(bodyReadings(withTime('2026-12-10T10:00:00Z'), now.getTime()).find(r => r.id === 'heartRate')?.older).toBe(true)
    for (const [at, value] of [['bad date', 68], ['2027-01-01T10:00:00Z', 68], [heart.latest!.at, NaN], [heart.latest!.at, 0]] as const) {
      expect(bodyReadings(withTime(at, value), now.getTime()).find(r => r.id === 'heartRate')?.value).toBeNull()
    }
  })

  it('uses the actual sleep session and never substitutes an app sleep score', () => {
    const sleep = { start: '2026-12-12T23:00:00Z', end: '2026-12-13T07:00:00Z', asleepMinutes: 430, totalMinutes: 480, stages: {}, source: 'Sleep tracker' }
    const row = bodyReadings(data([], { sleep: [sleep] }), now.getTime()).find(r => r.id === 'sleep')
    expect(row).toMatchObject({ value: '7h 10m', source: 'Sleep tracker', at: sleep.end, status: 'available' })
    expect(bodyReadings(data([], { sleep: [sleep], denied: ['Sleep'] }), now.getTime()).find(r => r.id === 'sleep')?.value).toBeNull()
  })

  it('includes additional real metrics without fabricating unavailable values', () => {
    const temperature: MetricResult = { id: 'bodyTemperature', label: 'Body temperature', group: 'Body', kind: 'latest', count: 1, latest: { value: 36.7, at: heart.latest!.at } }
    expect(bodyReadings(data([temperature]), now.getTime()).find(r => r.id === 'bodyTemperature')).toMatchObject({ value: '36.7 °C', source: 'Health Connect (source not supplied)' })
    expect(bodyReadings(null, now.getTime()).every(r => r.value === null)).toBe(true)
  })
  it('keeps a reported blood-pressure pair when the plugin has no scalar value', () => {
    const pressure: MetricResult = { id: 'bloodPressure', label: 'Blood pressure', group: 'Heart & stress', kind: 'latest', count: 1, latest: { value: 0, text: '120/80 mmHg', at: heart.latest!.at } }
    expect(bodyReadings(data([pressure]), now.getTime()).find(r => r.id === 'bloodPressure')?.value).toBe('120/80 mmHg')
  })
})
