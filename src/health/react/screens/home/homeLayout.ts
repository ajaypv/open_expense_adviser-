/**
 * Which sections show on Home under the day strip, and in what order. Two lists, "On Home" and "Not on Home", saved as soon as something
 * changes (`h2ai.home.layout`, as the old app). The day strip itself always stays at the top.
 */
import { useSyncExternalStore } from 'react'

// Each thing is on Home once. The daily check-in is on the Next page; heart, sleep and activity detail is in their own tabs; the folded "More details" is gone.
export type HomeKey = 'rings' | 'pager' | 'tonightSleep' | 'quick' | 'stress' | 'strainRecovery' | 'weight' | 'sleepPerf' | 'week' | 'vitality' | 'body'

export const HOME_PARTS: { key: HomeKey; label: string; sub: string }[] = [
  { key: 'rings', label: 'Today', sub: 'Daily scores and vitals' },
  { key: 'pager', label: 'Food and water', sub: 'Nutrition, meals and hydration' },
  { key: 'tonightSleep', label: "Tonight's sleep", sub: 'Recommended bedtime and wake target' },
  { key: 'quick', label: 'My day', sub: 'Sleep, workouts and walk tracker' },
  { key: 'stress', label: 'Stress & movement', sub: 'Hourly stress curve, zone bars and steps' },
  { key: 'strainRecovery', label: 'Strain & recovery', sub: '7-day dual trend chart' },
  { key: 'weight', label: 'Weight', sub: 'Latest weight, trend and quick log' },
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
const isKey = (k: unknown): k is HomeKey => ALL.includes(k as HomeKey)

/** Preserve saved positions, inserting new sections after their default predecessor. */
export function readLayout(): HomeLayout {
  try {
    const o = JSON.parse(localStorage.getItem(HOME_LAYOUT_KEY) ?? 'null') as Partial<HomeLayout> | null
    const order = (o?.order ?? []).filter(isKey).filter((k, i, a) => a.indexOf(k) === i)
    for (const [i, k] of ALL.entries()) {
      if (order.includes(k)) continue
      const prev = i ? order.indexOf(ALL[i - 1]) : -1
      order.splice(prev + 1, 0, k)
    }
    return { order, hidden: (o?.hidden ?? []).filter(isKey) }
  } catch {
    return { order: [...ALL], hidden: [] }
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

export const resetLayout = () => saveLayout({ order: [...ALL], hidden: [] })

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
