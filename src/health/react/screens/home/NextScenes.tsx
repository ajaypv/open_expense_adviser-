import { useEffect, useRef, useState, type RefObject } from 'react'
import { useLive } from '../../../../ui/liveContext'

/**
 * The little moving pictures on the Next page, one for each thing in the day: a bowl that food drops into and stacks in, a capsule that is
 * thrown into a glass, a figure walking the way to the office, a barbell being lifted, a desk (and what to do away from it). They share the
 * water bottle's way of working: moved by a clock and a little physics (gravity, bounce, a spring), drawn straight to the SVG so React does
 * not redraw sixty times a second, run only while on screen, and still (but drawn) with reduced motion. They are pictures: hidden from a
 * screen reader, which is read the words beside them.
 */

const motionAllowed = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches === true
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const num = (n: number) => n.toFixed(1)

/** Calls `draw(seconds, dt)` every frame while `ref` is on screen. With no motion it draws once, at rest. */
function useFrame(ref: RefObject<Element | null>, draw: (seconds: number, dt: number) => void) {
  const fn = useRef(draw)
  fn.current = draw
  const live = useLive()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // Still, and drawn once, with reduced motion or when the card it is on is not the one in view.
    if (!motionAllowed() || !live) {
      fn.current(0, 0)
      return
    }
    let visible = typeof IntersectionObserver === 'undefined'
    let raf = 0
    let last = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const t = now / 1000
      const dt = last ? Math.min(t - last, 0.1) : 1 / 60
      last = t
      fn.current(t, dt)
    }
    const go = () => {
      if (!raf && visible) raf = requestAnimationFrame(tick)
    }
    const stop = () => {
      cancelAnimationFrame(raf)
      raf = 0
      last = 0
    }
    const io =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            (entries) => {
              visible = entries.some((e) => e.isIntersecting)
              if (visible) go()
              else stop()
            },
            { rootMargin: '60px' },
          )
    io?.observe(el)
    go()
    return () => {
      stop()
      io?.disconnect()
    }
  }, [ref, live])
}

const INK = 'var(--ink)'
const SOFT = 'color-mix(in srgb, var(--ink) 30%, transparent)'

// ---------------------------------------------------------------------------------------------------------------------------------------
// A figure made of lines, posed by a few numbers.

interface Pose {
  x: number
  y?: number
  /** Where it is in a stride, in radians. */
  phase?: number
  /** How far the arms and legs swing, 0 to 1. */
  amp?: number
  /** 1 faces right, -1 faces left. */
  face?: number
  /** 0 arms by the sides (swinging), 1 arms straight up. */
  up?: number
  /** Lean of the body, in degrees. */
  lean?: number
  /** Height of the whole figure above the floor, for a hop. */
  lift?: number
  /** Size, 1 for about 40 units tall. */
  s?: number
}

const parts = new WeakMap<SVGGElement, Record<string, SVGElement | null>>()
function poseFigure(g: SVGGElement | null, p: Pose) {
  if (!g) return
  let m = parts.get(g)
  if (!m) {
    m = {}
    g.querySelectorAll<SVGElement>('[data-p]').forEach((el) => (m![el.dataset.p!] = el))
    parts.set(g, m)
  }
  const { x, y = 0, phase = 0, amp = 0.8, face = 1, up = 0, lean = 0, lift = 0, s = 1 } = p
  g.setAttribute('transform', `translate(${num(x)} ${num(y - lift * s)}) scale(${face * s} ${s})`)
  const sw = Math.sin(phase) * amp
  const sw2 = Math.sin(phase + Math.PI) * amp
  const hip = { x: 0, y: -13 }
  const set = (name: string, x1: number, y1: number, x2: number, y2: number) => {
    const el = m![name]
    if (!el) return
    el.setAttribute('x1', num(x1))
    el.setAttribute('y1', num(y1))
    el.setAttribute('x2', num(x2))
    el.setAttribute('y2', num(y2))
  }
  // Legs: the foot swings forward and back and lifts as it passes.
  set('legA', hip.x, hip.y, sw * 9 - 3, -Math.max(0, Math.cos(phase)) * 3 * amp)
  set('legB', hip.x, hip.y, sw2 * 9 + 3, -Math.max(0, Math.cos(phase + Math.PI)) * 3 * amp)
  const sh = { x: Math.sin((lean * Math.PI) / 180) * 12, y: -26 }
  set('torso', hip.x, hip.y, sh.x, sh.y)
  set('armA', sh.x, sh.y + 1, sh.x + (up ? -5 : sw2 * 8 - 4), up ? -42 : -14)
  set('armB', sh.x, sh.y + 1, sh.x + (up ? 5 : sw * 8 + 4), up ? -42 : -14)
  m['head']?.setAttribute('cx', num(sh.x * 1.1))
  m['head']?.setAttribute('cy', num(-32))
}

function Figure({ color = INK, innerRef }: { color?: string; innerRef: RefObject<SVGGElement | null> }) {
  return (
    <g ref={innerRef} fill="none" strokeWidth="3" strokeLinecap="round" style={{ stroke: color }}>
      <line data-p="legA" />
      <line data-p="legB" />
      <line data-p="torso" />
      <line data-p="armA" />
      <line data-p="armB" />
      <circle data-p="head" r="5.2" strokeWidth="0" style={{ fill: color }} />
    </g>
  )
}

const frame = (children: React.ReactNode, ref: RefObject<SVGSVGElement | null>, w: number, h: number) => (
  <svg ref={ref} aria-hidden="true" viewBox={`0 0 ${w} ${h}`} className="block h-auto w-full overflow-visible">
    {children}
  </svg>
)

// ---------------------------------------------------------------------------------------------------------------------------------------
// Food: balls drop into a bowl, bounce, and stack.

const LANES = 6
const MAX_BALLS = 16
const BALL_COLOURS = ['#e0523f', '#d9730d', '#3b82c4', '#3ec486']

interface Ball {
  x: number
  y: number
  vy: number
  r: number
  lane: number
  c: string
  settled: boolean
}

/** A bowl that fills as the day's food is logged: a ball for each share of the day's calories drops in, bounces and stacks. */
export function BowlScene({ fraction, steaming }: { fraction: number; steaming?: boolean }) {
  const svg = useRef<SVGSVGElement>(null)
  const circles = useRef<(SVGCircleElement | null)[]>([])
  const steam = useRef<SVGGElement>(null)
  const want = useRef(0)
  want.current = fraction <= 0 ? 0 : clamp(Math.round(fraction * 18), 1, MAX_BALLS)
  const state = useRef({ balls: [] as Ball[], counts: Array<number>(LANES).fill(0), next: 0 })
  const FLOOR = 94
  const R = 7.2
  const laneX = (l: number) => 62 + l * 15.2

  useFrame(svg, (t, dt) => {
    const s = state.current
    const still = dt === 0
    // More or fewer balls than there should be: add one now and then from the top, or take the last one away.
    if (still) {
      while (s.balls.length < want.current) {
        const lane = s.counts.indexOf(Math.min(...s.counts))
        s.balls.push({ x: laneX(lane), y: FLOOR - R - s.counts[lane] * R * 1.7, vy: 0, r: R, lane, c: BALL_COLOURS[s.balls.length % BALL_COLOURS.length], settled: true })
        s.counts[lane]++
      }
    } else if (s.balls.length < want.current && t >= s.next) {
      const lane = s.counts.indexOf(Math.min(...s.counts))
      s.balls.push({ x: laneX(lane) + (Math.random() - 0.5) * 4, y: -12, vy: 40, r: R, lane, c: BALL_COLOURS[s.balls.length % BALL_COLOURS.length], settled: false })
      s.next = t + 0.16
    }
    while (s.balls.length > want.current) {
      const b = s.balls.pop()!
      if (b.settled) s.counts[b.lane] = Math.max(0, s.counts[b.lane] - 1)
    }
    for (const b of s.balls) {
      if (b.settled) continue
      b.vy += 900 * dt
      b.y += b.vy * dt
      const floor = FLOOR - b.r - s.counts[b.lane] * b.r * 1.7
      if (b.y >= floor) {
        b.y = floor
        b.vy = -b.vy * 0.38
        if (Math.abs(b.vy) < 28) {
          b.vy = 0
          b.settled = true
          s.counts[b.lane]++
        }
      }
    }
    for (let i = 0; i < MAX_BALLS; i++) {
      const el = circles.current[i]
      const b = s.balls[i]
      if (!el) continue
      if (!b) {
        el.setAttribute('opacity', '0')
        continue
      }
      el.setAttribute('cx', num(b.x))
      el.setAttribute('cy', num(b.y))
      el.setAttribute('r', num(b.r))
      el.setAttribute('fill', b.c)
      el.setAttribute('opacity', '1')
    }
    // Steam from a bowl that is waiting to be eaten.
    if (steam.current) {
      steam.current.setAttribute('opacity', steaming ? '1' : '0')
      steam.current.setAttribute('transform', `translate(0 ${num(Math.sin(t * 1.4) * 2)})`)
    }
  })

  return frame(
    <>
      <defs>
        <clipPath id="bowl-in">
          <rect x="0" y="-30" width="200" height="92" />
          <path d="M46 62H154C154 92 130 102 100 102C70 102 46 92 46 62Z" />
        </clipPath>
      </defs>
      <ellipse cx="100" cy="104" rx="62" ry="4" style={{ fill: 'color-mix(in srgb, var(--ink) 10%, transparent)' }} />
      <path d="M46 62H154C154 92 130 102 100 102C70 102 46 92 46 62Z" style={{ fill: 'var(--surface)' }} />
      <g clipPath="url(#bowl-in)">
        {Array.from({ length: MAX_BALLS }, (_, i) => (
          <circle key={i} ref={(el) => void (circles.current[i] = el)} r="7" cx="0" cy="-20" opacity="0" />
        ))}
      </g>
      <path d="M46 62H154C154 92 130 102 100 102C70 102 46 92 46 62" fill="none" strokeWidth="2.2" strokeLinejoin="round" style={{ stroke: INK }} />
      <path d="M44 62H156" strokeWidth="3" strokeLinecap="round" style={{ stroke: INK }} />
      <path d="M58 70C60 84 70 92 84 95" fill="none" stroke="white" strokeOpacity="0.5" strokeWidth="2.4" strokeLinecap="round" />
      <g ref={steam} fill="none" strokeLinecap="round" strokeWidth="2" opacity="0" style={{ stroke: SOFT }}>
        <path d="M84 52C80 44 88 40 84 32M100 50C96 42 104 38 100 28M116 52C112 44 120 40 116 32" />
      </g>
    </>,
    svg,
    200,
    110,
  )
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Medicine: a capsule that bobs, and is thrown into a glass of water when it is taken.

/** A capsule waiting to be taken, and when it is, a throw in an arc into a glass with a splash. */
export function PillScene({ taken, color, doses, took }: { taken: boolean; color: string; doses: number; took: number }) {
  const svg = useRef<SVGSVGElement>(null)
  const pill = useRef<SVGGElement>(null)
  const ripple = useRef<SVGEllipseElement>(null)
  const water = useRef<SVGPathElement>(null)
  const was = useRef(taken)
  const flight = useRef(taken ? 99 : -1)
  const landed = useRef(-10)
  const takenNow = useRef(taken)
  takenNow.current = taken
  const GLASS = { x: 152, y: 62 }

  useFrame(svg, (t, dt) => {
    if (takenNow.current && !was.current) flight.current = 0
    was.current = takenNow.current
    let x: number
    let y: number
    let rot: number
    if (!takenNow.current) {
      flight.current = -1
      x = 58
      y = 46 + Math.sin(t * 2.2) * 4
      rot = -28 + Math.sin(t * 1.4) * 12
    } else {
      if (flight.current >= 0 && flight.current < 1) {
        flight.current = Math.min(1, flight.current + dt / 0.85)
        if (flight.current >= 1) landed.current = t
      }
      const k = flight.current >= 1 ? 1 : flight.current
      x = 58 + (GLASS.x - 58) * k
      y = 46 + (GLASS.y - 46) * k - Math.sin(Math.PI * k) * 40
      rot = -28 + k * 360 * 1.5
      if (k >= 1) {
        // In the glass: it bobs on the water.
        y = GLASS.y + Math.sin(t * 2) * 1.2
        rot = 80
      }
    }
    pill.current?.setAttribute('transform', `translate(${num(x)} ${num(y)}) rotate(${num(rot)})`)
    // The splash as it lands: a ring that opens and fades.
    if (ripple.current) {
      const s = clamp((t - landed.current) / 1.1, 0, 1)
      ripple.current.setAttribute('rx', num(8 + s * 18))
      ripple.current.setAttribute('ry', num(1.5 + s * 3.5))
      ripple.current.setAttribute('opacity', num(s < 1 ? (1 - s) * 0.75 : 0))
    }
    water.current?.setAttribute('d', `M141 ${num(66 + Math.sin(t * 2.4) * 0.8)}Q148 ${num(63 + Math.sin(t * 2.4 + 1) * 1.2)} 155 ${num(66 + Math.sin(t * 2.4 + 2) * 0.8)}T169 ${num(66 + Math.sin(t * 2.4) * 0.8)}V88H141Z`)
  })

  return frame(
    <>
      <ellipse cx="100" cy="104" rx="80" ry="3.5" style={{ fill: 'color-mix(in srgb, var(--ink) 10%, transparent)' }} />
      {/* The glass, with water in it. */}
      <path d="M138 50L142 100H168L172 50Z" style={{ fill: 'var(--surface)' }} />
      <clipPath id="glass-in">
        <path d="M138 50L142 100H168L172 50Z" />
      </clipPath>
      <g clipPath="url(#glass-in)">
        <path ref={water} fill="var(--h-water)" fillOpacity="0.85" />
        <ellipse ref={ripple} cx={GLASS.x + 3} cy="66" rx="8" ry="1.5" fill="none" stroke="white" strokeWidth="1.4" opacity="0" />
      </g>
      <path d="M138 50L142 100H168L172 50" fill="none" strokeWidth="2.2" strokeLinejoin="round" style={{ stroke: INK }} />
      {/* The capsule: two halves. */}
      <g ref={pill}>
        <rect x="-11" y="-5.5" width="11" height="11" rx="5.5" style={{ fill: color }} />
        <rect x="-5.5" y="-5.5" width="11.5" height="11" style={{ fill: color }} />
        <rect x="0" y="-5.5" width="11" height="11" rx="5.5" style={{ fill: 'white', stroke: INK, strokeWidth: 1.4 }} />
        <rect x="-11" y="-5.5" width="22" height="11" rx="5.5" fill="none" strokeWidth="1.4" style={{ stroke: INK }} />
      </g>
      {/* Today's doses, as small capsules: filled for each one taken. */}
      {Array.from({ length: Math.min(doses, 6) }, (_, i) => (
        <rect key={i} x={26 + i * 18} y="88" width="12" height="6" rx="3" strokeWidth="1.2" style={{ stroke: INK, fill: i < took ? color : 'transparent' }} />
      ))}
    </>,
    svg,
    200,
    110,
  )
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Walking: a figure on a path between two places.

function Home({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 66)`} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" style={{ stroke: INK }}>
      <path d="M-11 0V-13L0 -22L11 -13V0Z" style={{ fill: 'var(--surface)' }} />
      <path d="M-3 0V-8H3V0" />
    </g>
  )
}
function Office({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 66)`} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" style={{ stroke: INK }}>
      <rect x="-11" y="-30" width="22" height="30" rx="2" style={{ fill: 'var(--surface)' }} />
      <path d="M-6 -24H-3M3 -24H6M-6 -17H-3M3 -17H6M-6 -10H-3M3 -10H6" fill="none" />
      <path d="M-3 0V-5H3V0" fill="none" />
    </g>
  )
}
function Flag({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 66)`} fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: INK }}>
      <path d="M0 0V-26" />
      <path d="M0 -26H14L10 -21L14 -16H0" style={{ fill: 'var(--h-activity)' }} />
    </g>
  )
}

const X0 = 36
const X1 = 244

/**
 * A figure walking on a path. As the way to the office (`route`) it walks from home to the office again and again; as the day's steps it
 * walks to where the steps have got to, a flag at the goal, and keeps stepping on the spot beyond that. Footprints are left behind it.
 */
export function WalkScene({ mode, progress = 0, color }: { mode: 'route' | 'steps'; progress?: number; color: string }) {
  const svg = useRef<SVGSVGElement>(null)
  const fig = useRef<SVGGElement>(null)
  const prints = useRef<(SVGEllipseElement | null)[]>([])
  const at = useRef(0)
  const want = useRef(progress)
  want.current = clamp(progress, 0, 1)
  const PRINTS = 14

  useFrame(svg, (t, dt) => {
    let x: number
    if (mode === 'route') {
      const k = (t * 0.13) % 1
      x = X0 + k * (X1 - X0)
      at.current = k
    } else {
      // A spring to where the steps have got to.
      if (dt === 0) at.current = want.current
      else at.current += (want.current - at.current) * (1 - Math.exp(-dt * 2.2))
      x = X0 + at.current * (X1 - X0)
    }
    const phase = t * 8.5
    poseFigure(fig.current, { x, y: 66, phase, amp: 0.85, face: 1, lean: 6, lift: Math.abs(Math.sin(phase)) * 1.2, s: 1.45 })
    for (let i = 0; i < PRINTS; i++) {
      const el = prints.current[i]
      if (!el) continue
      const px = x - 14 - i * 13
      const on = px > X0 - 4
      el.setAttribute('cx', num(px))
      el.setAttribute('cy', i % 2 ? '69' : '65')
      el.setAttribute('opacity', num(on ? Math.max(0, 0.55 - i * 0.04) : 0))
    }
  })

  return frame(
    <>
      <path d={`M${X0 - 12} 66.5H${X1 + 12}`} fill="none" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" style={{ stroke: SOFT }} />
      <Home x={X0 - 18} />
      {mode === 'route' ? <Office x={X1 + 18} /> : <Flag x={X1 + 14} />}
      {Array.from({ length: PRINTS }, (_, i) => (
        <ellipse key={i} ref={(el) => void (prints.current[i] = el)} rx="2.4" ry="1.4" opacity="0" style={{ fill: color }} />
      ))}
      <Figure innerRef={fig} />
    </>,
    svg,
    280,
    84,
  )
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Gym: a barbell pressed overhead.

/** A figure pressing a barbell overhead, up and down, over and over. */
export function LiftScene({ color, done }: { color: string; done?: boolean }) {
  const svg = useRef<SVGSVGElement>(null)
  const fig = useRef<SVGGElement>(null)
  const bar = useRef<SVGGElement>(null)
  const REP = 2.8

  useFrame(svg, (t) => {
    const k = 0.5 - 0.5 * Math.cos(((t % REP) / REP) * Math.PI * 2)
    const lift = done ? 1 : k
    poseFigure(fig.current, { x: 100, y: 96, amp: 0, up: 1, lean: 0 })
    // The bar: from the shoulders to over the head. The arms follow it.
    const y = -26 - lift * 24
    bar.current?.setAttribute('transform', `translate(100 ${num(96 + y)})`)
    const arms = fig.current?.querySelectorAll<SVGElement>('[data-p="armA"],[data-p="armB"]')
    arms?.forEach((a, i) => {
      a.setAttribute('x2', num((i === 0 ? -1 : 1) * 18))
      a.setAttribute('y2', num(y + 0))
    })
  })

  return frame(
    <>
      <path d="M30 96.5H170" strokeWidth="2.5" strokeLinecap="round" style={{ stroke: SOFT }} />
      <g ref={bar}>
        <path d="M-34 0H34" strokeWidth="3.5" strokeLinecap="round" style={{ stroke: INK }} />
        <rect x="-42" y="-11" width="8" height="22" rx="2.5" style={{ fill: color }} />
        <rect x="-50" y="-8" width="7" height="16" rx="2.5" style={{ fill: color, fillOpacity: 0.65 }} />
        <rect x="34" y="-11" width="8" height="22" rx="2.5" style={{ fill: color }} />
        <rect x="43" y="-8" width="7" height="16" rx="2.5" style={{ fill: color, fillOpacity: 0.65 }} />
      </g>
      <Figure innerRef={fig} />
    </>,
    svg,
    200,
    110,
  )
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Office: a desk, and what to do away from it.

export type BreakIdea = 'desk' | 'walk' | 'stretch' | 'game'

/** The desk with its screen at work; or, away from it, a lap of the office on foot, a stretch, or a ball to keep up with a tap. */
export function DeskScene({ idea, color }: { idea: BreakIdea; color: string }) {
  const svg = useRef<SVGSVGElement>(null)
  const fig = useRef<SVGGElement>(null)
  const lines = useRef<(SVGRectElement | null)[]>([])
  const cursor = useRef<SVGRectElement>(null)
  const ball = useRef<SVGCircleElement>(null)
  const shadow = useRef<SVGEllipseElement>(null)
  const sim = useRef({ x: 140, y: 40, vx: 70, vy: 0 })
  const mode = useRef(idea)
  mode.current = idea
  const [taps, setTaps] = useState(0)
  const FLOOR = 90

  useFrame(svg, (t, dt) => {
    const m = mode.current
    if (m === 'desk') {
      // A person typing: the lines of the screen grow and start again, the cursor blinks, the shoulders move.
      poseFigure(fig.current, { x: 70, y: 90, amp: 0, lean: 8 + Math.sin(t * 7) * 1.5, face: 1, s: 1.35 })
      lines.current.forEach((el, i) => el?.setAttribute('width', num(8 + ((t * 18 + i * 17) % 44))))
      cursor.current?.setAttribute('opacity', Math.sin(t * 6) > 0 ? '1' : '0')
    } else if (m === 'walk') {
      // Back and forth across the floor, turning at each end.
      const span = 200
      const k = (t * 0.2) % 2
      const x = 40 + (k < 1 ? k : 2 - k) * span
      poseFigure(fig.current, { x, y: 90, phase: t * 8, amp: 0.85, face: k < 1 ? 1 : -1, lean: 6, s: 1.5 })
    } else if (m === 'stretch') {
      const k = 0.5 - 0.5 * Math.cos(t * 1.6)
      poseFigure(fig.current, { x: 140, y: 90, amp: 0, up: k > 0.35 ? 1 : 0, lean: Math.sin(t * 1.6) * 10, s: 1.5 })
    } else {
      // A ball with gravity and bounce; a tap sends it up again. The figure watches it.
      const s = sim.current
      if (dt > 0) {
        s.vy += 700 * dt
        s.y += s.vy * dt
        s.x += s.vx * dt
        if (s.y > FLOOR - 7) {
          s.y = FLOOR - 7
          s.vy = -Math.abs(s.vy) * 0.82
          if (Math.abs(s.vy) < 90) s.vy = -270
        }
        if (s.x < 14 || s.x > 266) {
          s.vx = -s.vx
          s.x = clamp(s.x, 14, 266)
        }
      }
      ball.current?.setAttribute('cx', num(s.x))
      ball.current?.setAttribute('cy', num(s.y))
      shadow.current?.setAttribute('cx', num(s.x))
      shadow.current?.setAttribute('rx', num(8 - clamp((FLOOR - s.y) / 14, 0, 5)))
      poseFigure(fig.current, { x: clamp(s.x - 34, 30, 250), y: 90, amp: 0, up: s.y < 62 ? 1 : 0, lean: 0, s: 1.5 })
    }
  })

  return (
    <div
      onPointerDown={() => {
        if (mode.current !== 'game') return
        const s = sim.current
        s.vy = -330
        s.vx = (Math.random() - 0.5) * 160
        setTaps((n) => n + 1)
      }}
    >
      {frame(
        <>
          <path d="M16 90.5H264" strokeWidth="2.5" strokeLinecap="round" style={{ stroke: SOFT }} />
          {idea === 'desk' && (
            <>
              {/* The desk and its screen. */}
              <rect x="108" y="40" width="74" height="44" rx="5" style={{ fill: 'var(--surface)', stroke: INK, strokeWidth: 2 }} />
              {[0, 1, 2, 3].map((i) => (
                <rect key={i} ref={(el) => void (lines.current[i] = el)} x="116" y={48 + i * 8} height="3.5" rx="1.75" width="20" style={{ fill: color }} fillOpacity={0.85 - i * 0.12} />
              ))}
              <rect ref={cursor} x="170" y="48" width="2.5" height="5" style={{ fill: INK }} />
              <path d="M138 84V90M152 84V90M124 90H166" fill="none" strokeWidth="2.2" strokeLinecap="round" style={{ stroke: INK }} />
              <path d="M196 90V74H236V90" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: INK }} />
              <rect x="202" y="62" width="12" height="12" rx="2" style={{ fill: color, fillOpacity: 0.85 }} />
            </>
          )}
          {idea === 'walk' && (
            <>
              <rect x="26" y="52" width="26" height="38" rx="3" style={{ fill: 'var(--surface)', stroke: SOFT, strokeWidth: 2 }} />
              <path d="M244 90V66M244 66C234 64 232 54 238 48M244 66C254 64 256 54 250 48M244 74C236 72 236 66 240 62" fill="none" strokeWidth="2.2" strokeLinecap="round" style={{ stroke: 'var(--h-activity)' }} />
            </>
          )}
          {idea === 'game' && (
            <>
              <ellipse ref={shadow} cx="140" cy="91" rx="8" ry="2" style={{ fill: 'color-mix(in srgb, var(--ink) 18%, transparent)' }} />
              <circle ref={ball} r="7" cx="140" cy="40" style={{ fill: color }} />
              <text x="268" y="16" textAnchor="end" fontSize="11" fontWeight="600" style={{ fill: INK }}>{taps > 0 ? `${taps} kicks` : 'Tap to kick'}</text>
            </>
          )}
          <Figure innerRef={fig} />
        </>,
        svg,
        280,
        100,
      )}
    </div>
  )
}
