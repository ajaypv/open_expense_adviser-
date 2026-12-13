// @vitest-environment jsdom
import '../../../test/dom'
import type { Workout } from '@capgo/capacitor-health'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACCESS_EVENT } from '../../core/events'
import { app } from '../../core/store'
import { DAY, dayKey } from '../../core/util'
import * as Food from '../../data/food'
import type { AppData } from '../../data/health'
import type { Insights, Trends, WorkoutDetail } from '../../data/insights'
import { METRICS } from '../../data/metrics'
import type { MetricResult, SleepSession } from '../../data/types'
import type { Walking } from '../../data/walking'
import { HealthUiProvider, useHealthUi } from '../HealthUi'
import {
  AccessNote, ActivityHero, AiCharts, BarChart, Bars, CardGrid, CheckinCard, GoLink, HealthMonitorCard, HeartHero, HourlyBars, ImpactsCard, KitCard,
  LastSleepCard, MetricCard, NutritionRings, RecoveryDetail, SectionHero, SleepHero, SleepInsightCard, SleepList, SleepNeedCard, Spark, Spo2Card,
  StageBar, StressCard, TrendCards, WalkingCard, WorkoutList, WorkoutSection,
} from './index'

// The kit reads `useHealth().version` to know when to redraw; the real provider talks to Health Connect, so it is replaced here.
vi.mock('../HealthProvider', () => ({ useHealth: () => ({ version: 0 }) }))

const walk = vi.hoisted(() => ({ current: null as Walking | null }))
vi.mock('../../data/walking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../data/walking')>()
  return { ...actual, currentWalking: () => walk.current }
})

afterEach(() => {
  app.tab = 'today'
  walk.current = null
  for (const e of [...Food.foodEntries()]) Food.removeFood(e.id)
})

// ---------- a small, hand-made day of data ----------

const now = new Date()
const at = (hour: number, daysAgo = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour).toISOString()
const metric = (id: string) => METRICS.find((m) => m.id === id)!

const steps: MetricResult = { id: 'steps', label: 'Steps', group: 'Activity', kind: 'sum', count: 2, daily: [{ date: dayKey(new Date(now.getTime() - DAY)), value: 4000 }, { date: dayKey(now), value: 6200 }], today: 6200 }
const resting: MetricResult = { id: 'restingHeartRate', label: 'Resting heart rate', group: 'Heart & stress', kind: 'latest', count: 1, latest: { value: 58, at: new Date(now.getTime() - 3_600_000).toISOString(), source: 'Galaxy Watch' } }
const heart: MetricResult = {
  id: 'heartRate', label: 'Heart rate', group: 'Heart & stress', kind: 'stat', count: 90, avg: 72, min: 50, max: 130,
  latest: { value: 70, at: new Date(now.getTime() - 60_000).toISOString() },
  hourly: Array.from({ length: 24 }, (_, h) => (h < 12 ? 60 + h : null)),
}

const night = (daysAgo: number, asleep: number): SleepSession => ({
  start: at(23, daysAgo + 1), end: at(7, daysAgo), totalMinutes: asleep + 20, asleepMinutes: asleep,
  stages: { deep: 90, light: 200, rem: 80, awake: 20 }, source: 'Galaxy Watch',
})

const series30 = (f: (i: number) => number | null) => Array.from({ length: 30 }, (_, i) => f(i))
const trends: Trends = {
  days: series30((i) => i).map((i) => dayKey(new Date(now.getTime() - (29 - (i as number)) * DAY))),
  resting: series30((i) => 56 + (i % 5)),
  sleep: series30((i) => (i % 3 === 0 ? null : 400)),
  weight: series30((i) => (i === 5 ? 70.4 : i === 25 ? 69.8 : null)),
  hrv: series30((i) => 40 + (i % 4)),
  breathing: series30(() => null),
  spo2: series30(() => null),
  restingLatest: 60,
  restingBaseline: 58,
}

const workout = { workoutType: 'running', duration: 2400, totalEnergyBurned: 300, totalDistance: 5000, startDate: at(8), endDate: at(9), sourceName: 'Galaxy Watch' } as Workout
const detail: WorkoutDetail = { avg: 140, max: 170, zoneMinutes: [2, 10, 15, 8, 1], maxHr: 180 }

const insights: Insights = {
  sleep: {
    score: 72, asleep: 400,
    parts: [{ name: 'Time asleep', text: '6h 40m of 7.5h', points: 44, of: 50 }, { name: 'Deep and REM', text: '42% of sleep', points: 25, of: 25 }],
    avg7: 400, debt7: 120, bedtime: { avg: '23:15', spread: 20, nights: 5 }, heart: { min: 48, avg: 55, belowDay: 12 },
  },
  trends,
  workouts: new Map([[workout.startDate, detail]]),
  recovery: { score: 64, parts: [{ name: 'Resting heart rate', text: '60 bpm, usual 58', score: 70 }, { name: 'Last night\'s sleep', text: '6h 40m asleep', score: 89 }] },
}

function data(over: Partial<AppData> = {}): AppData {
  const results = [steps, resting, heart]
  return {
    now, days: 1, results, withData: results, byId: new Map(results.map((r) => [r.id, r])),
    sleep: [night(0, 400), night(1, 450), night(2, 300)],
    workouts: [workout],
    stress: {
      baseline: 60, baselineFrom: 'resting', hours: [{ start: at(10), hr: 80, score: 40, asleep: false }], days: [],
      now: { score: 40, at: at(10) }, today: 38,
    },
    spo2: { count: 12, latest: { value: 97, at: at(12) }, avg: 96.5, lowest: { value: 93, at: at(3) }, hours: Array.from({ length: 24 }, (_, h) => (h < 12 ? 96 : null)), days: [], sleep: null },
    insights, empty: [], denied: [], problems: [],
    ...over,
  }
}

/** Shows where the kit sent the person: the open tab and the sheet that was asked for. */
function Probe() {
  const { tab, sheet } = useHealthUi()
  return <p data-testid="probe">{`${tab}|${sheet ? `${sheet.id}:${JSON.stringify(sheet.props)}` : ''}`}</p>
}
const mount = (ui: ReactNode) =>
  render(
    <HealthUiProvider>
      {ui}
      <Probe />
    </HealthUiProvider>,
  )
const probe = () => screen.getByTestId('probe').textContent

// ---------- metric tiles, bars, sleep and workout lists ----------

describe('MetricCard', () => {
  it('shows today\'s total and the daily average over a range, with a strip of bars', () => {
    mount(<MetricCard result={steps} metric={metric('steps')} days={7} now={now} />)
    expect(screen.getByText('6,200')).toBeInTheDocument()
    expect(screen.getByText('today · avg 1,457 a day')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Steps each day, last 7 days' })).toBeInTheDocument()
  })

  it('says just "today" for a single day and draws no bars', () => {
    mount(<MetricCard result={steps} metric={metric('steps')} days={1} now={now} />)
    expect(screen.getByText('today')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('shows the latest reading with its unit small, when it was read, and where from', () => {
    mount(<MetricCard result={resting} metric={metric('restingHeartRate')} days={1} now={now} />)
    expect(screen.getByText('58')).toBeInTheDocument()
    expect(screen.getByText('bpm')).toBeInTheDocument()
    expect(screen.getByText('1 h ago')).toBeInTheDocument()
    expect(screen.getByText('Galaxy Watch')).toBeInTheDocument()
  })

  it('shows average and range for a stat, and the hours of today as bars', () => {
    mount(<MetricCard result={heart} metric={metric('heartRate')} days={1} now={now} />)
    expect(screen.getByText('avg 72 · range 50–130 bpm')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Average heart rate by hour, today' })).toBeInTheDocument()
    expect(screen.getByText('today by hour')).toBeInTheDocument()
  })

  it('is a shortcut to another tab when asked, and says so to a screen reader', () => {
    mount(<MetricCard result={resting} metric={metric('restingHeartRate')} days={1} now={now} go="heart" />)
    fireEvent.click(screen.getByRole('button', { name: 'Resting heart rate, open heart' }))
    expect(probe()).toBe('heart|')
  })
})

describe('Bars and HourlyBars', () => {
  it('picks out today and gives a faint stub to a day with nothing', () => {
    mount(<Bars values={[0, 40, 80]} label="Steps" />)
    const bars = [...screen.getByRole('img', { name: 'Steps' }).children] as HTMLElement[]
    expect(bars).toHaveLength(3)
    expect(bars[0].style.height).toBe('6%')
    expect(bars[2].style.height).toBe('100%')
  })

  it('draws 24 bars for the hours of the day', () => {
    mount(<HourlyBars hourly={heart.hourly!} />)
    expect(screen.getByRole('img', { name: 'Average heart rate by hour, today' }).children).toHaveLength(24)
  })
})

describe('StageBar, LastSleepCard and the lists', () => {
  it('writes the minutes of each stage in the legend', () => {
    mount(<StageBar stages={{ deep: 90, light: 200, rem: 80, awake: 0 }} />)
    expect(screen.getByText('Deep 1h 30m')).toBeInTheDocument()
    expect(screen.getByText('Light 3h 20m')).toBeInTheDocument()
    expect(screen.getByText('Rem 1h 20m')).toBeInTheDocument()
    expect(screen.queryByText(/Awake/)).not.toBeInTheDocument()
  })

  it('draws nothing for a night with no stages, and no legend when compact', () => {
    const { container } = mount(<StageBar stages={{}} />)
    expect(container.querySelector('i')).toBeNull()
    mount(<StageBar stages={{ deep: 60 }} compact />)
    expect(screen.queryByText('Deep 1h 0m')).not.toBeInTheDocument()
  })

  it('shows how long last night was and where it was recorded', () => {
    mount(<LastSleepCard sessions={data().sleep} />)
    expect(screen.getByText('6h 40m')).toBeInTheDocument()
    expect(screen.getByText(/ to .* · Galaxy Watch/)).toBeInTheDocument()
    expect(screen.getByText('Last sleep')).toBeInTheDocument()
  })

  it('draws nothing without a night', () => {
    const { container } = mount(<LastSleepCard sessions={[]} />)
    expect(container.querySelector('[data-g]')).toBeNull()
  })

  it('lists the earlier nights (not the latest) with how long each was', () => {
    mount(<SleepList sessions={data().sleep} />)
    const rows = within(screen.getByRole('list', { name: 'Earlier nights' })).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('7h 30m')
    expect(rows[1]).toHaveTextContent('5h 0m')
  })

  it('lists workouts with distance, calories, source and duration', () => {
    mount(<WorkoutList workouts={[workout]} />)
    const row = within(screen.getByRole('list', { name: 'Workouts' })).getByRole('listitem')
    expect(row).toHaveTextContent('Running')
    expect(row).toHaveTextContent('5 km · 300 kcal · Galaxy Watch')
    expect(row).toHaveTextContent('40m')
  })
})

describe('AccessNote', () => {
  it('asks for access again with the button, and says how to fix it by hand', () => {
    const asked = vi.fn()
    document.addEventListener(ACCESS_EVENT, asked)
    mount(<AccessNote message="Heart rate is switched off." />)
    expect(screen.getByText('Heart rate is switched off.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Allow access' }))
    expect(asked).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Open Health Connect' })).toBeInTheDocument()
    expect(screen.getByText(/Android has stopped asking/)).toBeInTheDocument()
    document.removeEventListener(ACCESS_EVENT, asked)
  })
})

describe('KitCard and GoLink', () => {
  it('turns a card into a button that changes the tab, and keeps the card\'s own words readable', () => {
    mount(
      <CardGrid>
        <KitCard slug="sleep" go="sleep" goLabel="Sleep details">
          <p>Slept 6h</p>
        </KitCard>
      </CardGrid>,
    )
    expect(screen.getByText('Slept 6h')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sleep details' }))
    expect(probe()).toBe('sleep|')
  })

  it('has a link on its own, for a card a screen builds itself', () => {
    mount(
      <div className="relative">
        <GoLink to="activity" label="Activity details" />
      </div>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Activity details' }))
    expect(probe()).toBe('activity|')
  })
})

// ---------- sleep score, recovery, trends, workouts ----------

describe('SleepInsightCard', () => {
  it('says the label, the score out of 100, what each part scored, and the week in plain lines', () => {
    mount(<SleepInsightCard data={data()} />)
    expect(screen.getByText('Fair')).toBeInTheDocument()
    expect(screen.getByText('72 / 100')).toBeInTheDocument()
    expect(screen.getByText('Time asleep')).toBeInTheDocument()
    expect(screen.getByText('6h 40m of 7.5h')).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: 'Time asleep, 88 out of 100' })).toBeInTheDocument()
    expect(screen.getByText('Last 7 nights: average 6h 40m, 2h 0m short of the 7.5h target in total.')).toBeInTheDocument()
    expect(screen.getByText('Usual bedtime 23:15, varying by about 20 min over 5 nights.')).toBeInTheDocument()
    expect(screen.getByText('Heart rate while asleep: lowest 48, average 55 bpm, 12% below your daytime average.')).toBeInTheDocument()
    expect(screen.getByText(/It is not the sleep score from your watch app/)).toBeInTheDocument()
  })

  it('opens the info sheet for the sleep score from the "i"', () => {
    mount(<SleepInsightCard data={data()} />)
    fireEvent.click(screen.getByRole('button', { name: /^About / }))
    expect(probe()).toBe('today|info:{"info":"sleepScore"}')
  })

  it('draws nothing when there is no sleep insight', () => {
    const { container } = mount(<SleepInsightCard data={data({ insights: { ...insights, sleep: null } })} />)
    expect(container.querySelector('[data-g]')).toBeNull()
  })
})

describe('RecoveryDetail', () => {
  it('says the label, the advice and each part', () => {
    mount(<RecoveryDetail data={data()} />)
    expect(screen.getByText('Holding steady')).toBeInTheDocument()
    expect(screen.getByText('64 / 100')).toBeInTheDocument()
    expect(screen.getByText('A steady day suits you: moderate effort is fine.')).toBeInTheDocument()
    expect(screen.getByText('60 bpm, usual 58')).toBeInTheDocument()
  })
})

describe('TrendCards', () => {
  it('makes a card for each trend that has readings, with the figure and how it compares', () => {
    mount(<TrendCards data={data()} />)
    const cardOf = (sub: string) => screen.getByText(sub).closest('[data-g]') as HTMLElement
    expect(cardOf('2 bpm above your usual 58 bpm')).toHaveTextContent(/Resting heart rate60bpm/)
    expect(cardOf('In your range, usual 40 to 43 ms')).toHaveTextContent(/Heart rate variability41ms/)
    expect(screen.getByText('6h 40m a night')).toBeInTheDocument()
    expect(cardOf('−0.6 kg since the first reading')).toHaveTextContent(/Weight69.8kg/)
    expect(screen.getByText('−0.6 kg since the first reading')).toBeInTheDocument()
    expect(screen.queryByText('Breathing rate')).not.toBeInTheDocument()
  })

  it('switches a trend between 7, 14 and 30 days', () => {
    mount(<TrendCards data={data()} />)
    const card = screen.getByRole('img', { name: 'Resting heart rate, last 30 days' })
    const group = within(card.closest('[data-g]') as HTMLElement).getByRole('group', { name: 'Resting heart rate, days shown' })
    fireEvent.click(within(group).getByRole('button', { name: '7 days' }))
    expect(screen.getByRole('img', { name: 'Resting heart rate, last 7 days' })).toBeInTheDocument()
    expect(within(group).getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('draws the usual range as a band and says what it is', () => {
    mount(<TrendCards data={data()} />)
    expect(screen.getAllByTestId('spark-band').length).toBeGreaterThan(0)
    expect(screen.getAllByText('The shaded band is your usual range.').length).toBeGreaterThan(0)
  })

  it('draws nothing without trends', () => {
    const { container } = mount(<TrendCards data={data({ insights: null })} />)
    expect(container.querySelector('[data-g]')).toBeNull()
  })
})

describe('WorkoutSection', () => {
  it('summarises the workouts and their zones, and opens each to its heart rate', () => {
    mount(<WorkoutSection data={data()} />)
    expect(screen.getByText('Workouts today')).toBeInTheDocument()
    expect(screen.getByText('1 workout')).toBeInTheDocument()
    expect(screen.getByText('300 kcal burned in workouts')).toBeInTheDocument()
    expect(screen.getByText('Heart-rate zones across 1 workout, 36 min with heart rate.')).toBeInTheDocument()
    expect(screen.getByText('Tap a workout for heart rate and zones.')).toBeInTheDocument()
    expect(screen.getByText('avg bpm')).toBeInTheDocument()
    expect(screen.getByText('140')).toBeInTheDocument()
    expect(screen.getByText('Zones are shares of an estimated maximum of 180 bpm.')).toBeInTheDocument()
    expect(screen.getAllByText('Moderate 15 min').length).toBeGreaterThan(0)
  })

  it('names a longer range, and has no fold for a workout without heart rate', () => {
    mount(<WorkoutSection data={data({ days: 7, insights: { ...insights, workouts: new Map() } })} />)
    expect(screen.getByText('Workouts, last 7 days')).toBeInTheDocument()
    expect(screen.queryByText('Tap a workout for heart rate and zones.')).not.toBeInTheDocument()
    expect(document.querySelector('details')).toBeNull()
  })

  it('draws nothing without workouts', () => {
    const { container } = mount(<WorkoutSection data={data({ workouts: [] })} />)
    expect(container.querySelector('[data-g]')).toBeNull()
  })
})

// ---------- detail cards ----------

describe('StressCard', () => {
  it('says the level in words and as a number, and writes out the colours', () => {
    mount(<StressCard data={data()} />)
    expect(screen.getByText('40 / 100')).toBeInTheDocument()
    expect(screen.getByText(/as of .* · today so far 38/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Estimated body stress by hour, today' }).children).toHaveLength(24)
    for (const level of ['Relaxed', 'Raised', 'High']) expect(screen.getByText(level)).toBeInTheDocument()
    expect(screen.getAllByText('Normal')).toHaveLength(2) // the level now, and in the legend
    expect(screen.getByText(/It is not the stress score in Samsung Health/)).toBeInTheDocument()
  })

  it('opens the guided breathing from its button', () => {
    mount(<StressCard data={data()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Breathe for 2 minutes' }))
    expect(probe()).toBe('today|breathing:{}')
  })

  it('is smaller on Home: no legend, no breathing button, no footnote', () => {
    mount(<StressCard data={data()} compact />)
    expect(screen.queryByRole('button', { name: 'Breathe for 2 minutes' })).not.toBeInTheDocument()
    expect(screen.queryByText('Relaxed')).not.toBeInTheDocument()
    expect(screen.queryByText(/Samsung Health/)).not.toBeInTheDocument()
  })

  it('says it needs calm time when nothing could be scored', () => {
    mount(<StressCard data={data({ stress: { baseline: 60, baselineFrom: 'lowest', hours: [], days: [], now: null, today: null } })} />)
    expect(screen.getByText('Not enough calm time')).toBeInTheDocument()
    expect(screen.getByText(/awake and sitting still/)).toBeInTheDocument()
  })

  it('averages the days over a longer range', () => {
    const days = [{ date: dayKey(now), score: 30, hours: 5 }, { date: dayKey(new Date(now.getTime() - DAY)), score: 50, hours: 5 }]
    mount(<StressCard data={data({ days: 7, stress: { baseline: 60, baselineFrom: 'resting', hours: [], days, now: null, today: null } })} />)
    expect(screen.getByText('40 / 100')).toBeInTheDocument()
    expect(screen.getByText('average of 2 days')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Estimated body stress each day, last 7 days' }).children).toHaveLength(7)
  })

  it('can be a shortcut to Heart', () => {
    mount(<StressCard data={data()} compact go="heart" />)
    fireEvent.click(screen.getByRole('button', { name: 'Estimated body stress, open Heart' }))
    expect(probe()).toBe('heart|')
  })
})

describe('Spo2Card', () => {
  it('shows the latest, average and lowest readings with the colours explained', () => {
    mount(<Spo2Card data={data()} />)
    expect(screen.getByText('97%')).toBeInTheDocument()
    expect(screen.getByText(/latest · today/)).toBeInTheDocument()
    expect(screen.getByText(/average 96.5% · lowest 93% \(today .*\) · 12 readings/)).toBeInTheDocument()
    expect(screen.getByText('95% and up')).toBeInTheDocument()
    expect(screen.getByText('90 to 94%')).toBeInTheDocument()
    expect(screen.getByText('under 90%')).toBeInTheDocument()
    expect(screen.getByText('lowest reading in each hour, today')).toBeInTheDocument()
  })

  it('adds what happened while asleep', () => {
    const sleep = { start: at(23, 1), end: at(7), min: { value: 92, at: at(3) }, avg: 95.2, readings: 30 }
    mount(<Spo2Card data={data({ spo2: { ...data().spo2!, sleep } })} />)
    expect(screen.getByText(/While asleep .*: lowest 92%, average 95.2%, 30 readings/)).toBeInTheDocument()
  })

  it('draws nothing without readings', () => {
    const { container } = mount(<Spo2Card data={data({ spo2: null })} />)
    expect(container.querySelector('[data-g]')).toBeNull()
  })
})

describe('HealthMonitorCard', () => {
  it('counts the vitals that are in the person\'s own range and shows each against it', () => {
    mount(<HealthMonitorCard data={data()} />)
    expect(screen.getByText('1 of 2 in your range')).toBeInTheDocument()
    expect(screen.getByText('Resting heart rate')).toBeInTheDocument()
    expect(screen.getByText('Above usual')).toBeInTheDocument()
    expect(screen.getByText('In your range')).toBeInTheDocument()
    expect(screen.getAllByTestId('hm-band')).toHaveLength(2)
    expect(screen.getAllByText(/^Usual \d+ to \d+ (bpm|ms)$/)).toHaveLength(2)
  })

  it('says it is calibrating until there is about a week of readings', () => {
    const short: Trends = { ...trends, resting: series30((i) => (i > 24 ? 58 : null)), hrv: series30(() => null) }
    mount(<HealthMonitorCard data={data({ insights: { ...insights, trends: short } })} />)
    expect(screen.getByText('Calibrating', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByText('3 more days of readings')).toBeInTheDocument()
    expect(screen.getByText(/Needs about a week of readings/)).toBeInTheDocument()
  })

  it('opens the note for a vital from its "i"', () => {
    mount(<HealthMonitorCard data={data()} />)
    fireEvent.click(screen.getByRole('button', { name: /^About Resting heart rate/ }))
    expect(probe()).toBe('today|info:{"info":"resting"}')
  })
})

describe('SleepNeedCard', () => {
  it('suggests a bedtime and shows how the sleep needed is worked out', () => {
    mount(<SleepNeedCard data={data()} />)
    expect(screen.getByText('bedtime')).toBeInTheDocument()
    expect(screen.getByText(/^For 8h 0m of sleep and your usual .* wake-up\.$/)).toBeInTheDocument()
    expect(screen.getByText('Baseline').nextSibling).toHaveTextContent('7h 30m')
    expect(screen.getByText('Catch-up from this week').nextSibling).toHaveTextContent('+30m')
    expect(screen.getByText('Sleep needed').nextSibling).toHaveTextContent('8h 0m')
    expect(screen.getByText('6h 40m of 8h 0m')).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: 'Last night, 83% of the sleep needed' })).toBeInTheDocument()
  })

  it('falls back to the amount of sleep when there are no nights to learn a wake-up from', () => {
    mount(<SleepNeedCard data={data({ sleep: [] })} />)
    expect(screen.getByText('of sleep')).toBeInTheDocument()
    expect(screen.getByText('Aim for 8h 0m tonight.')).toBeInTheDocument()
  })
})

describe('ImpactsCard', () => {
  it('says plainly that nothing stands out yet, and how many days a habit needs', () => {
    mount(<ImpactsCard data={data()} />)
    expect(screen.getByText('What affects your sleep')).toBeInTheDocument()
    expect(screen.getByText(/Nothing stands out yet\. .* at least 3 days with it and 3 without/)).toBeInTheDocument()
  })

  it('draws nothing without trends', () => {
    const { container } = mount(<ImpactsCard data={data({ insights: null })} />)
    expect(container.querySelector('[data-g]')).toBeNull()
  })
})

describe('CheckinCard', () => {
  it('asks three questions, saves each answer at once and thanks the person when all are answered', () => {
    localStorage.clear()
    mount(<CheckinCard />)
    expect(screen.getByText('Ten seconds. It helps show what affects your sleep.')).toBeInTheDocument()
    for (const ask of ['Caffeine after 2 PM?', 'Alcohol today?', 'Ate within 3 hours of bed?']) {
      fireEvent.click(within(screen.getByRole('group', { name: ask })).getByRole('button', { name: ask.startsWith('Alcohol') ? 'No' : 'Yes' }))
    }
    expect(screen.getByText('Thanks. Patterns show up on the Sleep page.')).toBeInTheDocument()
    const saved = JSON.parse(localStorage.getItem('h2ai.checkin.v1')!) as Record<string, Record<string, boolean>>
    expect(Object.values(saved)[0]).toEqual({ caffeine: true, alcohol: false, lateMeal: true })
    expect(within(screen.getByRole('group', { name: 'Alcohol today?' })).getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows earlier answers, and can be changed', () => {
    localStorage.setItem('h2ai.checkin.v1', JSON.stringify({ [dayKey(now)]: { caffeine: true } }))
    mount(<CheckinCard />)
    const group = screen.getByRole('group', { name: 'Caffeine after 2 PM?' })
    expect(within(group).getByRole('button', { name: 'Yes' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(group).getByRole('button', { name: 'No' }))
    expect(within(group).getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('is only for today: another day draws nothing', () => {
    const { container } = mount(<CheckinCard day={new Date(now.getTime() - 3 * DAY)} />)
    expect(container.querySelector('[data-g]')).toBeNull()
  })
})

// ---------- charts ----------

describe('Spark', () => {
  it('draws a line with a dot for the latest reading, and leaves a gap for a missing day', () => {
    const { container } = render(<Spark values={[1, 2, null, 3, 4]} label="Resting heart rate, last 5 days" />)
    expect(screen.getByRole('img', { name: 'Resting heart rate, last 5 days' })).toBeInTheDocument()
    expect(container.querySelector('path')!.getAttribute('d')!.match(/M/g)).toHaveLength(2)
    expect(container.querySelectorAll('circle')).toHaveLength(5 - 1)
  })

  it('draws the usual range as a band when given', () => {
    render(<Spark values={[1, 2, 3]} label="x" band={{ lo: 1.5, hi: 2.5 }} />)
    expect(screen.getByTestId('spark-band')).toBeInTheDocument()
  })

  it('is an empty picture with its name when there are no readings', () => {
    const { container } = render(<Spark values={[null, null]} label="Nothing yet" />)
    expect(screen.getByRole('img', { name: 'Nothing yet' })).toBeInTheDocument()
    expect(container.querySelector('path')).toBeNull()
  })
})

describe('BarChart', () => {
  const props = {
    label: 'Steps each day', values: [1000, 9000, null, 5000], labels: ['a', 'b', 'c', 'd'], goal: 8000,
    title: (i: number) => `Day ${i + 1}`, body: (_i: number, v: number) => `${v.toLocaleString()} steps`,
  }

  it('reads out the last day with a reading until another is picked, and the arrow keys move along', () => {
    render(<BarChart {...props} />)
    const plot = screen.getByRole('group', { name: 'Steps each day' })
    expect(screen.getByText('Day 4')).toBeInTheDocument()
    expect(screen.getByText(/5,000 steps/)).toBeInTheDocument()
    fireEvent.keyDown(plot, { key: 'ArrowLeft' })
    expect(screen.getByText('Day 3')).toBeInTheDocument()
    expect(screen.getByText(/no data/)).toBeInTheDocument()
    fireEvent.keyDown(plot, { key: 'Home' })
    expect(screen.getByText(/1,000 steps/)).toBeInTheDocument()
  })

  it('draws the goal line and writes its number', () => {
    render(<BarChart {...props} />)
    expect(screen.getByTestId('goal-line')).toBeInTheDocument()
    expect(screen.getByText('Goal 8,000')).toBeInTheDocument()
  })

  it('reads out the marked bar to begin with', () => {
    render(<BarChart {...props} goal={undefined} mark={1} />)
    expect(screen.getByText('Day 2')).toBeInTheDocument()
  })
})

// ---------- heroes ----------

describe('Section heroes', () => {
  it('Heart: resting heart rate big, then the small ones with their figures', () => {
    mount(<HeartHero data={data()} />)
    expect(screen.getByText('58')).toBeInTheDocument()
    expect(screen.getByText('Resting heart rate')).toBeInTheDocument()
    expect(screen.getByText('beats a minute, latest reading')).toBeInTheDocument()
    expect(screen.getByText('97%')).toBeInTheDocument()
    expect(screen.getByText('Blood oxygen')).toBeInTheDocument()
    expect(screen.getByText('Stress, normal')).toBeInTheDocument()
    expect(screen.getByText('38')).toBeInTheDocument()
  })

  it('Heart: nothing without a heart reading', () => {
    const { container } = mount(<HeartHero data={data({ byId: new Map(), spo2: null, stress: null })} />)
    expect(container.children).toHaveLength(1) // only the probe
  })

  it('Sleep: last night against 7 h 30 m, with the score and a chart of the nights', () => {
    mount(<SleepHero data={data()} />)
    expect(screen.getByText('6h 40m')).toBeInTheDocument()
    expect(screen.getByText('Slept last night')).toBeInTheDocument()
    expect(screen.getByText('Sleep score 72, fair')).toBeInTheDocument()
    expect(screen.getByText('Time asleep, last nights')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^Time asleep, last nights: .*Target 7h 30m\.$/ })).toBeInTheDocument()
  })

  it('Sleep: says "Last sleep" for a sleep that did not end today', () => {
    mount(<SleepHero data={data({ sleep: [night(2, 400)] })} />)
    expect(screen.getByText('Last sleep')).toBeInTheDocument()
  })

  it('Activity: steps against the goal, the small ones and the week of steps', () => {
    walk.current = {
      days: Array.from({ length: 30 }, (_, i) => ({ date: new Date(now.getFullYear(), now.getMonth(), now.getDate() - (29 - i)), steps: 4000 + i * 100 })),
      hourly: Array.from({ length: 24 }, () => 0), loadedAt: 0,
    }
    const d = data()
    d.byId.set('distance', { id: 'distance', label: 'Walking distance', group: 'Activity', kind: 'sum', count: 1, today: 4300, daily: [] })
    mount(<ActivityHero data={d} />)
    expect(screen.getByText('6,200')).toBeInTheDocument()
    expect(screen.getByText('Steps today')).toBeInTheDocument()
    expect(screen.getByText('of 8,000')).toBeInTheDocument()
    expect(screen.getByText('4.3 km')).toBeInTheDocument()
    expect(screen.getByText('Workout today')).toBeInTheDocument()
    expect(screen.getByText('Steps, 7 days')).toBeInTheDocument()
  })

  it('SectionHero picks the hero by kind', () => {
    mount(<SectionHero kind="sleep" data={data()} />)
    expect(screen.getByText('Slept last night')).toBeInTheDocument()
  })
})

// ---------- logged data ----------

describe('NutritionRings', () => {
  const eat = (kcal: number) => Food.addFood({ at: Date.now(), name: 'Biryani', kcal, protein: 37, carbs: 75, fat: 21, source: 'photo' })

  it('shows the calories left, eaten and the goal, and the three macros against their targets', () => {
    localStorage.clear()
    eat(640)
    mount(<NutritionRings />)
    expect(screen.getByText('1,360')).toBeInTheDocument()
    expect(screen.getByText('left')).toBeInTheDocument()
    expect(screen.getByText('640')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Protein, 37 of 125 g' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Carbs, 75 of 250 g' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Fat, 21 of 56 g' })).toBeInTheDocument()
    expect(screen.queryByText(/Nothing logged yet today/)).not.toBeInTheDocument()
  })

  it('says it is over the goal when it is', () => {
    localStorage.clear()
    eat(2300)
    mount(<NutritionRings />)
    expect(screen.getByText('300')).toBeInTheDocument()
    expect(screen.getByText('over')).toBeInTheDocument()
  })

  it('invites the first meal when nothing is logged', () => {
    localStorage.clear()
    mount(<NutritionRings />)
    expect(screen.getByText('Nothing logged yet today. Tap + and take a photo of your meal.')).toBeInTheDocument()
  })

  it('opens the food log when the card is tapped', () => {
    localStorage.clear()
    mount(<NutritionRings />)
    fireEvent.click(screen.getByRole('button', { name: 'Food log' }))
    expect(probe()).toBe('today|food:{}')
  })

  it('changes the goal in a sheet, refusing a number out of range', () => {
    localStorage.clear()
    mount(<NutritionRings />)
    fireEvent.click(screen.getByRole('button', { name: 'Goal 2,000' }))
    const input = screen.getByLabelText('Calories a day')
    fireEvent.change(input, { target: { value: '100' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save goal' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Pick a goal between 800 and 6,000 calories.')
    fireEvent.change(input, { target: { value: '2500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save goal' }))
    expect(screen.getByRole('button', { name: 'Goal 2,500' })).toBeInTheDocument()
    expect(localStorage.getItem('h2ai.calgoal')).toBe('2500')
  })
})

describe('WalkingCard', () => {
  const seed = () => {
    const days = Array.from({ length: 30 }, (_, i) => ({ date: new Date(now.getFullYear(), now.getMonth(), now.getDate() - (29 - i)), steps: i === 29 ? 6200 : i % 4 === 0 ? null : 4000 + i * 150 }))
    walk.current = { days, hourly: Array.from({ length: 24 }, (_, h) => (h === 8 ? 2500 : h === 17 ? 3700 : h <= now.getHours() ? 0 : null)), loadedAt: 0 }
  }

  it('shows today\'s steps against the goal and the busiest hour', () => {
    localStorage.clear()
    seed()
    mount(<WalkingCard />)
    expect(screen.getByText('6,200')).toBeInTheDocument()
    expect(screen.getByText('steps today')).toBeInTheDocument()
    expect(screen.getByText('78%')).toBeInTheDocument()
    expect(screen.getByText('1,800 to go, about 18 min of walking.')).toBeInTheDocument()
    expect(screen.getByText('Most steps 5 pm to 6 pm, 3,700 steps.')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Steps by hour, today' })).toBeInTheDocument()
  })

  it('switches to 7 days with tiles, a chart against the goal, and the list behind "Show the numbers"', () => {
    localStorage.clear()
    seed()
    mount(<WalkingCard />)
    fireEvent.click(screen.getByRole('button', { name: '7 days' }))
    expect(screen.getByText('Average a day')).toBeInTheDocument()
    expect(screen.getByText('Best day')).toBeInTheDocument()
    expect(screen.getByText(/^\d+ of \d+$/)).toBeInTheDocument()
    expect(screen.getByText('Streak')).toBeInTheDocument()
    expect(screen.getByText('Goal 8,000')).toBeInTheDocument()
    expect(screen.getByText('Show the numbers')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Steps each day, last 7 days' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '30 days' }))
    expect(screen.getByRole('group', { name: 'Steps each day, last 30 days' })).toBeInTheDocument()
  })

  it('changes the step goal in a sheet', () => {
    localStorage.clear()
    seed()
    mount(<WalkingCard />)
    fireEvent.click(screen.getByRole('button', { name: 'Goal 8,000' }))
    fireEvent.change(screen.getByLabelText('Steps a day'), { target: { value: '6000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save goal' }))
    expect(screen.getByText('Goal reached.')).toBeInTheDocument()
    expect(localStorage.getItem('h2ai.stepgoal')).toBe('6000')
  })

  it('draws nothing without steps', () => {
    const { container } = mount(<WalkingCard />)
    expect(container.querySelector('[data-g]')).toBeNull()
  })
})

describe('AiCharts', () => {
  it('shows today against each target in numbers, then the week of sleep', () => {
    localStorage.clear()
    walk.current = null
    mount(<AiCharts data={data()} />)
    const list = screen.getByRole('list', { name: 'Today against your targets' })
    expect(within(list).getByText('Steps')).toBeInTheDocument()
    expect(list).toHaveTextContent('6,200 of 8,000')
    expect(list).toHaveTextContent('6h 40m of 7 h 30 m')
    expect(list).toHaveTextContent('Body stress')
    expect(list).toHaveTextContent('97% lowest 93%')
    expect(screen.getByText('Sleep, last nights')).toBeInTheDocument()
  })

  it('draws nothing when there is nothing to chart', () => {
    const { container } = mount(<AiCharts data={data({ byId: new Map(), sleep: [], stress: null, spo2: null })} />)
    expect(container.children).toHaveLength(1) // only the probe
  })
})
