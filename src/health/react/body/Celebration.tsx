/** The small centred card for a milestone. Tap anywhere or the button to dismiss; it also closes itself after eight seconds. Shown by `celebrate()`. */
import { useEffect, useRef } from 'react'
import { haptics } from '../../core/haptics'
import type { Milestone } from '../../data/milestones'
import { HealthIcon } from '../../ui/HealthIcon'
import './body.css'

const CELEBRATE_MS = 8000

export function Celebration({ milestone, onDone }: { milestone: Milestone; onDone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
    haptics.success()
    const timer = window.setTimeout(onDone, CELEBRATE_MS)
    return () => window.clearTimeout(timer)
  }, [onDone])

  return (
    <dialog
      ref={dialog}
      aria-labelledby="celebrate-title"
      onClose={onDone}
      onClick={onDone}
      className="m-auto w-[min(20rem,calc(100%-2.5rem))] rounded-3xl bg-surface p-6 text-center text-ink shadow-[0_0_0_1px_var(--ring)] backdrop:bg-[var(--scrim)]"
    >
      <div className="cel-ring mx-auto flex size-16 items-center justify-center rounded-full bg-surface-2 text-ink">
        <HealthIcon name={milestone.icon} size={30} />
      </div>
      <h2 id="celebrate-title" className="mt-3 text-xl font-semibold">
        {milestone.title}
      </h2>
      <p className="mt-1 text-ink-2">{milestone.sub}</p>
      <button type="button" onClick={onDone} className="mt-4 min-h-11 rounded-full bg-btn px-6 font-semibold text-btn-ink active:opacity-80">
        Nice
      </button>
    </dialog>
  )
}

