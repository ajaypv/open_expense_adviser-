import { useMemo, useState } from 'react'
import Cubes, { type CubeCell } from '@/components/Cubes'
import { dayKey } from '../../../core/util'
import { haptics } from '../../../core/haptics'
import type { AppData } from '../../../data/health'
import { currentWalking, stepGoal } from '../../../data/walking'
import { useVersion } from '../../kit/useVersion'

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const mixHex = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [x, y] = [p(a), p(b)]
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`
}
/** Quiet slate for a light day, through teal, to a bright mint at the goal and past it. */
const RAMP: [number, string][] = [
  [0, '#27333b'],
  [0.5, '#1f7a64'],
  [1, '#2ed39a'],
  [1.4, '#9bf2cb'],
]
const colorFor = (level: number) => {
  for (let i = 1; i < RAMP.length; i++) {
    if (level <= RAMP[i][0]) return mixHex(RAMP[i - 1][1], RAMP[i][1], (level - RAMP[i - 1][0]) / (RAMP[i][0] - RAMP[i - 1][0]))
  }
  return RAMP[RAMP.length - 1][1]
}

const canDraw = () => {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

/**
 * This month's steps as a calendar of cubes (Cubes from React Bits): one cube for each day, in weeks from Monday. A cube is bigger and brighter the
 * nearer the day came to the step goal, and a quiet slate when there was nothing. Days still to come are small and flat. The cubes lean away from a
 * finger or the pointer. Tap a day to read it under the calendar.
 */
export function MonthCubes({ data: d }: { data: AppData }) {
  useVersion()
  const goal = stepGoal()
  const webgl = useMemo(canDraw, [])
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

  const month = useMemo(() => {
    const steps = new Map<string, number>()
    for (const r of d.byId.get('steps')?.daily ?? []) if (r.value > 0) steps.set(r.date, r.value)
    for (const w of currentWalking()?.days ?? []) if (w.steps !== null && w.steps > 0) steps.set(dayKey(w.date), w.steps)
    const first = new Date(d.now.getFullYear(), d.now.getMonth(), 1)
    const count = new Date(d.now.getFullYear(), d.now.getMonth() + 1, 0).getDate()
    const lead = (first.getDay() + 6) % 7
    const rows = Math.ceil((lead + count) / 7)
    const today = dayKey(d.now)
    const days = Array.from({ length: rows * 7 }, (_, i) => {
      const n = i - lead + 1
      if (n < 1 || n > count) return null
      const date = new Date(first.getFullYear(), first.getMonth(), n)
      const key = dayKey(date)
      return { n, date, key, steps: steps.get(key) ?? null, future: key > today, today: key === today }
    })
    return { days, rows, count, lead }
  }, [d])

  const todayIndex = month.days.findIndex((x) => x?.today)
  const [picked, setPicked] = useState<number | null>(null)
  const at = picked ?? todayIndex
  const chosen = month.days[at] ?? null

  const cells: CubeCell[] = month.days.map((x) => {
    if (!x) return { hidden: true }
    if (x.future) return { size: 0.38, color: '#1b1822' }
    if (x.steps === null) return { size: 0.55, color: colorFor(0) }
    const level = x.steps / goal
    return { size: 0.6 + 0.4 * Math.min(1, level), color: colorFor(level) }
  })

  const past = month.days.filter((x): x is NonNullable<typeof x> => !!x && !x.future)
  const met = past.filter((x) => x.steps !== null && x.steps >= goal).length
  const best = past.reduce<(typeof past)[number] | null>((b, x) => (x.steps !== null && (!b || x.steps > (b.steps ?? 0)) ? x : b), null)
  const none = !past.some((x) => x.steps !== null)

  const cols = 7
  const padX = (0.45 / (cols + 0.9)) * 100
  const padY = (0.45 / (month.rows + 0.9)) * 100
  const when = (x: NonNullable<typeof chosen>) => x.date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })
  const text = (x: NonNullable<typeof chosen>) => (x.future ? 'Still to come' : x.steps === null ? 'No steps recorded' : `${Math.round(x.steps).toLocaleString()} steps, ${Math.round((x.steps / goal) * 100)}% of your goal`)

  return (
    <div className="col-span-full">
      <div className="rounded-2xl bg-[#0b1512] p-3">
        <div className="grid grid-cols-7 text-center text-[0.75rem] font-medium text-white/60" aria-hidden="true" style={{ paddingInline: `${padX}%` }}>
          {WEEK.map((w, i) => (
            <span key={i}>{w}</span>
          ))}
        </div>
        <div className="relative mt-1" style={{ aspectRatio: `${cols + 0.9} / ${month.rows + 0.9}` }}>
          {webgl && (
            <Cubes
              className="absolute inset-0"
              columns={cols}
              rows={month.rows}
              cells={cells}
              onCellClick={(i) => {
                if (!month.days[i]) return
                haptics.select()
                setPicked(i)
              }}
              faceColor="#120F17"
              edgeColor="#ffffff"
              maxAngle={22}
              radius={3}
              gap={0.2}
              paused={calm}
              intro={!calm}
              rippleOnClick={!calm}
            />
          )}
          <div aria-hidden="true" className="pointer-events-none absolute grid grid-cols-7" style={{ inset: `${padY}% ${padX}% ${padY}% ${padX}%`, gridTemplateRows: `repeat(${month.rows}, 1fr)` }}>
            {month.days.map((x, i) => {
              if (!x) return <span key={i} />
              const bright = !x.future && x.steps !== null && x.steps / goal >= 0.8
              return (
                <span key={i} className="grid place-items-center">
                  <span
                    className={`grid size-[78%] place-items-center rounded-md text-[0.75rem] font-semibold tabular-nums ${i === at ? 'ring-2 ring-white' : ''} ${bright ? 'text-[#04251a]' : x.future ? 'text-white/35' : 'text-white'}`}
                    style={webgl ? undefined : { background: cells[i].color }}
                  >
                    {x.n}
                  </span>
                </span>
              )
            })}
          </div>
        </div>
      </div>

      <p className="mt-3 text-[1.0625rem] font-medium text-ink" aria-live="polite">
        {chosen ? when(chosen) : 'This month'}
      </p>
      <p className="text-[0.9375rem] text-ink-2">{chosen ? text(chosen) : 'Tap a day.'}</p>
      {!none && (
        <p className="mt-2 text-[0.9375rem] text-ink-2">
          {met} of {past.length} {past.length === 1 ? 'day' : 'days'} reached the goal so far
          {best?.steps ? `. Best day: ${best.date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${Math.round(best.steps).toLocaleString()} steps.` : '.'}
        </p>
      )}
      <ul className="sr-only">
        {month.days.map((x, i) =>
          x ? (
            <li key={i}>
              <button type="button" onClick={() => setPicked(i)}>{`${when(x)}: ${text(x)}`}</button>
            </li>
          ) : null,
        )}
      </ul>
    </div>
  )
}
