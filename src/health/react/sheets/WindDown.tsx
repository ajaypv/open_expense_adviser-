import { useEffect, useState } from 'react'
import { RiCheckboxCircleFill, RiCheckboxBlankCircleLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'

const steps = [
  'Put screens away',
  'Dim the lights',
  'Write tomorrow’s tasks',
  'Read or do something relaxing',
]
const clock = (ms: number) => {
  const total = Math.ceil(Math.max(0, ms) / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

export function WindDown() {
  const [checked, setChecked] = useState<string[]>([])
  const [until, setUntil] = useState<number | null>(null)
  const [pulseUntil, setPulseUntil] = useState<number | null>(null)
  const [routineDone, setRoutineDone] = useState(false)
  const [pulseDone, setPulseDone] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (until === null && pulseUntil === null) return
    const tick = () => {
      const current = Date.now()
      setNow(current)
      if (until !== null && current >= until) { setUntil(null); setRoutineDone(true) }
      if (pulseUntil !== null && current >= pulseUntil) { setPulseUntil(null); setPulseDone(true) }
    }
    const id = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [until, pulseUntil])
  const start = (kind: 'routine' | 'pulse') => {
    const current = Date.now()
    setNow(current)
    if (kind === 'routine') { setRoutineDone(false); setUntil(current + 60 * 60_000) }
    else { setPulseDone(false); setPulseUntil(current + 60_000) }
  }
  return (
    <section aria-label="Wind-down routine" className="flex flex-col gap-4 rounded-3xl border border-border-button-default bg-background-primary-default p-4">
      <div className="flex flex-col gap-2 text-center">
        {until !== null && <span role="timer" aria-label="Wind-down time remaining" className="text-title-1-semibold text-text-primary tabular-nums">{clock(until - now)}</span>}
        <Button variant={until === null ? 'primary' : 'secondary'} onClick={() => until === null ? start('routine') : setUntil(null)} className="h-auto min-h-12 rounded-xl whitespace-normal px-3 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">{until === null ? 'Start 60-minute timer' : 'Stop wind-down timer'}</Button>
        {routineDone && <span role="status" className="text-body-2-medium text-text-primary">Wind-down timer finished.</span>}
        <p className="text-caption-1-regular text-text-secondary">Closing this page resets your checklist and timers. No notifications.</p>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <h3 className="text-body-semibold text-text-primary">Your routine</h3>
          <span aria-live="polite" className="text-caption-1-medium text-text-secondary tabular-nums">{checked.length} of {steps.length} done</span>
        </div>
        {steps.map((step) => {
          const selected = checked.includes(step)
          const Icon = selected ? RiCheckboxCircleFill : RiCheckboxBlankCircleLine
          return <Button key={step} variant="ghost" aria-pressed={selected}
            onClick={() => setChecked((current) => current.includes(step) ? current.filter((value) => value !== step) : [...current, step])}
            className="h-auto min-h-12 w-full justify-start gap-3 whitespace-normal rounded-xl px-2 text-start text-body-2-regular text-text-primary outline-none aria-pressed:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            <Icon aria-hidden="true" className="size-5 shrink-0" /><span>{step}</span>
          </Button>
        })}
      </div>
      <div className="flex flex-col gap-2 border-t border-separator-border pt-3">
        <h3 className="text-body-2-semibold text-text-primary">Optional pulse check</h3>
        <p className="text-caption-1-regular text-text-secondary">Count your pulse for 60 seconds. The timer doesn’t measure your heart rate.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" onClick={() => pulseUntil === null ? start('pulse') : setPulseUntil(null)} className="min-h-11 rounded-xl text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring">{pulseUntil === null ? 'Start pulse timer' : 'Stop pulse timer'}</Button>
          {pulseUntil !== null && <span role="timer" aria-label="Pulse time remaining" className="text-body-2-medium text-text-primary tabular-nums">{clock(pulseUntil - now)}</span>}
          {pulseDone && <span role="status" className="text-body-2-medium text-text-primary">One minute finished.</span>}
        </div>
      </div>
    </section>
  )
}
