/**
 * Which sections show on Home under the day strip, and in what order. Two lists, "On Home" and "Not on Home", saved as soon as something
 * changes (`h2ai.home.layout`, as the old app). The day strip itself always stays at the top.
 */
import { useSyncExternalStore } from 'react'

// Each thing is on Home once. The daily check-in is on the Next page; heart, sleep and activity detail is in their own tabs; the folded "More details" is gone.
export type HomeKey = 'rings' | 'monitors' | 'quick' | 'tonightSleep' | 'journal' | 'pager' | 'todayMeals' | 'screenTime' | 'weight' | 'bodyComp' | 'liveVitals' | 'labsSummary' | 'stress' | 'strainRecovery' | 'sleepPerf' | 'week' | 'vitality' | 'body'

export const HOME_PARTS: { key: HomeKey; label: string; sub: string }[] = [
  { key: 'rings', label: 'Today', sub: 'Sleep, recovery and strain scores' },
  { key: 'monitors', label: 'Monitors', sub: 'Health monitor and stress monitor' },
  { key: 'quick', label: 'My day', sub: 'Daily outlook, sleep, workouts and walk tracker' },
  { key: 'tonightSleep', label: "Tonight's sleep", sub: 'Recommended bedtime, wake target and alarm' },
  { key: 'journal', label: 'My journal', sub: '7-day check-in streak and behavior insights' },
  { key: 'pager', label: 'Food and water', sub: 'Nutrition, macros and hydration' },
  { key: 'todayMeals', label: "Today's meals", sub: 'Logged meals with slot filters' },
  { key: 'screenTime', label: 'Screen balance', sub: 'Suggested app limits and focus tips' },
  { key: 'weight', label: 'Weight', sub: 'Latest weight, trend and quick log' },
  { key: 'bodyComp', label: 'Body composition', sub: 'Fat, visceral, muscle and water snapshot' },
  { key: 'liveVitals', label: 'Live vitals', sub: 'HR, RHR, HRV and SpO₂ snapshot' },
  { key: 'labsSummary', label: 'Labs', sub: 'Checkup panel ring and flagged markers' },
  { key: 'stress', label: 'Stress & movement', sub: 'Hourly stress curve, zone bars and steps' },
  { key: 'strainRecovery', label: 'Strain & recovery', sub: '7-day dual trend chart' },
  { key: 'sleepPerf', label: 'Sleep performance', sub: '7-day sleep bars and average' },
  { key: 'week', label: 'Weekly trends', sub: 'Steps, heart and breathing' },
  { key: 'vitality', label: 'Score & body age', sub: 'Estimates and fitness tests' },
  { key: 'body', label: '3D body', sub: 'The body explorer in your dashboard, with a thumbnail beside the tabs' },
]

export const HOME_LAYOUT_KEY = 'h2ai.home.layout'

export interface HomeLayout {
  order: HomeKey[]
  hidden: HomeKey[]
}

const ALL = HOME_PARTS.map((p) => p.key)
const DEFAULT_HIDDEN: HomeKey[] = ['tonightSleep', 'journal', 'todayMeals', 'week', 'strainRecovery', 'stress', 'vitality']
const isKey = (k: unknown): k is HomeKey => ALL.includes(k as HomeKey)

/** Preserve saved positions, inserting new sections after their default predecessor. */
export function readLayout(): HomeLayout {
  try {
    const raw = localStorage.getItem(HOME_LAYOUT_KEY)
    if (!raw) return { order: [...ALL], hidden: [...DEFAULT_HIDDEN] }
    const o = JSON.parse(raw) as Partial<HomeLayout> | null
    const order = (o?.order ?? []).filter(isKey).filter((k, i, a) => a.indexOf(k) === i)
    for (const [i, k] of ALL.entries()) {
      if (order.includes(k)) continue
      const prev = i ? order.indexOf(ALL[i - 1]) : -1
      order.splice(prev + 1, 0, k)
    }
    return { order, hidden: (o?.hidden ?? []).filter(isKey) }
  } catch {
    return { order: [...ALL], hidden: [...DEFAULT_HIDDEN] }
  }
}

// A snapshot that only changes when the layout does, so a screen reading it is drawn again when it is edited and not otherwise.
let snapshot: { raw: string | null; layout: HomeLayout } | null = null
const listeners = new Set<() => void>()

function current(): HomeLayout {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(HOME_LAYOUT_KEY)
  } catch {
    /* blocked */
  }
  if (!snapshot || snapshot.raw !== raw) snapshot = { raw, layout: readLayout() }
  return snapshot.layout
}

export function saveLayout(l: HomeLayout) {
  try {
    localStorage.setItem(HOME_LAYOUT_KEY, JSON.stringify(l))
  } catch {
    /* blocked */
  }
  for (const fn of listeners) fn()
}

export const resetLayout = () => saveLayout({ order: [...ALL], hidden: [...DEFAULT_HIDDEN] })

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** The layout, drawn again when it is edited. */
export const useHomeLayout = (): HomeLayout => useSyncExternalStore(subscribe, current)

/** The sections to show, in order. */
export function homeOrder(l: HomeLayout = readLayout()): HomeKey[] {
  return l.order.filter((k) => !l.hidden.includes(k))
}
