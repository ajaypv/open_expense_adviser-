// @vitest-environment jsdom
import '../../../../test/dom'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dayKey } from '../../../core/util'
import * as Food from '../../../data/food'
import type { AppData } from '../../../data/health'
import type { Insights, Trends } from '../../../data/insights'
import type { MetricResult } from '../../../data/types'
import type { Walking } from '../../../data/walking'
import { HomeTimeline } from './HomeTimeline'
import { colourOf, collectDays, timelineRows, verdictOf } from './timelineLogic'

// The timeline reads `useHealth().version` to know when to redraw; the real provider talks to Health Connect.
vi.mock('../../HealthProvider', () => ({ useHealth: () => ({ version: 0 }) }))

const walk = vi.hoisted(() => ({ current: null as Walking | null }))
vi.mock('../../../data/walking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../data/walking')>()
  return { ...actual, currentWalking: () => walk.current }
})

afterEach(() => {
  walk.current = null
  for (const e of [...Food.foodEntries()]) Food.removeFood(e.id)
})

const today = new Date(2026, 10, 6) // Fri 6 Nov 2026
const D = (m: number, d: number) => new Date(2026, m - 1, d)
const key = (m: number, d: number) => dayKey(D(m, d))

/*
 * The thirty days, Oct 8 to Nov 6, as a person could have had them (the goal is 8,000 steps, the sleep target 7h 30m):
 *   Nov 6  9,000 steps, slept 7h 30m                 -> everything met: on track
 *   Nov 5  4,000 steps, slept 3h 45m                 -> half of each: getting there
 *   Nov 4  a 600 kcal meal and nothing else          -> something recorded, nothing to judge it by
 *   Nov 3, Nov 2                                     -> nothing: folded into one line
 *   Nov 1  1,600 steps, slept 1h 30m                 -> a lighter day
 *   Oct 31                                           -> nothing, on its own between two days
 *   Oct 30 8,000 steps, 2 L of water, resting 58     -> on track
 *   Oct 29 to Oct 8                                  -> nothing: folded into one line
 */
const walking: Walking = {
  days: [
    { date: D(11, 5), steps: 4000 },
    { date: D(11, 1), steps: 1600 },
    { date: D(10, 30), steps: 8000 },
  ],
  hourly: [],
  loadedAt: 0,
}

function trends(): Trends {
  const days = Array.from({ length: 30 }, (_, i) => dayKey(new Date(2026, 10, 6 - (29 - i))))
  const set = (f: (k: string) => number | null) => days.map(f)
  return {
    days,
    sleep: set((k) => ({ [key(11, 6)]: 450, [key(11, 5)]: 225, [key(11, 1)]: 90 })[k] ?? null),
    resting: set((k) => (k === key(10, 30) ? 58 : null)),
    weight: set(() => null),
    hrv: set(() => null),
    breathing: set(() => null),
    spo2: set(() => null),
    restingLatest: null,
    restingBaseline: null,
  }
}

function data(): AppData {
  const steps: MetricResult = { id: 'steps', label: 'Steps', group: 'Activity', kind: 'sum', count: 1, daily: [], today: 9000 }
  return { now: today, days: 30, byId: new Map([['steps', steps]]), sleep: [], insights: { trends: trends() } as unknown as Insights } as unknown as AppData
}

/** What is logged by hand: a meal on Nov 4 and 2 L of water on Oct 30. */
function record() {
  walk.current = walking
  localStorage.setItem('h2ai.water', JSON.stringify({ [key(10, 30)]: 2000 }))
  Food.addFood({ at: new Date(2026, 10, 4, 12).getTime(), name: 'Dal rice', kcal: 600, protein: 20, carbs: 90, fat: 12, source: 'photo' })
}

function setup(over: { onPickDay?: (d: Date) => void } = {}) {
  record()
  const onPickDay = over.onPickDay ?? vi.fn()
  render(<HomeTimeline data={data()} today={today} onPickDay={onPickDay} />)
  return onPickDay
}

const row = (m: number, d: number) => document.querySelector(`li[data-day="${key(m, d)}"]`) as HTMLElement
const quiet = (m: number, d: number) => document.querySelector(`li[data-quiet="${key(m, d)}"]`) as HTMLElement
const dot = (li: HTMLElement) => li.querySelector('[data-dot]') as HTMLElement
const colour = (li: HTMLElement) => dot(li).getAttribute('style')!

describe('Home Timeline: the days', () => {
  it('has a card for each day with something in it, newest first, called Today and Yesterday', () => {
    setup()
    const days = [...document.querySelectorAll('li[data-day]')].map((r) => r.getAttribute('data-day'))
    expect(days).toEqual([key(11, 6), key(11, 5), key(11, 4), key(11, 1), key(10, 30)])
    const list = within(screen.getByRole('list', { name: 'Your days, day by day' }))
    expect(list.getByRole('button', { name: /^Today, on track, 9,000 steps, slept 7h 30m\. Open this day\.$/ })).toBeInTheDocument()
    expect(list.getByRole('button', { name: /^Yesterday, getting there, 4,000 steps, slept 3h 45m\. Open this day\.$/ })).toBeInTheDocument()
    expect(list.getByRole('button', { name: /^.+, 5 days ago, a lighter day, 1,600 steps, slept 1h 30m\. Open this day\.$/ })).toBeInTheDocument()
  })

  it('makes each dot the date of its day, weekday small over the number, a tick for a run of quiet days', () => {
    setup()
    const date = (li: HTMLElement) => li.querySelector('[data-date]')?.textContent
    expect(date(row(11, 6))).toBe('6')
    expect(date(row(11, 5))).toBe('5')
    expect(row(11, 6).querySelector('[data-weekday]')?.textContent).toBe(new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(today))
    expect(document.querySelectorAll('[data-dot]')).toHaveLength(8) // five days and three quiet lines
    expect(date(quiet(10, 31))).toBe('31') // a single quiet day keeps its date
    expect(quiet(11, 3).querySelector('[data-date]')).toBeNull() // a run gets a tick
    expect(quiet(11, 3).querySelector('[data-dot] svg')).toBeInTheDocument()
    const classes = [...document.querySelectorAll('[data-dot]')].map((d) => d.className)
    expect(new Set(classes).size).toBe(1)
  })

  it('rings each dot red, amber or green by how the day went, and says the same in words', () => {
    setup()
    expect(colour(row(11, 6))).toContain('var(--good-text) 100%') // everything met: green
    expect(colour(row(11, 5))).toContain('var(--good-text) 0%') // half: amber
    expect(colour(row(11, 1))).toContain('var(--warn-ui) 40%') // a fifth of it: still mostly red
    expect(colour(row(11, 1))).toContain('var(--critical)')
    expect(colour(row(11, 4))).toContain('var(--edge)') // nothing to judge by: neutral
    expect(colour(quiet(11, 3))).toContain('var(--edge)')

    const verdict = (li: HTMLElement) => li.querySelector('[data-verdict]')?.textContent
    expect(verdict(row(11, 6))).toBe('On track')
    expect(verdict(row(11, 5))).toBe('Getting there')
    expect(verdict(row(11, 1))).toBe('A lighter day')
    expect(verdict(row(11, 4))).toBeUndefined()
    // The legend runs red to green and is written out at both ends.
    const scaleBox = screen.getByTestId('day-scale').parentElement as HTMLElement
    expect(scaleBox).toHaveTextContent('A lighter day')
    expect(scaleBox).toHaveTextContent('On track')
    const scale = screen.getByTestId('day-scale').getAttribute('style')!
    expect(scale).toContain('var(--critical)')
    expect(scale).toContain('var(--good-text)')
  })

  it('writes every figure out beside its bar: steps, sleep, meals, water and resting heart rate', () => {
    setup()
    const today6 = within(row(11, 6))
    expect(today6.getByText('9,000')).toBeInTheDocument()
    expect(row(11, 6)).toHaveTextContent('of 8,000 · 100%')
    expect(row(11, 6)).toHaveTextContent('7h 30m')
    expect(row(11, 6)).toHaveTextContent('of 7h 30m · 100%')
    expect(row(11, 5)).toHaveTextContent('of 8,000 · 50%')
    expect(row(11, 5)).toHaveTextContent('3h 45m of 7h 30m · 50%')
    expect(row(11, 4)).toHaveTextContent('Meals600 kcal of 2,000')
    expect(row(10, 30)).toHaveTextContent('Water2.0 L of 2.0 L')
    expect(row(10, 30)).toHaveTextContent('Resting heart rate58 bpm')
    // A day does not claim figures it has no reading for.
    expect(row(11, 4)).not.toHaveTextContent('Steps')
    expect(row(11, 4)).not.toHaveTextContent('Sleep')
    // The bars are drawn as long as the share of the goal.
    const bar = (li: HTMLElement, name: string) => (li.querySelector(`[data-measure="${name}"] .ai-bar-right`) as HTMLElement).style.width
    expect(bar(row(11, 6), 'Steps')).toBe('100%')
    expect(bar(row(11, 5), 'Steps')).toBe('50%')
    expect(bar(row(11, 4), 'Meals')).toBe('30%')
  })

  it('folds days with nothing recorded into one line, a day or a run', () => {
    setup()
    expect(quiet(10, 31).querySelector('p')).toHaveTextContent(/^Nothing recorded on .+$/)
    expect(quiet(11, 3).querySelector('p')).toHaveTextContent(/^2 days with nothing recorded, .+ to .+$/)
    expect(quiet(10, 29).querySelector('p')).toHaveTextContent(/^22 days with nothing recorded, .+ to .+$/)
    // One line for the whole run, not a row for each day.
    expect(document.querySelectorAll('[data-quiet]')).toHaveLength(3)
    expect(document.querySelector(`li[data-day="${key(11, 2)}"]`)).toBeNull()
  })

  it('has a heading where the month changes, with the month\'s average steps', () => {
    setup()
    const headings = within(screen.getByRole('list', { name: 'Your days, day by day' })).getAllByRole('heading', { level: 3 })
    expect(headings.map((h) => h.textContent)).toEqual(['November', 'October'])
    const items = headings.map((h) => h.closest('li') as HTMLElement)
    expect(items[0]).toHaveTextContent('Average 4,867 steps') // (9,000 + 4,000 + 1,600) / 3
    expect(items[1]).toHaveTextContent('Average 8,000 steps')
  })

  it('joins the dots with a river that takes the colour of one day into the next', () => {
    setup()
    const segs = document.querySelectorAll('[data-seg]')
    expect(segs.length).toBeGreaterThan(5)
    const first = row(11, 6).querySelector('[data-seg]') as HTMLElement
    expect(first.getAttribute('style')).toContain('--from: color-mix(in oklab, var(--good-text) 100%, var(--warn-ui))')
    expect(first.getAttribute('style')).toContain('--to: color-mix(in oklab, var(--good-text) 0%, var(--warn-ui))')
    // Scrolling lights the dots, as on the Money Timeline: the hook marks each dot and each stretch.
    expect(dot(row(11, 6)).getAttribute('data-lit')).not.toBeNull()
  })

  it('opens the day on Overview when its card is tapped', () => {
    const onPickDay = setup()
    fireEvent.click(screen.getByRole('button', { name: /^Yesterday,/ }))
    expect(onPickDay).toHaveBeenCalledTimes(1)
    expect(dayKey((onPickDay as ReturnType<typeof vi.fn>).mock.calls[0][0] as Date)).toBe(key(11, 5))
    fireEvent.click(screen.getByRole('button', { name: /^Today,/ }))
    expect(dayKey((onPickDay as ReturnType<typeof vi.fn>).mock.calls[1][0] as Date)).toBe(key(11, 6))
  })

  it('offers earlier days only when meals or water go back further, thirty at a time', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'Show earlier days' })).toBeNull()
  })
})

describe('Home Timeline: earlier days', () => {
  it('shows thirty more days each press of the button, until the first meal', () => {
    walk.current = walking
    Food.addFood({ at: new Date(2026, 7, 20, 12).getTime(), name: 'Poha', kcal: 300, protein: 8, carbs: 50, fat: 6, source: 'search' }) // 20 Aug: 78 days back
    render(<HomeTimeline data={data()} today={today} onPickDay={vi.fn()} />)
    expect(document.querySelector(`li[data-day="${dayKey(new Date(2026, 7, 20))}"]`)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show earlier days' }))
    // 60 days now: back to 8 Sep, so September has its heading and August is still out of reach.
    const names = () => within(screen.getByRole('list', { name: 'Your days, day by day' })).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(names()).toEqual(['November', 'October', 'September'])
    expect(screen.getByRole('button', { name: 'Show earlier days' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show earlier days' }))
    expect(names()).toEqual(['November', 'October', 'September', 'August'])
    expect(document.querySelector(`li[data-day="${dayKey(new Date(2026, 7, 20))}"]`)).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Show earlier days' })).toBeNull()
  })

  it('says so when nothing at all is recorded', () => {
    render(<HomeTimeline data={{ ...data(), byId: new Map(), insights: null } as unknown as AppData} today={today} onPickDay={vi.fn()} />)
    expect(screen.getByText(/^Nothing to show yet\./)).toBeInTheDocument()
    expect(document.querySelectorAll('[data-dot]')).toHaveLength(0)
  })
})

describe('the Timeline rules', () => {
  it('colours a score red to amber below half and amber to green above, grey with no score', () => {
    expect(colourOf(null)).toBe('var(--edge)')
    expect(colourOf(0)).toBe('color-mix(in oklab, var(--warn-ui) 0%, var(--critical))')
    expect(colourOf(0.25)).toBe('color-mix(in oklab, var(--warn-ui) 50%, var(--critical))')
    expect(colourOf(0.5)).toBe('color-mix(in oklab, var(--good-text) 0%, var(--warn-ui))')
    expect(colourOf(1)).toBe('color-mix(in oklab, var(--good-text) 100%, var(--warn-ui))')
  })

  it('has a word for each stretch of the scale', () => {
    expect([0.2, 0.5, 0.79, 0.8, 1].map(verdictOf)).toEqual(['A lighter day', 'Getting there', 'Getting there', 'On track', 'On track'])
    expect(verdictOf(null)).toBeNull()
  })

  it('scores a day by the average of steps and sleep against their targets, each at most one', () => {
    record()
    const days = collectDays(data(), today, 30, 8000)
    const by = (m: number, d: number) => days.find((x) => x.key === key(m, d))!
    expect(by(11, 6).score).toBe(1)
    expect(by(11, 5).score).toBe(0.5)
    expect(by(11, 1).score).toBeCloseTo(0.2, 5)
    expect(by(11, 4).score).toBeNull()
    expect(days).toHaveLength(30)
    // A different goal changes the score: 4,000 steps is the whole of a 4,000 goal.
    expect(collectDays(data(), today, 30, 4000).find((x) => x.key === key(11, 5))!.score).toBe(0.75)
  })

  it('counts a day as quiet only when there are no steps, sleep, meals, water or resting rate', () => {
    record()
    const days = collectDays(data(), today, 30, 8000)
    const quietKeys = days.filter((x) => x.quiet).map((x) => x.key)
    expect(quietKeys).toContain(key(11, 3))
    expect(quietKeys).not.toContain(key(11, 4)) // a meal
    expect(quietKeys).not.toContain(key(10, 30)) // water and a resting rate
    const rows = timelineRows(days)
    expect(rows.filter((r) => r.kind === 'quiet').map((r) => (r.kind === 'quiet' ? r.count : 0))).toEqual([2, 1, 22])
  })
})
