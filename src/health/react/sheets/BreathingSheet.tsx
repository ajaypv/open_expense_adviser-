import { useEffect, useRef, useState } from 'react'
import { haptics } from '../../core/haptics'
import { HButton, HSegmented, HSheet } from '../ui'
import type { SheetViewProps } from './index'

/** Seconds breathing in, and seconds breathing out: about six breaths a minute. */
const IN = 4
const OUT = 6

type Phase = 'ready' | 'in' | 'out' | 'done'

const clockText = (leftMs: number) => {
  const m = Math.floor(leftMs / 60_000)
  const sec = Math.ceil((leftMs % 60_000) / 1000)
  return sec === 60 ? `${m + 1}:00` : `${m}:${String(sec).padStart(2, '0')}`
}

/**
 * Guided breathing, opened with `openSheet('breathing')` (the stress card has the button): a circle that grows while you breathe in for
 * 4 seconds and shrinks while you breathe out for 6, for 1, 2 or 5 minutes. Nothing is recorded and nothing leaves the phone. The words
 * ("Breathe in", "Breathe out") are announced, so the circle is not the only cue; with reduced motion the circle jumps instead of gliding.
 */
export default function BreathingSheet({ onClose }: SheetViewProps) {
  const [minutes, setMinutes] = useState<'1' | '2' | '5'>('2')
  const [phase, setPhase] = useState<Phase>('ready')
  const [leftMs, setLeftMs] = useState(0)
  const timer = useRef(0)
  const [calm, setCalm] = useState(false)
  const running = phase === 'in' || phase === 'out'

  useEffect(() => () => window.clearInterval(timer.current), [])

  const stop = (done: boolean) => {
    window.clearInterval(timer.current)
    setPhase(done ? 'done' : 'ready')
    if (done) haptics.success()
  }

  const start = () => {
    setCalm(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    const started = Date.now()
    const end = started + Number(minutes) * 60_000
    let last: Phase = 'ready'
    const tick = () => {
      const left = end - Date.now()
      if (left <= 0) {
        stop(true)
        return
      }
      setLeftMs(left)
      const t = ((Date.now() - started) / 1000) % (IN + OUT)
      const next: Phase = t < IN ? 'in' : 'out'
      if (next !== last) {
        last = next
        setPhase(next)
        haptics.select()
      }
    }
    tick()
    timer.current = window.setInterval(tick, 250)
  }

  const cue = phase === 'in' ? 'Breathe in' : phase === 'out' ? 'Breathe out' : phase === 'done' ? 'Well done' : 'Ready'
  const clock = running ? clockText(leftMs) : phase === 'done' ? 'Notice how you feel' : `${minutes}:00`
  const seconds = calm ? 0 : phase === 'in' ? IN : OUT

  return (
    <HSheet open onClose={onClose} title="Guided breathing">
      <p className="text-ink-2">Breathe in through your nose for 4 seconds and out slowly for 6. Slow breathing can help you feel calmer.</p>
      <div className="relative mx-auto my-4 grid h-56 w-56 place-items-center">
        <div
          aria-hidden="true"
          data-testid="breath-orb"
          data-phase={phase}
          className="absolute size-[160px] rounded-full shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--h-sleep)_45%,transparent)]"
          style={{
            background: 'color-mix(in srgb, var(--h-sleep) 22%, transparent)',
            transform: `scale(${phase === 'in' ? 1.4 : 0.75})`,
            transition: running ? `transform ${seconds}s ease-in-out` : 'none',
          }}
        />
        <div className="relative z-10 text-center">
          <div aria-live="polite" className="text-xl font-semibold text-ink">
            {cue}
          </div>
          <div className="mt-0.5 text-sm tabular-nums text-ink-2">{clock}</div>
        </div>
      </div>
      {!running && (
        <div className="mb-3">
          <HSegmented<'1' | '2' | '5'> label="How long" options={[['1', '1 min'], ['2', '2 min'], ['5', '5 min']]} value={minutes} onChange={setMinutes} />
        </div>
      )}
      <HButton className="w-full" onClick={() => (running ? stop(false) : start())}>
        {running ? 'Stop' : 'Start'}
      </HButton>
      <p className="mt-3 rounded-2xl bg-surface-2 p-3 text-[0.9375rem] text-ink-2">Stop if you feel dizzy. This is relaxation, not medical advice.</p>
    </HSheet>
  )
}
