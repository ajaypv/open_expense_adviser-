// @vitest-environment jsdom
import '../../../../test/dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DAY, dayKey, startOfDay } from '../../../core/util'
import * as Food from '../../../data/food'
import type { AppData } from '../../../data/health'
import type { MetricResult } from '../../../data/types'
import type { Walking } from '../../../data/walking'
import { HOME_LAYOUT_KEY, HOME_PARTS, homeOrder, readLayout, resetLayout, saveLayout } from './homeLayout'
import { homeUi, mealsOf, savedHomeView, saveHomeView, stepsOn, streak } from './homeData'

const walk = vi.hoisted(() => ({ current: null as Walking | null }))
vi.mock('../../../data/walking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../data/walking')>()
  return { ...actual, currentWalking: () => walk.current }
})

afterEach(() => {
  walk.current = null
  for (const e of [...Food.foodEntries()]) Food.removeFood(e.id)
  homeUi.reset()
})

const noon = (daysAgo: number) => startOfDay(new Date()).getTime() - daysAgo * DAY + 12 * 3_600_000
const meal = (daysAgo: number, name = 'Oats') => Food.addFood({ at: noon(daysAgo), name, kcal: 300, protein: 10, carbs: 40, fat: 5, source: 'search' })
const steps = (today: number | null): MetricResult => ({ id: 'steps', label: 'Steps', group: 'Activity', kind: 'sum', count: 1, daily: [], ...(today === null ? {} : { today }) })
const data = (today: number | null): AppData => ({ byId: new Map([['steps', steps(today)]]) }) as unknown as AppData

describe('the day Home is showing', () => {
  it('starts on today, page one, and keeps the day and page it is given', () => {
    expect(dayKey(homeUi.day)).toBe(dayKey(new Date()))
    expect(homeUi.page).toBe(0)
    homeUi.selectDay(new Date(noon(2)))
    homeUi.setPage(2)
    expect(dayKey(homeUi.day)).toBe(dayKey(new Date(noon(2))))
    expect(homeUi.day.getHours()).toBe(0)
    expect(homeUi.page).toBe(2)
  })
})

describe('mealsOf and streak', () => {
  it('lists only the meals of that day', () => {
    meal(0, 'Today')
    meal(1, 'Yesterday')
    expect(mealsOf(new Date()).map((m) => m.name)).toEqual(['Today'])
    expect(mealsOf(new Date(noon(1))).map((m) => m.name)).toEqual(['Yesterday'])
  })

  it('counts the days in a row with a meal, and holds on to yesterday\'s run while today is still empty', () => {
    expect(streak()).toBe(0)
    meal(1)
    meal(2)
    meal(3)
    expect(streak()).toBe(3)
    meal(0)
    expect(streak()).toBe(4)
    meal(5) // a gap on day 4 ends the run
    expect(streak()).toBe(4)
  })
})

describe('stepsOn', () => {
  const walking = (n: number): Walking => ({ days: [{ date: new Date(noon(1)), steps: n }, { date: new Date(noon(0)), steps: 111 }], hourly: [], loadedAt: 0 })

  it('reads today from the live total and falls back to the walking list', () => {
    walk.current = walking(5200)
    expect(stepsOn(data(7000), new Date())).toBe(7000)
    expect(stepsOn(data(null), new Date())).toBe(111)
  })

  it('reads an earlier day from the walking list, and says null when there is nothing', () => {
    walk.current = walking(5200)
    expect(stepsOn(data(7000), new Date(noon(1)))).toBe(5200)
    expect(stepsOn(data(7000), new Date(noon(9)))).toBeNull()
    walk.current = null
    expect(stepsOn(data(7000), new Date(noon(1)))).toBeNull()
  })

  it('distinguishes an implicit empty total from a recorded zero', () => {
    const d = data(0)
    expect(stepsOn(d, new Date())).toBeNull()
    d.byId.set('steps', { ...steps(0), daily: [{ date: dayKey(new Date()), value: 0 }] })
    expect(stepsOn(d, new Date())).toBe(0)
  })

  it('uses recorded metric history when the walking list has no reading', () => {
    const yesterday = new Date(noon(1))
    const d = data(7000)
    d.byId.set('steps', { ...steps(7000), daily: [{ date: dayKey(yesterday), value: 5200 }] })
    expect(stepsOn(d, yesterday)).toBe(5200)
  })

  it('does not lower an available walking total to an empty live total', () => {
    walk.current = walking(5200)
    expect(stepsOn(data(0), new Date())).toBe(111)
  })
})

describe('Overview or Timeline', () => {
  it('opens on the Overview and remembers the Timeline', () => {
    expect(savedHomeView()).toBe('overview')
    saveHomeView('timeline')
    expect(localStorage.getItem('h2ai.home.view')).toBe('timeline')
    expect(savedHomeView()).toBe('timeline')
    saveHomeView('overview')
    expect(savedHomeView()).toBe('overview')
  })
})

describe('Customise Home storage', () => {
  const keys = HOME_PARTS.map((p) => p.key)

  it('shows every section in the default order until it is changed', () => {
    expect(homeOrder()).toEqual(keys)
  })

  it('keeps an order and the hidden sections, and drops the hidden ones from the order shown', () => {
    saveLayout({ order: ['vitality', 'body', 'weight', 'pager', 'rings', 'quick', 'week'], hidden: ['body', 'quick'] })
    expect(homeOrder()).toEqual(['vitality', 'weight', 'pager', 'rings', 'week'])
    resetLayout()
    expect(homeOrder()).toEqual(keys)
  })

  it('drops unknown names and repeats, inserting new sections after their default predecessor', () => {
    localStorage.setItem(HOME_LAYOUT_KEY, JSON.stringify({ order: ['body', 'nonsense', 'body', 'rings'], hidden: ['nonsense', 'weight', 'meals'] }))
    const l = readLayout()
    expect(l.order).toEqual(['body', 'rings', 'pager', 'quick', 'weight', 'week', 'vitality'])
    // 'meals' was a section once and is dropped like any name that is not one now
    expect(l.hidden).toEqual(['weight'])
  })

  it('falls back to the default when what is saved cannot be read', () => {
    localStorage.setItem(HOME_LAYOUT_KEY, '{not json')
    expect(readLayout()).toEqual({ order: keys, hidden: [] })
  })
})
