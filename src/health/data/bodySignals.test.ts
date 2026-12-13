import { describe, expect, it } from 'vitest'
import { bodySignals } from './bodySignals'
import type { AppData } from './health'
import type { Insights, Trends } from './insights'
import type { MetricResult } from './types'

const now = new Date('2026-12-13T12:00:00')
const at = '2026-12-13T08:00:00'
const resting: MetricResult = { id: 'restingHeartRate', label: 'Resting heart rate', kind: 'stat', group: 'Heart & stress', count: 1, latest: { value: 66, at, source: 'Watch' } }
function data(extra: Partial<AppData> = {}): AppData {
  return { now, days: 30, results: [], withData: [], byId: new Map(), sleep: [], workouts: [], stress: null, spo2: null, insights: null, empty: [], denied: [], problems: [], ...extra }
}
function history(extra: Partial<Trends> = {}): Insights {
  return { sleep: null, workouts: [], recovery: null, trends: {
    days: ['2026-12-05', '2026-12-06', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'],
    resting: [190, 60, null, 62, NaN, 0, 64, 140, 180],
    sleep: [900, 420, null, 420, NaN, 0, 420, 360, 900],
    weight: [], hrv: [], breathing: [], spo2: [], restingLatest: null, restingBaseline: null, ...extra,
  } }
}
const run = (d: AppData | null, goal = 8000) => bodySignals(d, goal, now.getTime())
const steps = (value: number): MetricResult => ({ id: 'steps', label: 'Steps', kind: 'sum', group: 'Activity', count: 1, daily: [{ date: '2026-12-13', value }] })

describe('Body signals follow actual measurements', () => {
  it('compares resting rate with dated prior days, excluding gaps, today, future and older rows', () => {
    const [signal] = run(data({ results: [resting], insights: history() }))
    expect(signal).toMatchObject({ headline: 'Resting rate is 4 bpm above your recent average', source: 'Watch', fresh: true })
    expect(signal.detail).toContain('3 prior daily averages')
    expect(signal.detail).toContain('(62 bpm)')
    const changed = { ...resting, latest: { value: 58, at } }
    expect(run(data({ results: [changed], insights: history() }))[0].headline).toBe('Resting rate is 4 bpm below your recent average')
  })
  it('uses daily sleep totals consistently, not the last session versus a full prior day', () => {
    const sleep = [{ start: '2026-12-12T23:00:00', end: at, totalMinutes: 420, asleepMinutes: 300, stages: {}, source: 'Watch' }]
    const [signal] = run(data({ sleep, insights: history() }))
    expect(signal.value).toBe('6h 0m')
    expect(signal.headline).toBe('1h 0m less sleep than your recent average')
    expect(signal.detail).toContain('3 prior daily totals')
    expect(signal.source).toBe('Health Connect daily sleep totals')
  })
  it('does not invent a comparison from fewer than three dates or compare ordinary pulse to resting rate', () => {
    const d = data({ results: [resting], insights: history({ resting: [180, 60, null, 64, null] }) })
    expect(run(d)[0].headline).toBe('A heart reading, not a health score')
    d.results = [{ ...resting, id: 'heartRate', label: 'Heart rate' }]
    d.insights = history()
    expect(run(d)[0].headline).toBe('A heart reading, not a health score')
  })
  it('keeps zero steps, respects the goal, and never treats a partial day as falling behind', () => {
    expect(run(data({ results: [steps(0)] }))[0]).toMatchObject({ value: '0 steps', headline: '8,000 steps left to your goal', action: 'walk' })
    expect(run(data({ results: [steps(2200)] }), 6000)[0].headline).toBe('3,800 steps left to your goal')
    expect(run(data({ results: [steps(8500)] }))[0]).toMatchObject({ headline: 'Your step goal is reached', action: 'activity' })
    expect(run(data({ results: [{ ...steps(2200), daily: [], today: 2200 }] }))).toEqual([])
  })
  it('omits missing, denied, failed, invalid and future readings rather than highlighting them', () => {
    expect(run(null)).toEqual([])
    expect(run(data())).toEqual([])
    expect(run(data({ results: [resting], denied: ['Resting heart rate'], insights: history() }))).toEqual([])
    expect(run(data({ results: [resting], problems: ['Resting heart rate: failed'] }))).toEqual([])
    for (const latest of [{ value: NaN, at }, { value: 70, at: '2027-01-01T08:00:00' }]) {
      expect(run(data({ results: [{ ...resting, latest }] }))).toEqual([])
    }
  })
  it('keeps stale readings identifiable, without a comparison, behind fresh signals', () => {
    const old = { ...resting, latest: { value: 66, at: '2026-12-10T08:00:00' } }
    const signals = run(data({ results: [old, steps(2000)], insights: history() }))
    expect(signals.map(s => s.id)).toEqual(['movement', 'heart'])
    expect(signals[1]).toMatchObject({ fresh: false, headline: 'Your latest heart reading is older' })
    expect(signals[1].detail).not.toContain('Compared with')
  })
  it('prefers a fresh ordinary pulse over an old resting-rate record without mixing the baselines', () => {
    const old = { ...resting, latest: { value: 66, at: '2026-12-10T08:00:00' } }
    const pulse: MetricResult = { ...resting, id: 'heartRate', label: 'Heart rate', latest: { value: 72, at } }
    expect(run(data({ results: [old, pulse], insights: history() }))[0]).toMatchObject({ value: '72 bpm', fresh: true, headline: 'A heart reading, not a health score' })
  })
})
