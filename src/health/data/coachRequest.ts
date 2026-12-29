import { useSyncExternalStore } from 'react'

/**
 * What the Coach page is asked to do when something elsewhere in Health says "talk to the coach": open the camera for a meal, choose a report, send a
 * question, or just be ready to type. The page takes it once it is on screen (see CoachChat) and clears it. Anything that used to open the chat as a
 * sheet (Food's Add and Photo, the Scan button, an ask on Home) goes through here instead, so there is one place to talk to the coach.
 */
export interface CoachRequest {
  start: 'type' | 'meal' | 'doc' | 'scan'
  question: string
  /** A new number for each request, so the same one is never carried out twice. */
  n: number
}

let current: CoachRequest | null = null
let counter = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function postCoachRequest(props: { start?: unknown; question?: unknown } = {}) {
  current = { start: props.start === 'meal' || props.start === 'doc' || props.start === 'scan' ? props.start : 'type', question: typeof props.question === 'string' ? props.question : '', n: ++counter }
  emit()
}
export function clearCoachRequest() {
  if (current === null) return
  current = null
  emit()
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const useCoachRequest = (): CoachRequest | null => useSyncExternalStore(subscribe, () => current, () => null)
