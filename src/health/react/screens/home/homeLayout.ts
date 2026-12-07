/**
 * Which sections show on Home under the day strip, and in what order. Two lists, "On Home" and "Not on Home", saved as soon as something
 * changes (`h2ai.home.layout`, as the old app). The day strip itself always stays at the top.
 */
import { useSyncExternalStore } from 'react'

// Each thing is on Home once. The daily check-in is on the Next page; heart, sleep and activity detail is in their own tabs; the folded "More details" is gone.
export type HomeKey = 'rings' | 'today' | 'week' | 'quick' | 'upnext' | 'vitality' | 'pager' | 'weight' | 'body'

export const HOME_PARTS: { key: HomeKey; label: string; sub: string }[] = [
  { key: 'rings', label: 'Sleep, recovery and activity rings', sub: 'Three rings that open each section' },
  { key: 'today', label: 'Today rings', sub: 'Steps, water and sleep against their goals, with your step streak' },
  { key: 'week', label: 'This week', sub: 'Your daily average, how it compares with last week, and a bar for each day' },
  { key: 'quick', label: 'Quick actions', sub: 'Walk, add water, log a meal or wind down in one tap' },
  { key: 'upnext', label: 'Up next', sub: 'The next few things in your day, on a dotted timeline' },
  { key: 'vitality', label: 'Overall score and body age', sub: 'A glowing ball with your score, and an estimate of your body age' },
  { key: 'pager', label: 'Food and water', sub: 'Calories, protein, carbs and fat, and a glass of water' },
  { key: 'weight', label: 'Weight', sub: 'Log your weight, and see the progress to a goal' },
  { key: 'body', label: '3D body', sub: 'A preview at the very top, then a thumbnail beside the tabs' },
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
    // A section added since the layout was saved goes right after the one before it in the list (the end, if that one is not there either).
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
