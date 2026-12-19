import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion } from 'motion/react'
import './springCheck.css'

const VISUAL_DURATION = 0.2
const RULE_END = 0.84
const SWELL = 0.35
/** The tick (Hugeicons "tick-02"), so the icon package is not needed for one stroke. */
const TICK_PATH = 'M5 14L8.5 17.5L19 6.5'
const ORIGIN = { left: 'left center', center: 'center', right: 'right center', none: 'left center' } as const

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const zetaOf = (bounce: number) => (bounce <= 0 ? 1 : -Math.log(bounce) / Math.sqrt(Math.PI ** 2 + Math.log(bounce) ** 2))

/** What each part looks like at a point `t` on the spring (0 unchecked, 1 checked, past 1 while it swells). */
const readings = (t: number, doneOpacity: number, strikeLag: number) => {
  const held = clamp01(t)
  return {
    fill: `scale(${Math.max(t, 0)})`,
    box: `scale(${1 + SWELL * Math.max(0, t - 1)})`,
    tick: 1 - held,
    word: 1 - (1 - doneOpacity) * held,
    rule: `scaleX(${clamp01((held - strikeLag) / (RULE_END - strikeLag))})`,
  }
}

export interface SpringCheckProps {
  label?: ReactNode
  checked?: boolean
  defaultChecked?: boolean
  onChange?: (checked: boolean) => void
  disabled?: boolean
  /** Ink: the label, the ring, the rule and the focus outline. Any CSS colour, including a `var(--…)`. */
  color?: string
  /** The fill that swells out of the box centre. */
  fillColor?: string
  /** Stroke of the tick drawn over the fill. */
  checkColor?: string
  boxSize?: number
  boxRadius?: number
  fontSize?: number
  /** How far the fill swells past full. 0 arrives dead, 0.5 rebounds twice. */
  bounce?: number
  /** Where on the spring the rule starts: 0 wipes with the fill, 0.4 waits for the tick. */
  strikeLag?: number
  /** How much ink the words keep once checked. */
  doneOpacity?: number
  strike?: 'left' | 'center' | 'right' | 'none'
  ariaLabel?: string
  className?: string
}

/**
 * A check box that swells out of its middle on a spring, draws its tick, and strikes the words through, left to right. From the keyboard or
 * a change from outside it jumps; from a tap it springs. Reduced motion jumps always.
 */
export function SpringCheck({
  label = 'Ship the build',
  checked,
  defaultChecked = false,
  onChange,
  disabled = false,
  color = '#ffffff',
  fillColor = '#ffffff',
  checkColor = '#0b0b0f',
  boxSize = 28,
  boxRadius = 9,
  fontSize = 18,
  bounce = 0.2,
  strikeLag = 0.12,
  doneOpacity = 0.42,
  strike = 'left',
  ariaLabel,
  className = '',
}: SpringCheckProps) {
  const controlled = checked !== undefined
  const [inner, setInner] = useState(defaultChecked)
  const on = controlled ? checked : inner
  const reduce = useReducedMotion()

  const t = useMotionValue(on ? 1 : 0)
  const viaPointer = useRef(false)
  const instant = useRef(false)
  const rowRef = useRef<HTMLButtonElement>(null)
  const boxRef = useRef<HTMLSpanElement>(null)
  const fillRef = useRef<HTMLSpanElement>(null)
  const tickRef = useRef<SVGPathElement>(null)
  const wordRef = useRef<HTMLSpanElement>(null)
  const ruleRef = useRef<HTMLSpanElement>(null)
  const cfg = useRef({ doneOpacity, strikeLag })
  cfg.current = { doneOpacity, strikeLag }

  // The spring writes straight to the parts, not through React, so a frame is not a render.
  const write = (value: number) => {
    const r = readings(value, cfg.current.doneOpacity, cfg.current.strikeLag)
    if (fillRef.current) fillRef.current.style.transform = r.fill
    if (boxRef.current) boxRef.current.style.transform = r.box
    if (tickRef.current) tickRef.current.style.strokeDashoffset = String(r.tick)
    if (wordRef.current) wordRef.current.style.opacity = String(r.word)
    if (ruleRef.current) ruleRef.current.style.transform = r.rule
  }
  useMotionValueEvent(t, 'change', write)
  useLayoutEffect(() => {
    write(t.get())
  })

  useEffect(() => {
    const target = on ? 1 : 0
    if (reduce || instant.current) {
      instant.current = false
      t.jump(target)
      return undefined
    }
    if (t.get() === target && t.getVelocity() === 0) return undefined
    const controls = animate(t, target, { type: 'spring', visualDuration: VISUAL_DURATION, bounce: 1 - zetaOf(bounce) })
    return () => controls.stop()
  }, [on, reduce, bounce, t])

  const handlePointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 || disabled) return
    viaPointer.current = true
    if (!reduce && rowRef.current) rowRef.current.dataset.pressed = ''
  }
  const handlePointerUp = () => {
    if (rowRef.current) delete rowRef.current.dataset.pressed
  }
  const handlePointerCancel = () => {
    viaPointer.current = false
    handlePointerUp()
  }
  const toggle = () => {
    if (disabled) return
    instant.current = !viaPointer.current
    viaPointer.current = false
    const next = !on
    if (!controlled) setInner(next)
    onChange?.(next)
  }

  const r = readings(t.get(), doneOpacity, strikeLag)
  const ring = boxSize >= 24 ? 2 : 1.5
  const gap = Math.min(16, Math.max(8, Math.round(boxSize * 0.43)))
  const ruleHeight = Math.max(1.5, Math.round(fontSize / 6) / 2)

  return (
    <button
      ref={rowRef}
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`spring-check${className ? ` ${className}` : ''}`}
      style={
        {
          '--sc-ink': color,
          '--sc-fill': fillColor,
          '--sc-check': checkColor,
          '--sc-box': `${boxSize}px`,
          '--sc-radius': `${boxRadius}px`,
          '--sc-font': `${fontSize}px`,
          '--sc-ring': `${ring}px`,
          '--sc-gap': `${gap}px`,
          '--sc-row': `${Math.max(44, boxSize + 16)}px`,
          '--sc-rule': `${ruleHeight}px`,
          '--sc-origin': ORIGIN[strike] || ORIGIN.left,
        } as CSSProperties
      }
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerCancel}
      onClick={toggle}
    >
      <span className="spring-check__press">
        <span ref={boxRef} className="spring-check__box" style={{ transform: r.box }}>
          <span className="spring-check__ring" aria-hidden="true" />
          <span ref={fillRef} className="spring-check__fill" style={{ transform: r.fill }} />
          <svg className="spring-check__tick" viewBox="0 0 24 24" aria-hidden="true">
            <path ref={tickRef} d={TICK_PATH} pathLength={1} strokeDasharray={1} style={{ strokeDashoffset: r.tick }} />
          </svg>
        </span>
      </span>
      <span className="spring-check__label">
        <span ref={wordRef} className="spring-check__word" style={{ opacity: r.word }}>
          {label}
        </span>
        {strike !== 'none' ? <span ref={ruleRef} className="spring-check__rule" aria-hidden="true" style={{ transform: r.rule }} /> : null}
      </span>
    </button>
  )
}
