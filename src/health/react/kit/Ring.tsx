/** A progress ring, and the little sheet where a daily goal is changed. Both are used by several cards. */
import { useEffect, useId, useState, type ReactNode } from 'react'
import { HButton, HSheet } from '../ui'

export interface RingProps {
  /** How far round, 0 to 1 (more is clamped to a full circle). */
  pct: number
  size: number
  stroke?: number
  /** The colour of the arc, as a CSS value. */
  tone: string
  /** Past the goal: the arc turns red. */
  over?: boolean
  /** Drawn in the middle: the figure and what it is. */
  children?: ReactNode
  className?: string
}

/**
 * A ring that fills in when it appears. It is decoration: say the same figure in words next to it (the `children`, in the middle, do).
 * With reduced motion it is drawn full length at once.
 */
export function Ring({ pct, size, stroke = Math.max(5, Math.round(size / 10)), tone, over = false, children, className = '' }: RingProps) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const target = Math.min(1, Math.max(0, Number.isFinite(pct) ? pct : 0))
  const [drawn, setDrawn] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(target))
    return () => cancelAnimationFrame(id)
  }, [target])
  return (
    <div className={`relative shrink-0 ${className}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} style={{ stroke: 'var(--line)' }} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - drawn)}
          style={{ stroke: over ? 'var(--critical)' : tone }}
          className="transition-[stroke-dashoffset] duration-[900ms] ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center leading-tight">{children}</div>
    </div>
  )
}

export interface GoalSheetProps {
  title: string
  /** The name over the field, such as "Steps a day". */
  label: string
  value: number
  min: number
  max: number
  step: number
  /** A line under the field. */
  hint: string
  /** What is said when the number is out of range. */
  rangeText: string
  onSave: (v: number) => void
  onClose: () => void
}

/** A sheet with one number to change (the daily step or calorie goal). It refuses a number outside `min` to `max` and says why. */
export function GoalSheet({ title, label, value, min, max, step, hint, rangeText, onSave, onClose }: GoalSheetProps) {
  const id = useId()
  const [text, setText] = useState(String(value))
  const [error, setError] = useState('')
  const save = () => {
    const v = Number(text)
    if (!(v >= min && v <= max)) {
      setError(rangeText)
      return
    }
    onSave(v)
    onClose()
  }
  return (
    <HSheet open onClose={onClose} title={title}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
        className="flex flex-col gap-3"
      >
        <div>
          <label htmlFor={id} className="text-sm text-ink-2">
            {label}
          </label>
          <input
            id={id}
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={step}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setError('')
            }}
            className="mt-1 min-h-12 w-full rounded-xl bg-surface-2 px-3.5 shadow-[inset_0_0_0_1px_var(--edge)]"
          />
        </div>
        {error && (
          <p role="alert" className="text-critical">
            {error}
          </p>
        )}
        <p className="text-sm text-ink-2">{hint}</p>
        <HButton type="submit">Save goal</HButton>
      </form>
    </HSheet>
  )
}
