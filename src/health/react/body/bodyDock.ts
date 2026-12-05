/**
 * Whether the body preview at the top of Home is open or minimised to a thumbnail beside Refresh. It opens when the app does, shows its
 * pointers for a few seconds (or until the page is scrolled), and then minimises by itself, once. After that it is only the person who
 * opens and closes it: a tap on the thumbnail opens it, the minimise button on the card closes it. The opening show is once a day: the first
 * time the app is opened on a day (remembered on this phone), not every time it is opened. Later on that day it starts as the thumbnail.
 */
import { useSyncExternalStore } from 'react'

/** How long the preview stays open on its own, once the tour has finished, before it minimises: long enough to read the story. */
export const AUTO_MINIMISE_MS = 6000

const DAY_KEY = 'h2ai.bodyintro.day'
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const seenToday = () => {
  try {
    return localStorage.getItem(DAY_KEY) === today()
  } catch {
    return false
  }
}
const rememberToday = () => {
  try {
    localStorage.setItem(DAY_KEY, today())
  } catch {
    /* storage blocked: the show is then once for each time the app opens */
  }
}
/** The show was already given today: start minimised, with no tour, as if it had been seen. */
const already = seenToday()

let open = !already
/** True once the tour has played (or been skipped) in this run: it plays by itself the first time only, and after that on request. */
let toured = already
/** True once the automatic minimise has happened, or the person has opened or closed it themselves: it never closes by itself again. */
let settled = already
const listeners = new Set<() => void>()
const emit = () => {
  for (const fn of listeners) fn()
}
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Whether the preview is open; the screen is drawn again when it changes. */
export const useBodyDock = (): boolean => useSyncExternalStore(subscribe, () => open)

export const bodyDock = {
  get open() {
    return open
  },
  get settled() {
    return settled
  },
  get toured() {
    return toured
  },
  /** The tour has been seen (to the end, or skipped): it will not start by itself again. */
  markToured() {
    toured = true
    rememberToday()
  },
  /** The show has started: it is today's, so opening the app again later today starts minimised. */
  markShown() {
    rememberToday()
  },
  /** The person opens or closes it. From then on it stays as they left it. */
  setOpen(next: boolean) {
    settled = true
    if (open === next) return
    open = next
    emit()
  },
  /** The preview has been open long enough (or the page was scrolled): minimise it, if the person has not already decided. */
  autoMinimise() {
    if (settled) return
    settled = true
    rememberToday()
    open = false
    emit()
  },
}
