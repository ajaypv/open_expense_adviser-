import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Skeleton } from '@/components/ui/skeleton'
import { useSeen } from '../../../../ui/motion'
import { Health } from '../../../data/health'
import type { SleepSession } from '../../../data/types'
import { HealthIcon } from '../../../ui/HealthIcon'
import { band, curve, elapsed, heartSeries, tickStep, type HeartSeries } from './sleepGeometry'

const EASE = [0.2, 0.8, 0.2, 1] as const

type State = { status: 'loading' } | { status: 'none' } | { status: 'ready'; series: HeartSeries }

/** The heart rate readings from the night, read when the night is shown and again when another night is picked. */
export function useSleepHeart(session: SleepSession): State {
  const [state, setState] = useState<State>({ status: 'loading' })
  useEffect(() => {
    let live = true
    setState({ status: 'loading' })
    const start = new Date(session.start).getTime()
    const end = new Date(session.end).getTime()
    Health.readSamples({ dataType: 'heartRate', startDate: session.start, endDate: session.end, limit: 1500, ascending: true })
      .then(({ samples }) => {
        if (!live) return
        const series = heartSeries(samples.map((s) => ({ t: new Date(s.startDate).getTime(), v: s.value })), start, end)
        setState(series ? { status: 'ready', series } : { status: 'none' })
      })
      .catch(() => live && setState({ status: 'none' }))
    return () => {
      live = false
    }
  }, [session.start, session.end])
  return state
}

const W = 340
const H = 168
const LEFT = 4
const RIGHT = 300
const TOP = 10
const BOTTOM = 132

/** The heart rate through the night as a smooth line over a band from the lowest to the highest reading, with the range on the right and the time into the night along the foot. */
export function SleepHeart({ session }: { session: SleepSession }) {
  const state = useSleepHeart(session)
  const [watch, seen] = useSeen(0.25)
  const minutes = Math.max(1, (new Date(session.end).getTime() - new Date(session.start).getTime()) / 60_000)

  const head = (aside?: string) => (
    <div className="flex items-center gap-4">
      <span aria-hidden="true" className="flex w-7 shrink-0 justify-center text-ink-2">
        <HealthIcon name="pulse" size={24} />
      </span>
      <h5 className="min-w-0 flex-1 text-[1.0625rem] font-medium text-ink">Heart rate</h5>
      {aside && (
        <span className="num shrink-0 text-right text-[0.9375rem] leading-tight text-ink-2">
          {aside}
          <span className="block">(average)</span>
        </span>
      )}
    </div>
  )
  if (state.status === 'loading')
    return (
      <div>
        {head()}
        <Skeleton className="mt-4 h-40 w-full rounded-2xl" />
      </div>
    )
  if (state.status === 'none')
    return (
      <div>
        {head()}
        <p className="mt-3 text-base text-ink-2">No heart rate was recorded during this sleep.</p>
      </div>
    )

  const { series } = state
  const lo = series.lo
  const hi = Math.max(series.hi, lo + 4)
  const mid = Math.round((lo + hi) / 2)
  const x = (ms: number) => LEFT + (ms / 60_000 / minutes) * (RIGHT - LEFT)
  const y = (bpm: number) => BOTTOM - ((bpm - lo) / (hi - lo)) * (BOTTOM - TOP)
  const line = curve(series.points.map((p) => ({ x: x(p.t), y: y(p.avg) })))
  const area = band(
    series.points.map((p) => ({ x: x(p.t), y: y(p.max) })),
    series.points.map((p) => ({ x: x(p.t), y: y(p.min) })),
  )
  const step = tickStep(minutes)
  const ticks = Array.from({ length: Math.floor(minutes / step) + 1 }, (_, i) => i * step)

  return (
    <div ref={watch}>
      {head(`${Math.round(series.avg)} bpm`)}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Heart rate during the sleep, from ${lo} to ${hi} beats a minute, ${Math.round(series.avg)} on average`} className="mt-3 block w-full">
        {[hi, mid, lo].map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={RIGHT} y1={y(v)} y2={y(v)} stroke="var(--edge)" strokeWidth="1" />
            <text x={RIGHT + 8} y={y(v)} dominantBaseline="central" fontSize="14" fill="var(--ink-2)">
              {v}
            </text>
          </g>
        ))}
        <motion.path d={area} fill="var(--h-heart)" initial={{ opacity: 0 }} animate={{ opacity: seen ? 0.2 : 0 }} transition={{ duration: 0.8, delay: 0.3 }} />
        <motion.path
          d={line}
          fill="none"
          stroke="var(--h-heart)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: seen ? 1 : 0 }}
          transition={{ duration: 1.3, ease: EASE }}
        />
        <line x1={LEFT} x2={RIGHT} y1={BOTTOM + 8} y2={BOTTOM + 8} stroke="var(--edge)" strokeWidth="2" />
        {ticks.map((m) => (
          <g key={m}>
            <line x1={x(m * 60_000)} x2={x(m * 60_000)} y1={BOTTOM + 8} y2={BOTTOM + 14} stroke="var(--edge)" strokeWidth="2" />
            <text x={x(m * 60_000)} y={BOTTOM + 30} textAnchor={m === 0 ? 'start' : 'middle'} fontSize="14" fill="var(--ink-2)">
              {m === 0 ? '0' : elapsed(m)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}
