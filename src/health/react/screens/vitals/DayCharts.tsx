/**
 * Two charts of a day, hour by hour, drawn like the Sleep page's: a smooth line for the heart rate and columns for steps, each with its range
 * on the right and the time of day along the foot. They draw themselves when they come into view.
 */
import { motion } from 'motion/react'
import { useSeen } from '../../../../ui/motion'
import { curve, type Pt } from '../sleep/sleepGeometry'

const EASE = [0.2, 0.8, 0.2, 1] as const
const W = 340
const LEFT = 4
const RIGHT = 300
const TOP = 10
const BOTTOM = 126
/** 12 am, 6 am, noon, 6 pm: where the day is labelled. */
const MARKS = [
  { hour: 0, label: '12a' },
  { hour: 6, label: '6a' },
  { hour: 12, label: '12p' },
  { hour: 18, label: '6p' },
]
const xOf = (h: number) => LEFT + (h / 24) * (RIGHT - LEFT)

function Axis({ gridY, labels }: { gridY: { y: number; text: string }[]; labels?: boolean }) {
  return (
    <>
      {gridY.map((g) => (
        <g key={g.text}>
          <line x1={LEFT} x2={RIGHT} y1={g.y} y2={g.y} stroke="var(--edge)" strokeWidth="1" />
          <text x={RIGHT + 8} y={g.y} dominantBaseline="central" fontSize="14" fill="var(--ink-2)">
            {g.text}
          </text>
        </g>
      ))}
      <line x1={LEFT} x2={RIGHT} y1={BOTTOM + 8} y2={BOTTOM + 8} stroke="var(--edge)" strokeWidth="2" />
      {labels !== false &&
        MARKS.map((m) => (
          <g key={m.hour}>
            <line x1={xOf(m.hour)} x2={xOf(m.hour)} y1={BOTTOM + 8} y2={BOTTOM + 14} stroke="var(--edge)" strokeWidth="2" />
            <text x={xOf(m.hour)} y={BOTTOM + 30} textAnchor={m.hour === 0 ? 'start' : 'middle'} fontSize="14" fill="var(--ink-2)">
              {m.label}
            </text>
          </g>
        ))}
    </>
  )
}

/** The average heart rate of each hour as a line, with a gap where nothing was read. `values[h]` is hour h. Nothing when there is no reading. */
export function HourlyLine({ values, label, tone = 'var(--h-heart)' }: { values: (number | null)[]; label: string; tone?: string }) {
  const [watch, seen] = useSeen(0.25)
  const have = values.filter((v): v is number => v !== null)
  if (have.length < 2) return null
  const lo = Math.floor(Math.min(...have)) - 2
  const hi = Math.max(Math.ceil(Math.max(...have)) + 2, lo + 8)
  const y = (v: number) => BOTTOM - ((v - lo) / (hi - lo)) * (BOTTOM - TOP)
  // Unbroken stretches of hours with a reading, each its own smooth line; a lone hour is a dot.
  const runs: Pt[][] = []
  values.forEach((v, h) => {
    if (v === null) return
    const p = { x: xOf(h + 0.5), y: y(v) }
    const last = runs[runs.length - 1]
    if (last && values[h - 1] !== null && values[h - 1] !== undefined) last.push(p)
    else runs.push([p])
  })
  const mid = Math.round((lo + hi) / 2)
  return (
    <div ref={watch}>
      <svg viewBox={`0 0 ${W} 160`} role="img" aria-label={label} className="mt-3 block w-full">
        <Axis gridY={[hi, mid, lo].map((v) => ({ y: y(v), text: String(v) }))} />
        {runs.map((run, i) =>
          run.length === 1 ? (
            <motion.circle key={i} cx={run[0].x} cy={run[0].y} r="3.5" fill={tone} initial={{ opacity: 0 }} animate={{ opacity: seen ? 1 : 0 }} transition={{ delay: 0.5 }} />
          ) : (
            <motion.path
              key={i}
              d={curve(run)}
              fill="none"
              stroke={tone}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: seen ? 1 : 0 }}
              transition={{ duration: 1.1, ease: EASE, delay: i * 0.15 }}
            />
          ),
        )}
      </svg>
    </div>
  )
}

/** One column for each hour of the day, as tall as the hour's value, growing from the bottom, the busiest hour picked out. `values[h]` is hour h. */
export function HourlyBars({ values, label, unit, tone = 'var(--h-activity)' }: { values: (number | null)[]; label: string; unit: string; tone?: string }) {
  const [watch, seen] = useSeen(0.25)
  const max = Math.max(0, ...values.map((v) => v ?? 0))
  if (max <= 0) return null
  const step = (RIGHT - LEFT) / 24
  const top = Math.max(...values.map((v, h) => (v === max ? h : -1)))
  const rounded = max >= 100 ? Math.ceil(max / 100) * 100 : Math.ceil(max / 10) * 10
  return (
    <div ref={watch}>
      <svg viewBox={`0 0 ${W} 160`} role="img" aria-label={label} className="mt-3 block w-full">
        <Axis gridY={[{ y: TOP, text: rounded.toLocaleString() }, { y: BOTTOM, text: '0' }]} />
        {values.map((v, h) => {
          if (!v) return null
          const height = Math.max(3, (v / rounded) * (BOTTOM - TOP))
          return (
            <motion.rect
              key={h}
              x={LEFT + h * step + 1.5}
              width={step - 3}
              rx={Math.min(4, (step - 3) / 2)}
              y={BOTTOM - height}
              height={height}
              fill={tone}
              fillOpacity={h === top ? 1 : 0.55}
              style={{ transformBox: 'fill-box', transformOrigin: 'bottom' }}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: seen ? 1 : 0 }}
              transition={{ duration: 0.6, ease: EASE, delay: 0.05 + h * 0.025 }}
            />
          )
        })}
      </svg>
      <p className="sr-only">{`${unit}: most in the hour from ${top}:00`}</p>
    </div>
  )
}
