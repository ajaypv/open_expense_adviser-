import { motion } from 'motion/react'
import type { SleepSession } from '../../../data/types'
import { useSeen } from '../../../../ui/motion'
import { fmtMinutes } from '../../../data/metrics'
import { CX, CY, arcPath, clockDeg, polar } from './sleepGeometry'

const EASE = [0.2, 0.8, 0.2, 1] as const
const R_ARC = 98

/** "2h 23m" as big figures with small units, the way the dial's middle reads. */
function Big({ minutes }: { minutes: number }) {
  const total = Math.round(minutes)
  const h = Math.floor(total / 60)
  const m = total % 60
  return (
    <b className="num flex items-baseline justify-center gap-0.5 text-[2.75rem] font-medium leading-none tracking-[-0.02em] text-[var(--h-sleep)]">
      {h > 0 && (
        <>
          {h}
          <span className="mr-1.5 text-2xl">h</span>
        </>
      )}
      {m}
      <span className="text-2xl">m</span>
    </b>
  )
}

/**
 * The night on a 12-hour clock face: a faint arc from getting in bed to getting up, the time asleep drawn over it in full colour, a notch
 * across it wherever you woke, and the time asleep written in the middle. The arcs are drawn along the face as the dial is seen.
 */
export function SleepDial({ session }: { session: SleepSession }) {
  const [watch, seen] = useSeen(0.3)
  const start = new Date(session.start).getTime()
  const end = new Date(session.end).getTime()
  const segs = (session.segments ?? []).filter((s) => s.stage !== 'inBed')
  const asleep = segs.filter((s) => s.stage !== 'awake')
  const from = asleep.length ? asleep[0].start : start
  const to = asleep.length ? asleep[asleep.length - 1].end : end
  const woke = segs.filter((s) => s.stage === 'awake' && s.start > from && s.end < to)
  const hours = Array.from({ length: 12 }, (_, i) => i + 1)
  const label = `In bed ${fmtMinutes(session.totalMinutes)}, asleep ${fmtMinutes(session.asleepMinutes)}`

  return (
    <div ref={watch} className="flex flex-col items-center">
      <div className="relative w-full max-w-[17rem]">
        <svg viewBox="0 0 260 260" role="img" aria-label={label} className="block w-full">
          <circle cx={CX} cy={CY} r="124" fill="var(--surface)" stroke="var(--ring)" strokeWidth="1" />
          {Array.from({ length: 60 }, (_, i) => {
            const big = i % 5 === 0
            const a = polar(big ? 106 : 110, i * 6)
            const b = polar(116, i * 6)
            return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--ink-2)" strokeOpacity={big ? 0.8 : 0.4} strokeWidth={big ? 1.5 : 1} strokeLinecap="round" />
          })}
          {hours.map((h) => {
            const p = polar(80, h * 30)
            return (
              <text key={h} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fontSize="13" fontWeight="400" fill="var(--ink-2)">
                {h}
              </text>
            )
          })}
          {/* In bed, then asleep over it. */}
          <motion.path
            d={arcPath(R_ARC, start, end - start)}
            fill="none"
            stroke="var(--h-sleep)"
            strokeOpacity={0.3}
            strokeWidth={14}
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: seen ? 1 : 0 }}
            transition={{ duration: 0.9, ease: EASE }}
          />
          <motion.path
            d={arcPath(R_ARC, from, to - from)}
            fill="none"
            stroke="var(--h-sleep)"
            strokeWidth={14}
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: seen ? 1 : 0 }}
            transition={{ duration: 1.1, ease: EASE, delay: 0.25 }}
          />
          {/* A notch across the arc wherever you were awake. */}
          {woke.map((s) => {
            const deg = clockDeg((s.start + s.end) / 2)
            const a = polar(R_ARC - 9, deg)
            const b = polar(R_ARC + 9, deg)
            return <motion.line key={s.start} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--surface)" strokeWidth={2.5} initial={{ opacity: 0 }} animate={{ opacity: seen ? 1 : 0 }} transition={{ delay: 1.2, duration: 0.4 }} />
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-3">
          <Big minutes={session.asleepMinutes} />
        </div>
      </div>
      <p aria-hidden="true" className="mt-1 flex items-center gap-5 text-[1.0625rem] font-medium text-[var(--h-sleep)]">
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-full border-2 border-[var(--h-sleep)]" />
          In bed
        </span>
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-full bg-[var(--h-sleep)]" />
          Asleep
        </span>
      </p>
    </div>
  )
}
