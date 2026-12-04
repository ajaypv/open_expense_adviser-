// @vitest-environment jsdom
import '../../../../test/dom'
import type { Workout } from '@capgo/capacitor-health'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from '../../../core/store'
import { DAY, dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import type { Insights, Trends, WorkoutDetail } from '../../../data/insights'
import type { MetricResult, SleepSession } from '../../../data/types'
import type { Walking } from '../../../data/walking'
import { HealthUiProvider } from '../../HealthUi'
import ActivityScreen from '../Activity'
import HeartScreen from '../Heart'
import SleepScreen from '../Sleep'

// The screens read what the provider holds; the real provider talks to Health Connect, so a small stand-in is used.
const health = vi.hoisted(() => ({
  api: { version: 0, data: null as AppData | null, days: 1, setDays: (_n: number) => {} },
}))
vi.mock('../../HealthProvider', () => ({ useHealth: () => health.api }))

const walk = vi.hoisted(() => ({ current: null as Walking | null }))
vi.mock('../../../data/walking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../data/walking')>()
  return { ...actual, currentWalking: () => walk.current }
})

const setDays = vi.fn()
beforeEach(() => {
  setDays.mockClear()
  health.api = { version: 0, data: null, days: 1, setDays }
})
afterEach(() => {
  app.tab = 'today'
  walk.current = null
})

// ---------- a small, hand-made day of data ----------

const now = new Date()
const at = (hour: number, daysAgo = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour).toISOString()

const steps: MetricResult = { id: 'steps', label: 'Steps', group: 'Activity', kind: 'sum', count: 2, daily: [{ date: dayKey(new Date(now.getTime() - DAY)), value: 4000 }, { date: dayKey(now), value: 6200 }], today: 6200 }
const floors: MetricResult = { id: 'flightsClimbed', label: 'Floors climbed', group: 'Activity', kind: 'sum', count: 1, daily: [{ date: dayKey(now), value: 12 }], today: 12 }
const weight: MetricResult = { id: 'weight', label: 'Weight', group: 'Body', kind: 'latest', count: 1, latest: { value: 70.4, at: new Date(now.getTime() - 7_200_000).toISOString() } }
const resting: MetricResult = { id: 'restingHeartRate', label: 'Resting heart rate', group: 'Heart & stress', kind: 'latest', count: 1, latest: { value: 58, at: new Date(now.getTime() - 3_600_000).toISOString(), source: 'Galaxy Watch' } }
const heart: MetricResult = {
  id: 'heartRate', label: 'Heart rate', group: 'Heart & stress', kind: 'stat', count: 90, avg: 72, min: 50, max: 130,
  latest: { value: 70, at: new Date(now.getTime() - 60_000).toISOString() },
  hourly: Array.from({ length: 24 }, (_, h) => (h < 12 ? 60 + h : null)),
}
const oxygen: MetricResult = { id: 'oxygenSaturation', label: 'Blood oxygen', group: 'Heart & stress', kind: 'stat', count: 12, avg: 96.5, min: 93, max: 98, latest: { value: 97, at: at(12) } }

const night = (daysAgo: number, asleep: number): SleepSession => ({
  start: at(23, daysAgo + 1), end: at(7, daysAgo), totalMinutes: asleep + 20, asleepMinutes: asleep,
  stages: { deep: 90, light: 200, rem: 80, awake: 20 }, source: 'Galaxy Watch',
})

const series30 = (f: (i: number) => number | null) => Array.from({ length: 30 }, (_, i) => f(i))
const trends: Trends = {
  days: series30((i) => i).map((i) => dayKey(new Date(now.getTime() - (29 - (i as number)) * DAY))),
  resting: series30((i) => 56 + (i % 5)),
  sleep: series30((i) => (i % 3 === 0 ? null : 400)),
  weight: series30(() => null),
  hrv: series30((i) => 40 + (i % 4)),
  breathing: series30(() => null),
  spo2: series30(() => null),
  restingLatest: 60,
  restingBaseline: 58,
}

const run = { workoutType: 'running', duration: 2400, totalEnergyBurned: 300, totalDistance: 5000, startDate: at(8), endDate: at(9), sourceName: 'Galaxy Watch' } as Workout
const detail: WorkoutDetail = { avg: 140, max: 170, zoneMinutes: [2, 10, 15, 8, 1], maxHr: 180 }

const insights: Insights = {
  sleep: {
    score: 72, asleep: 400,
    parts: [{ name: 'Time asleep', text: '6h 40m of 7.5h', points: 44, of: 50 }, { name: 'Deep and REM', text: '42% of sleep', points: 25, of: 25 }],
    avg7: 400, debt7: 120, bedtime: { avg: '23:15', spread: 20, nights: 5 }, heart: { min: 48, avg: 55, belowDay: 12 },
  },
  trends,
  workouts: new Map([[run.startDate, detail]]),
  recovery: { score: 64, parts: [{ name: 'Resting heart rate', text: '60 bpm, usual 58', score: 70 }] },
}

function data(over: Partial<AppData> = {}): AppData {
  const results = [steps, floors, weight, resting, heart, oxygen]
  return {
    now, days: 1, results, withData: results, byId: new Map(results.map((r) => [r.id, r])),
    sleep: [night(0, 400), night(1, 450), night(2, 300)],
    workouts: [run],
    stress: {
      baseline: 60, baselineFrom: 'resting', hours: [{ start: at(10), hr: 80, score: 40, asleep: false }], days: [],
      now: { score: 40, at: at(10) }, today: 38,
    },
    spo2: { count: 12, latest: { value: 97, at: at(12) }, avg: 96.5, lowest: { value: 93, at: at(3) }, hours: Array.from({ length: 24 }, (_, h) => (h < 12 ? 96 : null)), days: [], sleep: null },
    insights, empty: [], denied: [], problems: [],
    ...over,
  }
}

const empty = (over: Partial<AppData> = {}) =>
  data({ results: [], withData: [], byId: new Map(), sleep: [], workouts: [], stress: null, spo2: null, insights: null, ...over })

function show(ui: React.ReactElement, d: AppData | null, days = 1) {
  health.api = { version: 0, data: d, days, setDays }
  return render(<HealthUiProvider>{ui}</HealthUiProvider>)
}
const region = (name: string) => within(screen.getByRole('region', { name }))

// ---------- the range switch (every screen has it) ----------

describe.each([
  ['Heart', <HeartScreen key="h" />],
  ['Sleep', <SleepScreen key="s" />],
  ['Activity', <ActivityScreen key="a" />],
])('%s range switch', (_name, ui) => {
  it('offers today, 7 days and 30 days with the chosen one pressed', () => {
    show(ui, data(), 7)
    const group = within(screen.getByRole('group', { name: 'Time range' }))
    expect(group.getByRole('button', { name: 'Today' })).toHaveAttribute('aria-pressed', 'false')
    expect(group.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true')
    expect(group.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('asks for the number of days that was chosen', () => {
    show(ui, data())
    fireEvent.click(screen.getByRole('button', { name: '30 days' }))
    expect(setDays).toHaveBeenCalledWith(30)
  })

  it('is still there when there is nothing to show', () => {
    show(ui, empty())
    expect(screen.getByRole('group', { name: 'Time range' })).toBeInTheDocument()
  })

  it('draws nothing before the first reading has arrived', () => {
    const { container } = show(ui, null)
    expect(container).toBeEmptyDOMElement()
  })
})

// ---------- Heart ----------

describe('Heart screen', () => {
  it('opens with the resting heart rate, then the details in the old order', () => {
    show(<HeartScreen />, data())
    expect(screen.getByRole('region', { name: 'Resting heart rate' })).toHaveTextContent('58')
    const details = region('Details')
    expect(details.getByText('Heart rate')).toBeInTheDocument()
    expect(details.getByText('avg 72 · range 50–130 bpm')).toBeInTheDocument()
    expect(details.getByText('Galaxy Watch')).toBeInTheDocument()
    expect(details.getByText(/The stress score in Samsung Health, Fitbit or Garmin is kept inside their own app/)).toBeInTheDocument()
  })

  it('shows the health monitor above the details', () => {
    show(<HeartScreen />, data())
    expect(screen.getByText('1 of 2 in your range')).toBeInTheDocument()
  })

  it('draws the blood oxygen detail once, in place of the plain tile', () => {
    show(<HeartScreen />, data())
    // The plain tile would add a second "Blood oxygen" card with the average and range under it.
    expect(region('Details').queryByText('avg 96.5 · range 93–98 %')).not.toBeInTheDocument()
    expect(region('Details').getAllByText(/Blood oxygen/).length).toBeGreaterThan(0)
  })

  it('keeps the plain blood oxygen tile when there is no detail to show', () => {
    show(<HeartScreen />, data({ spo2: null }))
    expect(region('Details').getByText('Blood oxygen')).toBeInTheDocument()
  })

  it('says Health Connect was not told the app may read heart data, and offers the fix', () => {
    show(<HeartScreen />, empty({ denied: ['Heart rate', 'Blood pressure', 'Steps'] }))
    expect(screen.getByText('Health Connect has not been told this app may read: Heart rate, Blood pressure.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Allow access' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open Health Connect' })).toBeInTheDocument()
    expect(screen.queryByText('Details')).not.toBeInTheDocument()
  })

  it('says it is allowed but there is no heart data in the range', () => {
    show(<HeartScreen />, empty())
    expect(screen.getByText(/Allowed, but no heart data in this range/)).toBeInTheDocument()
    expect(screen.getByText(/or try 7 or 30 days/)).toBeInTheDocument()
  })
})

// ---------- Sleep ----------

describe('Sleep screen', () => {
  it('opens with last night and the sleep score, then last night in detail', () => {
    show(<SleepScreen />, data())
    expect(screen.getByRole('region', { name: 'Slept last night' })).toHaveTextContent('6h 40m')
    expect(screen.getByRole('region', { name: 'Slept last night' })).toHaveTextContent('Sleep score 72')
    const detail = region('Last night in detail')
    expect(detail.getByText('Last sleep')).toBeInTheDocument()
    expect(detail.getByText('Galaxy Watch', { exact: false, selector: 'p' })).toBeInTheDocument()
    expect(detail.getByText('Time asleep')).toBeInTheDocument()
  })

  it('writes out the stages of the night', () => {
    show(<SleepScreen />, data())
    const detail = region('Last night in detail')
    expect(detail.getByText('Deep 1h 30m')).toBeInTheDocument()
    expect(detail.getByText('Rem 1h 20m')).toBeInTheDocument()
  })

  it('gives the average and lists the earlier nights', () => {
    show(<SleepScreen />, data())
    expect(screen.getByText('Average 6h 23m over 3 sessions')).toBeInTheDocument()
    const list = within(screen.getByRole('list', { name: 'Earlier nights' }))
    expect(list.getAllByRole('listitem')).toHaveLength(2)
    expect(list.getByText('7h 30m')).toBeInTheDocument()
    expect(list.getByText('5h 0m')).toBeInTheDocument()
  })

  it('leaves out the average and the list for a single night', () => {
    show(<SleepScreen />, data({ sleep: [night(0, 400)] }))
    expect(screen.queryByText(/over 1 sessions/)).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Earlier nights' })).not.toBeInTheDocument()
  })

  it('says there is no sleep data yet and what to do', () => {
    show(<SleepScreen />, empty())
    expect(screen.getByText('No sleep data yet. Make sure your watch or sleep app writes sleep sessions to Health Connect, then refresh.')).toBeInTheDocument()
    expect(screen.queryByText('Last night in detail')).not.toBeInTheDocument()
  })

  it('offers the fix when Health Connect was not told the app may read sleep', () => {
    show(<SleepScreen />, empty({ denied: ['Sleep'] }))
    expect(screen.getByText('Health Connect has not been told this app may read: Sleep.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Allow access' })).toBeInTheDocument()
    expect(screen.queryByText(/No sleep data yet/)).not.toBeInTheDocument()
  })
})

// ---------- Activity ----------

const walking = (): Walking => ({
  days: Array.from({ length: 30 }, (_, i) => ({ date: new Date(now.getTime() - (29 - i) * DAY), steps: 5000 + i * 10 })),
  hourly: Array.from({ length: 24 }, (_, h) => (h <= now.getHours() ? 100 : null)),
  loadedAt: 0,
})

describe('Activity screen', () => {
  it('opens with steps against the goal, then each group of readings and the workouts', () => {
    show(<ActivityScreen />, data())
    expect(screen.getByRole('region', { name: 'Steps today' })).toHaveTextContent('6,200')
    const activity = region('Activity')
    expect(activity.getByText('Steps')).toBeInTheDocument()
    expect(activity.getByText('Floors climbed')).toBeInTheDocument()
    expect(region('Body').getByText('Weight')).toBeInTheDocument()
    expect(region('Body').getByText('70.4')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Nutrition' })).not.toBeInTheDocument()
  })

  it('lists the workouts with their summary', () => {
    show(<ActivityScreen />, data())
    const workouts = region('Workouts')
    expect(workouts.getByText('Workouts today')).toBeInTheDocument()
    expect(workouts.getByText('1 workout')).toBeInTheDocument()
    expect(workouts.getByText('300 kcal burned in workouts')).toBeInTheDocument()
    expect(workouts.getByRole('list', { name: 'Workouts' })).toHaveTextContent('Running')
  })

  it('has no workouts section without workouts', () => {
    show(<ActivityScreen />, data({ workouts: [] }))
    expect(screen.queryByRole('region', { name: 'Workouts' })).not.toBeInTheDocument()
  })

  it('shows the walking card in its own section only when there is walking data', () => {
    show(<ActivityScreen />, data())
    expect(screen.queryByRole('region', { name: 'Walking' })).not.toBeInTheDocument()
  })

  it('shows walking above the readings when it is there', () => {
    walk.current = walking()
    show(<ActivityScreen />, data())
    expect(region('Walking').getByRole('group', { name: 'Walking range' })).toBeInTheDocument()
  })

  it('draws the 7 day bars on the tiles over a range', () => {
    show(<ActivityScreen />, data({ days: 7 }), 7)
    expect(region('Activity').getByRole('img', { name: 'Steps each day, last 7 days' })).toBeInTheDocument()
  })

  it('says there is no activity data in the range', () => {
    show(<ActivityScreen />, empty())
    expect(screen.getByText('No activity data in this range yet.')).toBeInTheDocument()
  })

  it('offers the fix when what Activity shows was not allowed', () => {
    show(<ActivityScreen />, empty({ denied: ['Steps', 'Weight', 'Workouts', 'Heart rate'] }))
    expect(screen.getByText('Health Connect has not been told this app may read: Steps, Weight, Workouts.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Allow access' })).toBeInTheDocument()
  })
})
