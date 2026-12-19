import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { niceCeil } from '../../../charts/scale'
import { useSeen } from '../../../ui/motion'

export interface BarChartProps {
  /** One value for each bar (`null` is a bar with no reading). */
  values: (number | null)[]
  /** The name under each bar. Only those `showLabel` allows are written, so a long run stays readable. */
  labels: string[]
  showLabel?: (i: number) => boolean
  /** What a bar is, for the line under the chart: its heading and then what it says ("Mon 3 Nov" and "4,200 steps"). */
  title: (i: number) => string
  body: (i: number, v: number) => string
  /** Draws a dashed line at this value, and colours the bars that reach it in full. */
  goal?: number
  /** A bar to pick out in full colour (the peak hour). */
  mark?: number
  /** The height of the bars at their tallest, in px. */
  height?: number
  /** The name of the chart for a screen reader. The numbers should also be listed in words or a table near it. */
  label: string
  /** The colour of the bars, as a CSS value. Defaults to the colour of the card (`--c`). */
  tone?: string
}

/**
 * A bar chart drawn with CSS boxes: the bars rise when it comes into view, an optional goal line is dashed across it, and touching or
 * dragging along it (or the arrow keys, once it has focus) picks a bar, which is then read out in words under the chart.
 * With nothing picked it reads out the marked bar, or the last one with a reading.
 */
export function BarChart({ values, labels, showLabel, title, body, goal, mark, height = 170, label, tone = 'var(--c, var(--h-activity))' }: BarChartProps) {
  const [watch, seen] = useSeen()
  const plot = useRef<HTMLDivElement>(null)
  const lastRead = values.reduce<number>((b, v, i) => (v !== null ? i : b), -1)
  const [picked, setPicked] = useState<number | null>(null)
  const sel = Math.min(values.length - 1, picked ?? mark ?? Math.max(0, lastRead))
  const top = Math.max(1, ...values.map((v) => v ?? 0), goal ? goal * 1.15 : 0)
  const max = niceCeil(top)
  const soft = `color-mix(in srgb, ${tone} 38%, transparent)`
  const selected = sel >= 0 && values[sel] !== null ? values[sel] : null

  function indexAt(e: PointerEvent) {
    const box = plot.current?.getBoundingClientRect()
    if (!box || box.width <= 0) return null
    return Math.min(values.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * values.length)))
  }
  function onKeyDown(e: KeyboardEvent) {
    const moves: Record<string, (s: number) => number> = { ArrowLeft: (s) => s - 1, ArrowRight: (s) => s + 1, Home: () => 0, End: () => values.length - 1 }
    const move = moves[e.key]
    if (!move) return
    e.preventDefault()
    setPicked(Math.min(values.length - 1, Math.max(0, move(sel))))
  }

  return (
    <div ref={watch} className="mt-3">
      <div
        ref={plot}
        role="group"
        aria-label={label}
        aria-roledescription="bar chart"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          const i = indexAt(e)
          if (i !== null) setPicked(i)
        }}
        onPointerMove={(e) => {
          if (e.buttons === 0) return
          const i = indexAt(e)
          if (i !== null) setPicked(i)
        }}
        className="relative flex touch-pan-y items-end gap-[3px] border-b border-line px-0.5 outline-offset-4 focus-visible:outline-2 focus-visible:outline-ink"
        style={{ height, paddingTop: 16 }}
      >
        {goal !== undefined && goal <= max && (
          <>
            <span aria-hidden="true" data-testid="goal-line" className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ink-2/60" style={{ bottom: `${(goal / max) * (height - 16)}px` }} />
            <span aria-hidden="true" className="pointer-events-none absolute right-0 text-[0.6875rem] font-semibold text-ink-2" style={{ bottom: `${(goal / max) * (height - 16) + 3}px` }}>
              Goal {goal.toLocaleString()}
            </span>
          </>
        )}
        {values.map((v, i) => {
          const full = i === sel || i === mark || (goal !== undefined && v !== null && v >= goal)
          const px = v ? Math.max(3, (v / max) * (height - 16)) : 0
          return (
            <div key={i} className="flex h-full min-w-0 flex-1 items-end justify-center" data-bar={i}>
              <i
                className="block w-full max-w-7 rounded-t-md transition-[height] duration-700 ease-out motion-reduce:transition-none"
                style={{ height: seen ? px : 0, background: v === null || v === 0 ? 'var(--line)' : full ? tone : soft, minHeight: v === null || v === 0 ? 2 : undefined }}
              />
            </div>
          )
        })}
      </div>
      <ul aria-hidden="true" className="mt-1 flex gap-[3px] px-0.5">
        {labels.map((l, i) => (
          <li key={i} className="relative h-4 min-w-0 flex-1 text-[0.6875rem] font-semibold text-muted">
            <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{showLabel ? (showLabel(i) ? l : '') : l}</span>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="mt-2 min-h-5 text-[0.9375rem] text-ink-2">
        {selected !== null ? (
          <>
            <b className="font-semibold text-ink">{title(sel)}</b>
            {' · '}
            {body(sel, selected)}
          </>
        ) : sel >= 0 ? (
          <>
            <b className="font-semibold text-ink">{title(sel)}</b>
            {' · no data'}
          </>
        ) : null}
      </p>
    </div>
  )
}
