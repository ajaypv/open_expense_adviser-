import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { frame, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, useVelocity } from 'motion/react'
import './WakeSlider.css'

const SETTLE = 9.23
const FULL_SPEED = 320
const MIN_REACH = 1.5
const FLAT = 0.002

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const smoothstep = (s: number) => s * s * (3 - 2 * s)
const toPct = (v: number, min: number, max: number) => (max > min ? ((v - min) / (max - min)) * 100 : 0)
const snap = (v: number, min: number, max: number, step: number) => {
  if (!(max > min)) return min
  if (!(step > 0)) return clamp(v, min, max)
  const lastWhole = min + Math.floor(+((max - min) / step).toFixed(6)) * step
  const grid = clamp(Math.round((v - min) / step) * step + min, min, lastWhole)
  return +(lastWhole < max && Math.abs(v - max) <= Math.abs(v - grid) ? max : grid).toFixed(6)
}

export interface WakeSliderProps {
  value?: number
  defaultValue?: number
  onChange?: (value: number) => void
  min?: number
  max?: number
  step?: number
  bars?: number
  height?: number
  restHeight?: number
  gap?: number
  /** Lit bars, up to the value. Any CSS colour, including a `var(--…)`. */
  fillColor?: string
  trackColor?: string
  crestColor?: string
  sensitivity?: number
  reach?: number
  skew?: number
  glide?: number
  smoothing?: number
  showValue?: boolean
  formatValue?: (value: number) => string
  disabled?: boolean
  ariaLabel?: string
  className?: string
  /**
   * A meter, not a control: nothing to drag or focus. With `ariaLabel` it is announced as a meter; without, it is decoration (the figure is
   * written out beside it). It sweeps in from empty when `active` turns true, so the wake runs once as it fills.
   */
  readOnly?: boolean
  /** For `readOnly`: false holds the bars empty (not yet seen); true fills them. */
  active?: boolean
  /**
   * For `readOnly`: a wake keeps travelling along the lit bars, over and over, with a rest between, once it is on show. It stays still for
   * people who ask for less motion.
   */
  loop?: boolean
}

export default function WakeSlider({
  value: valueProp,
  defaultValue = 50,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  bars = 32,
  height = 56,
  restHeight = 12,
  gap = 4,
  fillColor = '#f5f5f5',
  trackColor = '#27272a',
  crestColor = '',
  sensitivity = 1,
  reach = 6,
  skew = 0.6,
  glide = 0.3,
  smoothing = 100,
  showValue = false,
  formatValue,
  disabled = false,
  ariaLabel,
  className = '',
  readOnly = false,
  active = true,
  loop = false,
}: WakeSliderProps) {
  const [inner, setInner] = useState(defaultValue)
  const value = clamp(valueProp ?? inner, min, max)
  const pct = toPct(value, min, max)
  const reduce = useReducedMotion()
  const seedId = useId()
  const format = formatValue ?? String
  const rest = Math.min(restHeight, height - 1) / height

  const rootRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef<HTMLButtonElement>(null)
  const barEls = useRef<(HTMLSpanElement | null)[]>([])
  const crestEls = useRef<(HTMLSpanElement | null)[]>([])
  const pointerId = useRef<number | null>(null)
  const lastAmp = useRef(0)
  const lastPulse = useRef(0)
  const latest = useRef(value)
  const pulse = useRef({ pos: 0, amp: 0 })
  // Each meter starts its sweep at a different moment, so a column of them does not move as one.
  const offset = useMemo(() => [...seedId].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 1000, 7) / 1000, [seedId])
  latest.current = value

  // A meter fills from empty once it is on show; a slider starts where it is.
  const shown = readOnly && !active ? 0 : pct
  const target = useMotionValue(readOnly ? 0 : pct)
  const w0 = SETTLE / glide
  const head = useSpring(target, { stiffness: w0 * w0, damping: 2 * w0, mass: 1 })
  const rawSpeed = useVelocity(head)
  const wv = 2000 / smoothing
  const speed = useSpring(rawSpeed, { stiffness: wv * wv, damping: 2.5 * wv, mass: 1 })

  useEffect(() => {
    target.set(shown)
  }, [shown, target])

  // The looping wake: out from the first bar to the last lit one, then a rest, then again.
  useEffect(() => {
    if (!(readOnly && loop && active) || reduce) {
      pulse.current = { pos: 0, amp: 0 }
      return undefined
    }
    let raf = 0
    const PERIOD = 3600
    const RUN = 0.62
    const tick = (now: number) => {
      const t = (((now / PERIOD + offset) % 1) + 1) % 1
      const lit = (clamp(target.get(), 0, 100) / 100) * (bars - 1)
      if (t < RUN && lit > 0.5) {
        const k = t / RUN
        pulse.current = { pos: -reach + k * (lit + reach * 1.2), amp: 0.9 * Math.sin(Math.PI * k) ** 0.6 }
      } else if (pulse.current.amp !== 0) pulse.current = { pos: 0, amp: 0 }
      paintRef.current()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      pulse.current = { pos: 0, amp: 0 }
    }
  }, [readOnly, loop, active, reduce, offset, bars, reach, target])

  const paint = (force = false) => {
    const h = ((reduce ? target.get() : head.get()) / 100) * (bars - 1)
    const v = reduce ? 0 : speed.get()
    const amp = smoothstep(clamp((Math.abs(v) * sensitivity) / FULL_SPEED, 0, 1))
    const dir = Math.sign(v) || 1
    const r = MIN_REACH + (reach - MIN_REACH) * amp
    const behind = r * (1 + skew)
    const ahead = r * (1 - 0.5 * skew)
    // An empty meter lights nothing, where a slider at 0 still lights its first bar.
    const lit = readOnly && (reduce ? target.get() : head.get()) < 0.5 ? -1 : Math.round(h)
    const { pos, amp: pAmp } = pulse.current
    const flat = !force && amp < FLAT && lastAmp.current < FLAT && pAmp < FLAT && lastPulse.current < FLAT
    const pr = reach * 0.85
    for (let i = 0; i < bars; i++) {
      const el = barEls.current[i]
      if (!el) continue
      const on = i <= lit ? 'true' : 'false'
      if (el.dataset.on !== on) el.dataset.on = on
      if (flat) continue
      const d = i - h
      const R = d * dir < 0 ? behind : ahead
      const own = Math.abs(d) < R ? amp * Math.cos((Math.PI * d) / (2 * R)) ** 2 : 0
      const dp = i - pos
      const ride = pAmp > 0 && Math.abs(dp) < pr ? pAmp * Math.cos((Math.PI * dp) / (2 * pr)) ** 2 : 0
      const lift = Math.max(own, ride)
      el.style.transform = `scaleY(${rest + lift * (1 - rest)})`
      const crest = crestEls.current[i]
      if (crest) crest.style.opacity = String(lift)
    }
    lastAmp.current = amp
    lastPulse.current = pAmp
  }
  const paintRef = useRef(paint)
  paintRef.current = paint
  const run = useCallback(() => paintRef.current(), [])
  const schedule = useCallback(() => frame.render(run, false, true), [run])
  useMotionValueEvent(head, 'change', schedule)
  useMotionValueEvent(speed, 'change', schedule)
  useLayoutEffect(() => {
    paintRef.current(true)
  })

  const commit = (next: number) => {
    const clean = snap(next, min, max, step)
    if (clean === latest.current) return
    latest.current = clean
    if (valueProp === undefined) setInner(clean)
    onChange?.(clean)
  }
  const commitFromX = (x: number) => {
    const track = trackRef.current
    if (!track) return
    const rect = track.getBoundingClientRect()
    if (!rect.width) return
    let ratio = clamp((x - rect.left) / rect.width, 0, 1)
    if (getComputedStyle(track).direction === 'rtl') ratio = 1 - ratio
    commit(min + ratio * (max - min))
  }
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || pointerId.current !== null) return
    pointerId.current = e.pointerId
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* the pointer is gone already */
    }
    rootRef.current?.removeAttribute('data-instant')
    handleRef.current?.focus({ preventScroll: true })
    commitFromX(e.clientX)
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId === pointerId.current) commitFromX(e.clientX)
  }
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerId.current) return
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* already released */
    }
    pointerId.current = null
  }
  const onKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    const jumps: Record<string, number> = {
      ArrowRight: value + step,
      ArrowUp: value + step,
      ArrowLeft: value - step,
      ArrowDown: value - step,
      PageUp: value + step * 10,
      PageDown: value - step * 10,
      Home: min,
      End: max,
    }
    if (!(e.key in jumps)) return
    e.preventDefault()
    const clean = snap(jumps[e.key], min, max, step)
    const p = toPct(clean, min, max)
    rootRef.current?.setAttribute('data-instant', 'true')
    head.jump(p)
    speed.jump(0)
    target.jump(p)
    commit(clean)
  }

  const barNodes = useMemo(() => {
    barEls.current.length = bars
    crestEls.current.length = bars
    return Array.from({ length: bars }, (_, i) => (
      <span
        key={i}
        ref={(el) => {
          barEls.current[i] = el
        }}
        className="wake-slider__bar"
      >
        {crestColor ? (
          <span
            ref={(el) => {
              crestEls.current[i] = el
            }}
            className="wake-slider__crest"
          />
        ) : null}
      </span>
    ))
  }, [bars, crestColor])

  // A meter that has a name is announced with its figure; one without is decoration.
  const meterProps = readOnly
    ? ariaLabel
      ? { role: 'meter', 'aria-label': ariaLabel, 'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': value, 'aria-valuetext': format(value) }
      : { 'aria-hidden': true as const }
    : {}

  return (
    <div
      ref={rootRef}
      className={`wake-slider${readOnly ? ' wake-slider--static' : ''}${className ? ` ${className}` : ''}`}
      aria-disabled={disabled || undefined}
      data-value={readOnly ? value : undefined}
      {...meterProps}
      style={
        {
          '--ws-fill': fillColor,
          '--ws-track': trackColor,
          '--ws-crest': crestColor || fillColor,
          '--ws-height': `${height}px`,
          '--ws-gap': `${gap}px`,
          '--ws-rest': rest,
        } as CSSProperties
      }
    >
      <div
        ref={trackRef}
        className="wake-slider__track"
        {...(readOnly ? {} : { onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag, onLostPointerCapture: endDrag })}
      >
        {barNodes}
        {!readOnly && (
          <button
            ref={handleRef}
            type="button"
            role="slider"
            className="wake-slider__handle"
            tabIndex={disabled ? -1 : 0}
            aria-label={ariaLabel ?? 'Value'}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={value}
            aria-valuetext={format(value)}
            aria-disabled={disabled || undefined}
            onKeyDown={onKeyDown}
          />
        )}
      </div>
      {showValue ? (
        <span className="wake-slider__value" aria-hidden="true">
          {format(value)}
        </span>
      ) : null}
    </div>
  )
}
