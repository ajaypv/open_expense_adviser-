// @vitest-environment jsdom
import '../../../../test/dom'
import type { Workout } from '@capgo/capacitor-health'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from '../../../core/store'
import { DAY, dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import * as evening from '../../../data/eveningHabits'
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

it('loads the evening report only after a request and shows a read failure', async () => {
  const report = vi.spyOn(evening, 'eveningReport').mockRejectedValue(new Error('Reading unavailable'))
  try {
    show(<SleepScreen />, data())
    const tonight = region('Evening routine')
    expect(report).not.toHaveBeenCalled()
    fireEvent.click(tonight.getByRole('button', { name: 'Meals, heart rate & workouts' }))
    expect(await tonight.findByRole('alert')).toHaveTextContent('Reading unavailable')
    expect(report).toHaveBeenCalledOnce()
  } finally {
    report.mockRestore()
  }
})

it('keeps bedtime changes and check-ins available without expanding the evening report', () => {
  show(<SleepScreen />, data())
  const tonight = region('Evening routine')
  expect(tonight.queryByRole('button', { name: 'Bedtime 15 minutes later' })).not.toBeInTheDocument()
  fireEvent.click(tonight.getByRole('button', { name: 'Edit bedtime' }))
  fireEvent.click(tonight.getByRole('button', { name: 'Bedtime 15 minutes later' }))
  expect(tonight.getByText('Your bedtime')).toBeInTheDocument()
  fireEvent.click(tonight.getByRole('button', { name: 'Use the suggested time' }))
  expect(tonight.getByText('Suggested bedtime')).toBeInTheDocument()
  fireEvent.click(tonight.getByRole('button', { name: /Evening check-in/ }))
  const screens = within(tonight.getByRole('group', { name: /Screens off/ }))
  fireEvent.click(screens.getByRole('button', { name: 'No' }))
  expect(tonight.getByRole('button', { name: /Evening check-in/ })).toHaveTextContent('1 of 3')
  expect(tonight.getByRole('button', { name: 'Meals, heart rate & workouts' })).toHaveAttribute('aria-expanded', 'false')
  localStorage.removeItem('h2ai.checkin.v1')
})

// ---------- no range switch on any screen ----------

describe.each([
  ['Heart', <HeartScreen key="h" />],
  ['Sleep', <SleepScreen key="s" />],
  ['Activity', <ActivityScreen key="a" />],
])('%s range switch', (_name, ui) => {
  it('has no time range switch, with data or without', () => {
    show(ui, data())
    expect(screen.queryByRole('group', { name: 'Time range' })).not.toBeInTheDocument()
    show(ui, empty())
    expect(screen.queryByRole('group', { name: 'Time range' })).not.toBeInTheDocument()
  })

  it('draws nothing before the first reading has arrived', () => {
    const { container } = show(ui, null)
    expect(container).toBeEmptyDOMElement()
  })
})

// ---------- Heart ----------

describe('Heart screen', () => {
  it('opens with the heart rate now in the middle of a ring, the resting rate beside it, then plain blocks, and no cards', () => {
    show(<HeartScreen />, data())
    // The newest reading (70, a minute ago), not the resting rate (58): that is what the watch is showing.
    expect(screen.getByRole('img', { name: '70 beats a minute' })).toHaveTextContent('70')
    expect(screen.getByRole('heading', { name: 'Heart rate now' })).toBeInTheDocument()
    expect(screen.getByText(/resting 58/)).toBeInTheDocument()
    const today = region('Today')
    expect(today.getByText('Resting heart rate')).toBeInTheDocument()
    expect(today.getByText('Average')).toBeInTheDocument()
    // The average is written twice: beside "Through the day" and as its own line.
    expect(today.getAllByText('72 bpm').length).toBeGreaterThanOrEqual(1)
    expect(today.getByText('50 bpm')).toBeInTheDocument()
    expect(today.getByText('130 bpm')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Details' })).not.toBeInTheDocument()
  })

  it('falls back to the resting rate when the newest reading is hours old', () => {
    const old = { ...heart, latest: { value: 70, at: new Date(now.getTime() - 5 * 3_600_000).toISOString() } }
    const results = [steps, floors, weight, resting, old, oxygen]
    show(<HeartScreen />, data({ results, withData: results, byId: new Map(results.map((r) => [r.id, r])) }))
    expect(screen.getByRole('img', { name: '58 beats a minute' })).toHaveTextContent('58')
    expect(screen.getByRole('heading', { name: 'Resting heart rate' })).toBeInTheDocument()
  })

  it('lists the other readings against the usual range, each once', () => {
    show(<HeartScreen />, data())
    const readings = region('Readings')
    expect(readings.getAllByText('Blood oxygen')).toHaveLength(1)
  })

  it('leaves out a reading there is none of', () => {
    // The fixture has blood oxygen but no heart rate variability: only the first is listed, and with it taken away there is no Readings block.
    show(<HeartScreen />, data())
    expect(screen.queryByText('Heart rate variability')).not.toBeInTheDocument()
    expect(screen.getByText('Blood oxygen')).toBeInTheDocument()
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
    expect(screen.getByText(/then refresh\./)).toBeInTheDocument()
  })
})

// ---------- Sleep ----------

describe('Sleep screen', () => {
  it('opens on last night in detail, with nothing above it', () => {
    show(<SleepScreen />, data())
    expect(screen.queryByRole('region', { name: 'Slept last night' })).not.toBeInTheDocument()
    const detail = region('Last night in detail')
    expect(detail.getByText('Last sleep')).toBeInTheDocument()
    expect(detail.getByText(/Galaxy Watch/)).toBeInTheDocument()
    expect(detail.getByText('Time asleep')).toBeInTheDocument()
  })

  it('writes out the stages of the night', () => {
    show(<SleepScreen />, data())
    const detail = region('Last night in detail')
    expect(detail.getByText('Deep 1h 30m')).toBeInTheDocument()
    expect(detail.getByText('Rem 1h 20m')).toBeInTheDocument()
  })

  it('has no separate list of earlier nights: the chips on the night pick one', () => {
    show(<SleepScreen />, data())
    expect(screen.queryByRole('list', { name: 'Earlier nights' })).not.toBeInTheDocument()
    expect(screen.queryByText(/over 3 sessions/)).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Pick a night' })).toBeInTheDocument()
  })

  it('says there is no sleep data yet and what to do', () => {
    show(<SleepScreen />, empty())
    expect(screen.getByText('No sleep data yet. Make sure your watch or sleep app writes sleep sessions to Health Connect, then refresh.')).toBeInTheDocument()
    expect(screen.queryByText('Last night in detail')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start wind-down' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Meals, heart rate & workouts' })).not.toBeInTheDocument()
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
  it('opens with the steps in an arc, then plain blocks: today, readings, workouts', () => {
    show(<ActivityScreen />, data())
    expect(screen.getByRole('img', { name: /^6,200 steps, / })).toHaveTextContent('6,200')
    expect(screen.getByRole('heading', { name: 'Steps today' })).toBeInTheDocument()
    expect(region('Today').getByText('Floors climbed')).toBeInTheDocument()
    expect(region('Readings').getByText('Weight')).toBeInTheDocument()
    expect(region('Readings').getByText('70.4 kg')).toBeInTheDocument()
    // no cards: no hero rings, no tiles, no separate Activity / Body groups
    expect(screen.queryByRole('region', { name: 'Activity' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Body' })?.textContent ?? '').not.toContain('Weight')
  })

  it('lists the workouts with a one line summary', () => {
    show(<ActivityScreen />, data())
    const workouts = region('Workouts')
    expect(workouts.getByText(/1 workout · .* · 300 kcal/)).toBeInTheDocument()
    expect(workouts.getByRole('list', { name: 'Workouts' })).toHaveTextContent('Running')
  })

  it('has no workouts block without workouts', () => {
    show(<ActivityScreen />, data({ workouts: [] }))
    expect(screen.queryByRole('region', { name: 'Workouts' })).not.toBeInTheDocument()
  })

  it('has no walking card with its own range tabs, but gives the week when there is walking data', () => {
    walk.current = walking()
    show(<ActivityScreen />, data())
    expect(screen.queryByRole('group', { name: 'Walking range' })).not.toBeInTheDocument()
    expect(region('This week').getByText('Daily average')).toBeInTheDocument()
  })

  it('keeps ways into the live walk, the goal and the body scans', () => {
    show(<ActivityScreen />, data())
    expect(screen.getByRole('button', { name: 'Live walk' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change the goal' })).toBeInTheDocument()
    expect(region('Body').getByRole('button', { name: /Body composition/ })).toBeInTheDocument()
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
