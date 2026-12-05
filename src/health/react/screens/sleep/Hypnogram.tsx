import { motion } from 'motion/react'
import { useSeen } from '../../../../ui/motion'
import { fmtMinutes } from '../../../data/metrics'
import type { SleepSession } from '../../../data/types'
import { hourTicks } from './sleepGeometry'

const EASE = [0.2, 0.8, 0.2, 1] as const

/** Top to bottom, the way a night is read: awake at the top, deep sleep at the bottom. */
const ROWS = [
  { stage: 'awake', label: 'Awake' },
  { stage: 'rem', label: 'REM' },
  { stage: 'light', label: 'Light' },
  { stage: 'deep', label: 'Deep' },
] as const

/**
 * What stage you were in, through the night: one track for each stage with a bar wherever you were in it, and the hours of the night along
 * the foot. The bars grow from the left, track by track, when the chart is seen. A night with no stage times says so.
 */
export function Hypnogram({ session }: { session: SleepSession }) {
  const [watch, seen] = useSeen(0.2)
  const start = new Date(session.start).getTime()
  const end = new Date(session.end).getTime()
  const span = Math.max(1, end - start)
  const segs = session.segments ?? []
  const has = ROWS.some((r) => segs.some((s) => s.stage === r.stage))

  if (!has) return <p className="mt-3 text-base text-ink-2">The times of each stage are not available for this night.</p>

  const summary = ROWS.map((r) => `${r.label} ${fmtMinutes(session.stages[r.stage] ?? 0)}`).join(', ')
  return (
    <div ref={watch} role="img" aria-label={`Sleep stages through the night: ${summary}`} className="mt-4">
      {ROWS.map((r, row) => {
        const mine = segs.filter((s) => s.stage === r.stage)
        return (
          <div key={r.stage} className="mt-4 first:mt-0">
            <div className="relative h-3.5 overflow-hidden rounded-full bg-surface-2">
              {mine.map((s, i) => (
                <motion.span
                  key={s.start}
                  className="absolute inset-y-0 min-w-[5px] origin-left rounded-full bg-[var(--h-sleep)]"
                  style={{ left: `${((s.start - start) / span) * 100}%`, width: `${((s.end - s.start) / span) * 100}%` }}
                  initial={{ scaleX: 0, opacity: 0 }}
                  animate={seen ? { scaleX: 1, opacity: 1 } : undefined}
                  transition={{ duration: 0.5, ease: EASE, delay: row * 0.12 + Math.min(i, 8) * 0.04 }}
                />
              ))}
            </div>
            <div className="mt-1.5 flex items-baseline justify-between px-1 text-[0.9375rem] text-ink-2">
              <span>{r.label}</span>
              <span className="num text-[0.8125rem]">{session.stages[r.stage] ? fmtMinutes(session.stages[r.stage]) : '—'}</span>
            </div>
          </div>
        )
      })}
      <div aria-hidden="true" className="relative mx-1 mt-3 h-7 border-t-2 border-[var(--edge)]">
        {hourTicks(start, end).map((t) => (
          <span key={t.at} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${t.at * 100}%` }}>
            <span className="h-2 w-0.5 bg-[var(--edge)]" />
            <span className="mt-0.5 text-[0.9375rem] text-ink-2">{t.hour}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
