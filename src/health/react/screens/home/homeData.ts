/**
 * What Home knows about the day it is showing, and the small readings the rest of the app borrows from the old `homePager`:
 * the meals of a day, the steps of a day, the run of days with meals logged.
 *
 * Which day and which of the three day pages is open is kept while the app is open (so coming back to Home does not jump to today),
 * as a tiny store with a hook. The Overview or Timeline choice is kept on the phone, as the old app did (`h2ai.home.view`).
 */
import { useSyncExternalStore } from 'react'
import { DAY, dayKey, prefersReducedMotion, startOfDay } from '../../../core/util'
import * as Food from '../../../data/food'
import type { AppData } from '../../../data/health'
import type { RegionId } from '../../../data/nutrients'
import { currentWalking } from '../../../data/walking'
import { bodyUi } from '../../body/bodyState'

// ---------- the day and the page ----------

export interface HomeUi {
  /** The day the screen is showing, at midnight. */
  day: Date
  /** Which of the three pages (calories, body, movement) is open. */
  page: number
}

let state: HomeUi = { day: startOfDay(new Date()), page: 0 }
const listeners = new Set<() => void>()
const set = (next: Partial<HomeUi>) => {
  state = { ...state, ...next }
  for (const fn of listeners) fn()
}
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** The day and page Home is on. Draws again when either changes. */
export const useHomeUi = (): HomeUi => useSyncExternalStore(subscribe, () => state)

/** For code that is not a component (and for tests). */
export const homeUi = {
  get day() {
    return state.day
  },
  get page() {
    return state.page
  },
  selectDay: (day: Date) => set({ day: startOfDay(day) }),
  setPage: (page: number) => {
    if (page !== state.page) set({ page })
  },
  /** Back to today, page one (tests, and a new session). */
  reset: () => set({ day: startOfDay(new Date()), page: 0 }),
}

// ---------- Overview or Timeline ----------

export type { HomeView } from '../../../../ui/HomePager'
import type { HomeView } from '../../../../ui/HomePager'
const VIEW_KEY = 'h2ai.home.view'

export function savedHomeView(): HomeView {
  try {
    const v = localStorage.getItem(VIEW_KEY)
    return v === 'timeline' || v === 'next' ? v : 'overview'
  } catch {
    return 'overview'
  }
}

export function saveHomeView(view: HomeView) {
  try {
    localStorage.setItem(VIEW_KEY, view)
  } catch {
    /* storage blocked */
  }
}

// ---------- readings ----------

/** The meals logged on `day`, oldest first. */
export const mealsOf = (day: Date) => {
  const from = startOfDay(day).getTime()
  return Food.inRange(from, from + DAY - 1)
}

/** How many days in a row, ending today (or yesterday, when today has nothing yet), have a meal logged. */
export function streak(today = new Date()): number {
  const has = (x: Date) => mealsOf(x).length > 0
  const d = startOfDay(today)
  if (!has(d)) d.setDate(d.getDate() - 1)
  let n = 0
  while (n < 365 && has(d)) {
    n += 1
    d.setDate(d.getDate() - 1)
  }
  return n
}

/** Recorded daily steps, including the live total today. Missing days stay null, not an implicit zero. */
export function stepsOn(d: AppData, day: Date, today = new Date()): number | null {
  const key = dayKey(day)
  const metric = d.byId.get('steps')
  const recorded = currentWalking()?.days.find((x) => dayKey(x.date) === key)?.steps
    ?? metric?.daily?.find((x) => x.date === key)?.value ?? null
  if (key === dayKey(today) && metric?.today !== undefined && (metric.today > 0 || recorded !== null)) {
    return Math.max(metric.today, recorded ?? 0)
  }
  return recorded
}

/** Picks a part of the body and brings the body card into view (a chip in the AI summary was tapped). */
export function showBodyPart(id: RegionId) {
  bodyUi.select(id)
  document.querySelector('[data-home-hero]')?.scrollIntoView?.({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}
