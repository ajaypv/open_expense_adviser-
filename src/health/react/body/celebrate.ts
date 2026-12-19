/**
 * A small centred card for a milestone (a run of days logging meals, the step goal reached). `celebrate(milestone)` can be called from
 * anywhere, a component's effect or plain code: it draws its own card (see Celebration.tsx) and takes it away again.
 */
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { markSeen } from '../../data/milestones'
import type { Milestone } from '../../data/milestones'
import { Celebration } from './Celebration'

/** Shows the milestone. Returns false when something else is open, so the caller can try again a little later. */
export function celebrate(m: Milestone): boolean {
  if (typeof document === 'undefined' || document.querySelector('dialog[open]')) return false
  markSeen(m.keys)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  let done = false
  const finish = () => {
    if (done) return
    done = true
    // Unmounting inside the event that caused it is not allowed, so it waits a moment.
    queueMicrotask(() => {
      root.unmount()
      host.remove()
    })
  }
  root.render(createElement(Celebration, { milestone: m, onDone: finish }))
  return true
}
