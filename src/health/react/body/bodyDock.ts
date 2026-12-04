/**
 * Whether the body preview at the top of Home is open or minimised to a thumbnail beside Refresh. It opens when the app does, shows its
 * pointers for a few seconds (or until the page is scrolled), and then minimises by itself, once. After that it is only the person who
 * opens and closes it: a tap on the thumbnail opens it, the minimise button on the card closes it. Kept while the app is open.
 */
import { useSyncExternalStore } from 'react'

/** How long the preview stays open on its own, once the tour has finished, before it minimises: long enough to read the story. */
export const AUTO_MINIMISE_MS = 6000

let open = true
/** True once the tour has played (or been skipped) in this run: it plays by itself the first time only, and after that on request. */
let toured = false
/** True once the automatic minimise has happened, or the person has opened or closed it themselves: it never closes by itself again. */
let settled = false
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
    open = false
    emit()
  },
}
