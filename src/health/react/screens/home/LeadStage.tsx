import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import type { AppData } from '../../../data/health'
import type { DeepKind } from './DeepDive'
import { readingsOf } from './TodayCard'
import { haptics } from '../../../core/haptics'

/** How long the line of the day is read before the three readings come in its place. */
const HOLD_MS = 2800
const SETTLE = [0.22, 1, 0.36, 1] as const
const SIZE = 76
const STROKE = 7

const TITLE: Record<DeepKind, string> = { sleep: 'Sleep', recovery: 'Recovery', activity: 'Activity' }

/** One reading as a ring that fills slowly and then stays still, with the figure inside and its name and word under it. */
function Gauge({ r, index, onOpen }: { r: ReturnType<typeof readingsOf>[number]; index: number; onOpen: () => void }) {
  const mid = SIZE / 2
  const radius = mid - STROKE / 2
  const length = 2 * Math.PI * radius
  const filled = Math.min(1, Math.max(0.02, r.pct))
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${TITLE[r.kind]}: ${r.value}, ${r.sub}. See what is behind it.`}
      className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl py-1 outline-none focus-visible:bg-surface-2 active:opacity-70"
    >
      <span aria-hidden="true" className="relative grid place-items-center" style={{ width: SIZE, height: SIZE }}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 -rotate-90">
          <circle cx={mid} cy={mid} r={radius} fill="none" stroke={r.color} strokeOpacity={0.16} strokeWidth={STROKE} />
          <motion.circle
            cx={mid}
            cy={mid}
            r={radius}
            fill="none"
            stroke={r.color}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={length}
            initial={{ strokeDashoffset: length }}
            animate={{ strokeDashoffset: length * (1 - filled) }}
            transition={{ duration: 1.4, delay: 0.25 + index * 0.18, ease: SETTLE }}
          />
        </svg>
        <b className="num relative text-[1.125rem] font-semibold text-ink">{r.value}</b>
      </span>
      <span aria-hidden="true" className="text-[0.8125rem] font-medium text-ink">{TITLE[r.kind]}</span>
      <span aria-hidden="true" className="max-w-full truncate text-[0.75rem] text-ink-2">{r.sub}</span>
    </button>
  )
}

/**
 * The space above the Today card: the line of the day first, read for a few seconds, and then, as it fades away, the three readings (sleep,
 * recovery, activity) as rings in the same place. Everything eases in slowly and then holds still; nothing keeps moving once it has arrived.
 * With reduced motion the readings are simply there.
 */
export function LeadStage({ data, line, onOpen }: { data: AppData; line: ReactNode; onOpen: (k: DeepKind) => void }) {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const [showRings, setShowRings] = useState(calm)
  // The line is read from the moment the page can be seen: the opening screen, if it is still up, has to be gone first.
  const [seeable, setSeeable] = useState(() => !document.getElementById('launch-splash')?.hasAttribute('open'))
  useEffect(() => {
    if (seeable) return
    const id = window.setInterval(() => {
      if (!document.getElementById('launch-splash')?.hasAttribute('open')) setSeeable(true)
    }, 150)
    const stop = window.setTimeout(() => setSeeable(true), 6000)
    return () => {
      window.clearInterval(id)
      window.clearTimeout(stop)
    }
  }, [seeable])
  useEffect(() => {
    if (showRings || !seeable) return
    const id = window.setTimeout(() => setShowRings(true), HOLD_MS)
    return () => window.clearTimeout(id)
  }, [showRings, seeable])
  const readings = readingsOf(data)
  return (
    <MotionConfig reducedMotion="user">
      <div className="relative h-full">
        <AnimatePresence mode="wait" initial={false}>
          {showRings ? (
            <motion.div
              key="rings"
              role="group"
              aria-label="Sleep, recovery and activity"
              className="flex h-full items-center justify-between gap-2"
              initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.9, ease: SETTLE }}
            >
              {readings.map((r, i) => (
                <Gauge key={r.kind} r={r} index={i} onOpen={() => { haptics.select(); onOpen(r.kind) }} />
              ))}
            </motion.div>
          ) : (
            <motion.div key="line" className="h-full" exit={{ opacity: 0, y: -8, filter: 'blur(6px)' }} transition={{ duration: 0.7, ease: SETTLE }}>
              {line}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
