// @vitest-environment jsdom
import '../../../../test/dom'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DAY, dayKey, startOfDay } from '../../../core/util'
import * as Food from '../../../data/food'
import type { AppData } from '../../../data/health'
import type { Insights, Trends } from '../../../data/insights'
import type { MetricResult, SleepSession } from '../../../data/types'
import type { Walking } from '../../../data/walking'
import { addWater } from '../../../data/water'
import { HealthUiProvider, useHealthUi } from '../../HealthUi'
import Home from '../Home'
import { homeUi } from './homeData'
import { resetLayout, saveLayout } from './homeLayout'
import { StreakChip } from './StreakChip'

const h = vi.hoisted(() => ({ data: null as unknown, setDays: vi.fn(), celebrate: vi.fn(() => true) }))
vi.mock('../../HealthProvider', () => ({
  useHealth: () => ({ data: h.data, status: h.data ? 'ready' : 'syncing', version: 0, days: 1, setDays: h.setDays, message: 'Updated 9:41 am' }),
}))
vi.mock('../../body/celebrate', () => ({ celebrate: h.celebrate }))

const walk = vi.hoisted(() => ({ current: null as Walking | null }))
vi.mock('../../../data/walking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../data/walking')>()
  return { ...actual, currentWalking: () => walk.current }
})

const now = new Date()
const at = (hour: number, daysAgo = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour).toISOString()

const steps: MetricResult = { id: 'steps', label: 'Steps', group: 'Activity', kind: 'sum', count: 1, daily: [], today: 6200 }
const resting: MetricResult = { id: 'restingHeartRate', label: 'Resting heart rate', group: 'Heart & stress', kind: 'latest', count: 1, latest: { value: 58, at: at(8), source: 'Galaxy Watch' } }
const night = (daysAgo: number, asleep: number): SleepSession => ({
  start: at(23, daysAgo + 1), end: at(7, daysAgo), totalMinutes: asleep + 20, asleepMinutes: asleep, stages: { deep: 90, light: 200, rem: 80, awake: 20 }, source: 'Galaxy Watch',
})
const days30 = Array.from({ length: 30 }, (_, i) => dayKey(new Date(now.getTime() - (29 - i) * DAY)))
const trends: Trends = {
  days: days30, resting: days30.map((_, i) => 56 + (i % 5)), sleep: days30.map(() => 400), weight: days30.map(() => null), hrv: days30.map((_, i) => 40 + (i % 4)),
  breathing: days30.map(() => null), spo2: days30.map(() => null), restingLatest: 60, restingBaseline: 58,
}
const insights: Insights = {
  sleep: { score: 72, asleep: 400, parts: [{ name: 'Time asleep', text: '6h 40m of 7.5h', points: 44, of: 50 }], avg7: 400, debt7: 120, bedtime: { avg: '23:15', spread: 20, nights: 5 }, heart: null },
  trends,
  workouts: new Map(),
  recovery: { score: 64, parts: [{ name: 'Resting heart rate', text: '60 bpm, usual 58', score: 70 }] },
}

function makeData(over: Partial<AppData> = {}): AppData {
  const results = [steps, resting]
  return {
    now, days: 1, results, withData: results, byId: new Map(results.map((r) => [r.id, r])), sleep: [night(0, 400)], workouts: [],
    stress: { baseline: 60, baselineFrom: 'resting', hours: [], days: [], now: { score: 40, at: at(10) }, today: 38 },
    spo2: { count: 1, latest: { value: 97, at: at(12) }, avg: 97, lowest: { value: 97, at: at(12) }, hours: [], days: [], sleep: null },
    insights, empty: [], denied: [], problems: [], ...over,
  } as AppData
}

function Probe() {
  const { tab, sheet } = useHealthUi()
  return <p data-testid="probe" data-props={JSON.stringify(sheet?.props)}>{`${tab}|${sheet ? sheet.id : ''}`}</p>
}
// The streak is in the shell's header on Home, not in the Home screen: it is drawn here beside it, as the shell does.
const mount = (over: Partial<AppData> = {}) => {
  h.data = makeData(over)
  return render(
    <HealthUiProvider>
      <StreakChip compact />
      <Home />
      <Probe />
    </HealthUiProvider>,
  )
}
const probe = () => screen.getByTestId('probe').textContent
const meal = (daysAgo: number, name: string, kcal = 400) => Food.addFood({ at: daysAgo ? Date.parse(at(12, daysAgo)) : now.getTime(), name, kcal, protein: 20, carbs: 40, fat: 10, source: 'photo' })

beforeEach(() => {
  // jsdom has no IntersectionObserver, and beUI's Donut Chart and Number Ticker (the ring on Next) need one: a stand-in that says at once that
  // what is watched is on screen.
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly cb: IntersectionObserverCallback) {}
      observe(el: Element) {
        // Not at once: the watcher that asked is not finished being made yet.
        queueMicrotask(() => this.cb([{ target: el, isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry], this as unknown as IntersectionObserver))
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    },
  )
  homeUi.reset()
  resetLayout()
  h.celebrate.mockClear()
  h.setDays.mockClear()
})
afterEach(() => {
  walk.current = null
  for (const e of [...Food.foodEntries()]) Food.removeFood(e.id)
})

describe('Home: the three rings', () => {
  it('opens wind-down from the latest Sleep detail without leaving a dialog underneath', () => {
    mount({ sleep: [night(0, 400), night(1, 420)] })
    fireEvent.click(screen.getByRole('button', { name: /^Sleep:/ }))
    const page = within(screen.getByRole('dialog', { name: 'Sleep' }))
    fireEvent.click(page.getByRole('button', { name: 'Previous recorded sleep' }))
    expect(page.queryByRole('region', { name: 'Evening routine' })).not.toBeInTheDocument()
    fireEvent.click(page.getByRole('button', { name: 'Next recorded sleep' }))
    fireEvent.click(page.getByRole('button', { name: 'Start wind-down' }))
    expect(probe()).toMatch(/\|breathing$/)
    expect(screen.queryByRole('dialog', { name: 'Sleep' })).not.toBeInTheDocument()
  })

  it('writes each figure and word, and opens what is behind it', () => {
    mount()
    const rings = within(screen.getByRole('region', { name: 'Today' }))
    expect(rings.getByRole('button', { name: 'Sleep: 72, Fair. See what is behind it.' })).toBeInTheDocument()
    expect(rings.getByRole('button', { name: 'Recovery: 64, Holding steady. See what is behind it.' })).toBeInTheDocument()
    expect(rings.getByRole('button', { name: /^Activity: 6\.2k, 78% of goal\./ })).toBeInTheDocument()

    // A tap opens the full page behind the row.
    const tile = rings.getByRole('button', { name: /^Sleep: 72/ })
    fireEvent.click(tile)
    const page = screen.getByRole('dialog', { name: 'Sleep' })
    expect(within(page).getByRole('img', { name: 'Sleep performance: 72%' })).toBeInTheDocument()
    expect(within(page).getByRole('region', { name: 'Sleep score' })).toHaveTextContent('Fair')
    expect(within(page).getByRole('region', { name: 'Sleep contributors' })).toBeInTheDocument()
    expect(within(page).getByRole('region', { name: 'Time asleep' })).toBeInTheDocument()
    expect(within(page).getByRole('heading', { name: 'Weekly trends' })).toBeInTheDocument()
    fireEvent.click(within(page).getByRole('button', { name: 'Open Sleep' }))
    expect(probe()).toMatch(/^sleep\|/)
    expect(screen.queryByRole('dialog', { name: 'Sleep' })).toBeNull()
  })

  it('tells what is missing in words: no sleep, calibrating, no steps', () => {
    mount({ sleep: [], insights: null, byId: new Map() })
    const rings = within(screen.getByRole('region', { name: 'Today' }))
    expect(rings.getByRole('button', { name: 'Sleep: –, No sleep yet. See what is behind it.' })).toBeInTheDocument()
    expect(rings.getByRole('button', { name: 'Recovery: –, Calibrating. See what is behind it.' })).toBeInTheDocument()
    expect(rings.getByRole('button', { name: 'Activity: –, No steps yet. See what is behind it.' })).toBeInTheDocument()
  })

  it('opens the recovery page with its own words', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: /^Recovery: 64/ }))
    const page = screen.getByRole('dialog', { name: 'Recovery' })
    const score = within(page).getByRole('region', { name: 'Recovery score' })
    expect(score).toHaveTextContent('Holding steady')
    expect(score).toHaveTextContent('A steady day suits you: moderate effort is fine.')
    expect(within(score).getByRole('img', { name: 'Recovery: 64%' })).toBeInTheDocument()
    fireEvent.click(within(page).getByRole('button', { name: 'Open Recovery' }))
    expect(probe()).toMatch(/^heart\|/)
  })
})

describe('Home: reference dial behavior', () => {
  it('shows a real zero score, rather than treating it as missing', () => {
    mount({ insights: { ...insights, recovery: { score: 0, parts: [] } } })
    const rings = within(screen.getByRole('region', { name: 'Today' }))
    const recovery = rings.getByRole('button', { name: /^Recovery: 0,/ })
    expect(recovery).toHaveTextContent('0%')
    expect(within(recovery).queryByText('Calibrating')).toBeNull()
    fireEvent.click(recovery)
    expect(within(screen.getByRole('dialog', { name: 'Recovery' })).getByRole('img', { name: 'Recovery: 0%' })).toBeInTheDocument()
  })

  it('opens the strain value behind its dial, without relabelling steps as strain', () => {
    mount({
      insights: {
        ...insights,
        strain: { strain: 12.4, zone: 'moderate', source: 'estimate', load: 200, fromWorkouts: 0, rest: 60, max: 185 },
      },
    })
    const rings = within(screen.getByRole('region', { name: 'Today' }))
    expect(rings.queryByRole('button', { name: /^Activity:/ })).toBeNull()
    fireEvent.click(rings.getByRole('button', { name: /^Strain: 12\.4, Moderate strain/ }))
    const page = within(screen.getByRole('dialog', { name: 'Strain' }))
    expect(page.getByText('12.4')).toBeInTheDocument()
    expect(page.getByText('Moderate strain, out of 21')).toBeInTheDocument()
    expect(page.getByText(/A local estimate from steps and active calories, not a WHOOP device score/)).toBeInTheDocument()
    fireEvent.click(page.getByRole('button', { name: 'Open Activity' }))
    expect(probe()).toMatch(/^activity\|/)
  })

  it('opens trends and fitness tools only on request', () => {
    mount()
    expect(screen.queryByRole('region', { name: 'This week', hidden: true })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Overall score and body age', hidden: true })).toBeNull()
    const charts = screen.getByRole('button', { name: 'Weekly trends' })
    fireEvent.click(charts)
    expect(screen.getByRole('region', { name: 'This week' })).toBeInTheDocument()
    fireEvent.click(charts)
    expect(charts).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'Score & body age' }))
    fireEvent.click(screen.getByRole('button', { name: 'Home fitness tests' }))
    expect(probe()).toMatch(/\|fitness$/)
  })
})

describe('Home: food and water', () => {
  const food = () => within(screen.getByRole('region', { name: 'Food and water' }))

  it('shows logged calories once, ignoring future entries, and opens the food log directly', () => {
    meal(0, 'Lunch', 600)
    Food.addFood({ at: now.getTime() + 3600000, name: 'Later', kcal: 200, protein: 5, carbs: 30, fat: 2, source: 'photo' })
    mount()
    expect(food().getByText('600 / 2,000 kcal')).toBeInTheDocument()
    expect(food().getByRole('meter', { name: 'Calories, 600 eaten of 2,000' })).toHaveAttribute('aria-valuenow', '30')
    fireEvent.click(screen.getByRole('button', { name: /open food log/ }))
    expect(probe()).toMatch(/\|food$/)
  })

  it('starts typed meal entry in one tap', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Add meal' }))
    expect(probe()).toMatch(/\|chat$/)
    expect(screen.getByTestId('probe')).toHaveAttribute('data-props', JSON.stringify({ start: 'type' }))
  })

  it('says over when the goal is passed', () => {
    meal(0, 'Feast', 2500)
    mount()
    expect(food().getByText('500 kcal over goal')).toBeInTheDocument()
  })

  it('logs water by a glass and takes it back', () => {
    mount()
    const three = screen.getByRole('region', { name: 'Water' })
    expect(within(three).getByRole('meter', { name: 'Water, 0 of 2,000 ml' })).toBeInTheDocument()
    expect(within(three).queryByRole('button', { name: 'Remove 250 ml of water' })).toBeNull()
    fireEvent.click(within(three).getByRole('button', { name: 'Add 250 ml of water' }))
    fireEvent.click(within(three).getByRole('button', { name: 'Add 250 ml of water' }))
    expect(within(three).getByRole('button', { name: 'Water log' })).toHaveAccessibleDescription('500 of 2,000 ml')
    fireEvent.click(within(three).getByRole('button', { name: 'Remove 250 ml of water' }))
    expect(JSON.parse(localStorage.getItem('h2ai.water')!)[dayKey(now)]).toBe(250)
    expect(within(three).getByRole('meter', { name: 'Water, 250 of 2,000 ml' })).toBeInTheDocument()
  })

  it('marks the water goal reached only while it is met', () => {
    addWater(now, 1750)
    mount()
    const water = within(screen.getByRole('region', { name: 'Water' }))
    expect(water.queryByText('Goal reached')).toBeNull()
    fireEvent.click(water.getByRole('button', { name: 'Add 250 ml of water' }))
    expect(water.getByText('Goal reached')).toBeInTheDocument()
    fireEvent.click(water.getByRole('button', { name: 'Remove 250 ml of water' }))
    expect(water.queryByText('Goal reached')).not.toBeInTheDocument()
  })

  it('opens the activity tab from the activity ring', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: /^Activity: 6\.2k/ }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Activity' })).getByRole('button', { name: 'Open Activity' }))
    expect(probe()).toMatch(/^activity\|/)
  })

  describe('Home: Overview scroll motion', () => {
    it('reveals sections only once enough of them is in view, without hiding their controls', () => {
      type Entry = Pick<IntersectionObserverEntry, 'isIntersecting' | 'intersectionRatio'>
      const observers = new Map<Element, { enter: (ratio: number) => void; disconnect: () => void }>()
      vi.stubGlobal('IntersectionObserver', class {
        disconnect = vi.fn()
        constructor(private readonly callback: (entries: Entry[]) => void) {}
        observe(element: Element) {
          observers.set(element, {
            enter: (ratio) => this.callback([{ isIntersecting: ratio > 0, intersectionRatio: ratio }]),
            disconnect: this.disconnect,
          })
        }
      })

      try {
        mount()
        const card = screen.getByRole('button', { name: /open food log/ }).closest('[data-overview-reveal]')!
        const observer = observers.get(card)!
        act(() => observer.enter(0.03))
        expect(card).toHaveAttribute('data-overview-reveal', 'false')
        expect(observer.disconnect).not.toHaveBeenCalled()
        act(() => observer.enter(0.2))
        expect(card).toHaveAttribute('data-overview-reveal', 'true')
        expect(observer.disconnect).toHaveBeenCalled()
      } finally {
        vi.unstubAllGlobals()
      }
    })
  })
})

describe('Home: the three pages', () => {
  it('has Timeline, Overview and Next, and moves between them', () => {
    mount()
    expect(screen.queryByRole('tab', { name: 'Journal' })).toBeNull()
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('tab', { name: 'Next' }))
    expect(screen.getByRole('tab', { name: 'Next' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('region', { name: 'What to do next' })).toBeInTheDocument()
  })

  it('respects hidden sections while Health Connect is loading', () => {
    saveLayout({ order: ['quick', 'body', 'rings', 'weight', 'week', 'pager', 'vitality'], hidden: ['pager'] })
    h.data = null
    render(<HealthUiProvider><Home /><Probe /></HealthUiProvider>)
    const loading = screen.getByRole('status', { name: 'Loading your health data' })
    expect(loading).toHaveTextContent('My day')
    expect(loading).not.toHaveTextContent('Food and water')
    expect(loading).not.toHaveTextContent('3D body')
  })

  it('lays the day out as a plan with the water to add and the check-in in it', () => {
    mount()
    fireEvent.click(screen.getByRole('tab', { name: 'Next' }))
    const next = within(screen.getByRole('region', { name: 'What to do next' }))
    expect(next.getByRole('heading', { name: 'Today’s plan' })).toBeInTheDocument()
    // The day as a ring (beUI's Donut Chart): its name says how many things are done.
    expect(next.getByRole('img', { name: /things done today$/ })).toBeInTheDocument()
    expect(next.getByText('Daily check-in', { selector: 'p' })).toBeInTheDocument()
    expect(next.getByText('Dinner', { selector: 'p' })).toBeInTheDocument()
  })
})

describe('Home: check-in and daily activities', () => {
  it('asks the three check-in questions for today, on the Next page, and keeps the answers', () => {
    mount()
    fireEvent.click(screen.getByRole('tab', { name: 'Next' }))
    // Before its time of day the questions wait behind "Answer now"; later they are open.
    const early = screen.queryByRole('button', { name: 'Answer now' })
    if (early) fireEvent.click(early)
    expect(screen.getByText('Caffeine after 2 PM?')).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('group', { name: 'Alcohol today?' })).getByRole('button', { name: 'No' }))
    expect(JSON.parse(localStorage.getItem('h2ai.checkin.v1')!)[dayKey(now)]).toEqual({ alcohol: false })
  })

  it('offers a direct walk shortcut and puts recorded workouts in My day', () => {
    mount({ workouts: [{ workoutType: 'running', duration: 2400, startDate: at(8), endDate: at(9), totalEnergyBurned: 300 }] })
    fireEvent.click(screen.getByRole('button', { name: 'Start walk' }))
    expect(probe()).toMatch(/\|walk$/)
    fireEvent.click(screen.getByRole('button', { name: /^My day:/ }))
    const review = within(screen.getByRole('dialog', { name: 'My day' }))
    expect(review.getByRole('list', { name: "Today's activities" })).toHaveTextContent('300 kcal')
    fireEvent.click(review.getByRole('button', { name: 'View Activity' }))
    expect(probe()).toMatch(/^activity\|/)
    expect(screen.queryByRole('dialog', { name: 'My day' })).toBeNull()
  })

  it('celebrates a new run of days with meals, once the screen has settled', async () => {
    meal(0, 'a')
    meal(1, 'b')
    meal(2, 'c')
    mount()
    await waitFor(() => expect(h.celebrate).toHaveBeenCalledWith(expect.objectContaining({ title: '3 days in a row' })))
  })

  it('counts the run of days in the flame', () => {
    meal(0, 'a')
    meal(1, 'b')
    mount()
    expect(screen.getByRole('img', { name: '2 days of meals logged in a row' })).toBeInTheDocument()
  })
})

describe('Home: Customise Home', () => {
  const open = () => fireEvent.click(screen.getByRole('button', { name: 'Customise Home' }))

  it('removes a section, and brings it back', () => {
    mount()
    expect(screen.getByRole('region', { name: 'Food and water' })).toBeInTheDocument()
    open()
    const sheet = screen.getByRole('dialog', { name: 'Customise Home' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Remove Food and water' }))
    expect(JSON.parse(localStorage.getItem('h2ai.home.layout')!).hidden).toEqual(['pager'])
    expect(within(within(sheet).getByRole('region', { name: 'Not on Home' })).getByText('Food and water')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Food and water' })).toBeNull()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Add Food and water' }))
    expect(screen.getByRole('region', { name: 'Food and water' })).toBeInTheDocument()
  })

  it('moves a section up and down, and puts it there on Home', () => {
    mount()
    open()
    const sheet = screen.getByRole('dialog', { name: 'Customise Home' })
    expect(within(sheet).getByRole('button', { name: 'Move Today up' })).toBeDisabled()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Move Today down' }))
    expect(JSON.parse(localStorage.getItem('h2ai.home.layout')!).order.slice(0, 2)).toEqual(['pager', 'rings'])
    const rings = screen.getByRole('region', { name: 'Today' })
    const pager = screen.getByRole('region', { name: 'Food and water' })
    expect(pager.compareDocumentPosition(rings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Reset to default' }))
    expect(JSON.parse(localStorage.getItem('h2ai.home.layout')!).order[0]).toBe('rings')
  })

  it('says so when everything is taken off Home', () => {
    mount()
    open()
    const sheet = screen.getByRole('dialog', { name: 'Customise Home' })
    expect(within(sheet).queryByText('3D body')).toBeNull()
    for (const name of ['Today', 'Food and water', 'My day', 'Stress & movement', 'Strain & recovery', 'Weight', 'Sleep performance', 'Weekly trends', 'Score & body age']) {
      fireEvent.click(within(sheet).getByRole('button', { name: `Remove ${name}` }))
    }
    expect(within(sheet).getByText('Nothing is on Home. Add a section below.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add sections to Home' })).toBeInTheDocument()
  })
})

describe('Home: Overview and Timeline', () => {
  it('moves to the Timeline, opens a day on the Overview, and opens on the page it was left on', async () => {
    walk.current = { days: [{ date: startOfDay(new Date(now.getTime() - DAY)), steps: 7000 }], hourly: [], loadedAt: 0 }
    meal(1, 'Yesterday lunch', 450)
    const first = mount({ insights: { ...insights, trends: { ...trends, weight: [70, 71] } } })
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }))
    expect(screen.getByRole('tab', { name: 'Timeline' })).toHaveAttribute('aria-selected', 'true')
    const list = await screen.findByRole('list', { name: 'Your days, day by day' })
    expect(within(list).getByRole('button', { name: /^Yesterday, .*7,000 steps/ })).toBeInTheDocument()
    // The page that was last open is kept once the pages have come to rest.
    await waitFor(() => expect(localStorage.getItem('h2ai.home.view')).toBe('timeline'))

    fireEvent.click(within(list).getByRole('button', { name: /^Yesterday, .*7,000 steps/ }))
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('450 / 2,000 kcal')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Macronutrients' })).toHaveTextContent('20 / 125 g')
    expect(screen.queryByRole('button', { name: 'Add meal' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Weight' })).toHaveTextContent('70.0 kg')
    fireEvent.click(screen.getByRole('button', { name: 'Water log' }))
    expect(probe()).toMatch(/\|water$/)
    expect(screen.getByTestId('probe')).toHaveAttribute('data-props', JSON.stringify({ day: walk.current.days[0].date.getTime() }))
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.getByRole('region', { name: 'Weight' })).toHaveTextContent('71.0 kg')
    expect(screen.getByRole('button', { name: 'Add meal' })).toBeInTheDocument()
    await waitFor(() => expect(localStorage.getItem('h2ai.home.view')).toBe('overview'))

    // Left on the Timeline, Home opens on it the next time.
    first.unmount()
    localStorage.setItem('h2ai.home.view', 'timeline')
    mount()
    expect(screen.getByRole('tab', { name: 'Timeline' })).toHaveAttribute('aria-selected', 'true')
  })
})
