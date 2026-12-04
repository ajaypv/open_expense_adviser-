/**
 * Which sections show on Home under the day strip, and in what order. Two lists, "On Home" and "Not on Home", saved as soon as something
 * changes (`h2ai.home.layout`, as the old app). The day strip itself always stays at the top.
 */
import { useSyncExternalStore } from 'react'

export type HomeKey = 'rings' | 'pager' | 'brief' | 'checkin' | 'meals' | 'body' | 'more'

export const HOME_PARTS: { key: HomeKey; label: string; sub: string }[] = [
  { key: 'rings', label: 'Sleep, recovery and activity rings', sub: 'Three rings that open each section' },
  { key: 'pager', label: 'Calories, body and movement cards', sub: 'Swipe between three pages' },
  { key: 'brief', label: 'Your day in one line', sub: 'The AI read of today' },
  { key: 'checkin', label: 'Daily check-in', sub: 'Three yes or no questions' },
  { key: 'meals', label: 'Recently logged', sub: 'Meals you added' },
  { key: 'body', label: '3D body', sub: 'A preview at the very top, then a thumbnail beside Refresh' },
  { key: 'more', label: 'More details', sub: 'Highlights and 30-day trends' },
]

export const HOME_LAYOUT_KEY = 'h2ai.home.layout'

export interface HomeLayout {
  order: HomeKey[]
  hidden: HomeKey[]
}

const ALL = HOME_PARTS.map((p) => p.key)
const isKey = (k: unknown): k is HomeKey => ALL.includes(k as HomeKey)

/** What is saved, repaired: unknown names dropped, and any section added since then put at the end. */
export function readLayout(): HomeLayout {
  try {
    const o = JSON.parse(localStorage.getItem(HOME_LAYOUT_KEY) ?? 'null') as Partial<HomeLayout> | null
    const order = (o?.order ?? []).filter(isKey).filter((k, i, a) => a.indexOf(k) === i)
    for (const k of ALL) if (!order.includes(k)) order.push(k)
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
