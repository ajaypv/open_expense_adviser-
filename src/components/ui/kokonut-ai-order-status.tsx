"use client"

import { Check, Flag, Footprints, MessageCircle, UserRound } from "lucide-react"
import { AnimatePresence, MotionConfig, animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion } from "motion/react"
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Route card, after kokonutui's AI Order Status (MIT, kokonutui.com). It is the same card: a live figure that rolls when it changes, a
 * small map of dashed streets and a dithered park, a route that draws itself as the traveller moves along it, and a row for the person at
 * the end. Changes for this app: the courier is a walker, the shop is "you" and the home a flag, colours come from the app's tokens
 * (so it follows the app's own light and dark, not the `dark:` variant), and it is driven only from props: there is no demo that counts down
 * on a timer, since nothing here should run by itself.
 *
 * It plays once when it comes up (the streets draw in, the walker sets off along the route, the pins pop in, the park fades up, and a ripple
 * leaves the walker three times), and plays again when the map is touched.
 */
export interface RouteStop {
  /** The place. */
  title: string
  /** Under the title, small, with the id. */
  code: string
  /** The person at the other end: a host or a friend. */
  who: string
  detail: string
  /** The big figure, and its unit. */
  value: number
  unit: string
  /** How far along the route, 0 to 1. */
  progress: number
  /** The line above the figure. */
  caption: string
  /** The small label beside the live dot. */
  status: string
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/** An inline SVG of 1-bit pixels, used as a mask so any background colour shows through. */
function pixelMask(columns: number, rows: number, densityAt: (row: number) => number, cell: number): CSSProperties {
  let rects = ""
  for (let y = 0; y < rows; y++) {
    const on = Math.round(densityAt(y) * 16)
    for (let x = 0; x < columns; x++) {
      if (BAYER[(y % 4) * 4 + (x % 4)] < on) rects += `<rect x='${x}' y='${y}' width='1' height='1'/>`
    }
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${columns}' height='${rows}' shape-rendering='crispEdges'>${rects}</svg>`
  const image = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  const size = `${columns * cell}px ${rows * cell}px`
  return { maskImage: image, WebkitMaskImage: image, maskSize: size, WebkitMaskSize: size, maskPosition: "left bottom", WebkitMaskPosition: "left bottom" }
}

const PARK_ROWS = 28
const PARK_DITHER: CSSProperties = { ...pixelMask(4, PARK_ROWS, (row) => 0.06 + (row / PARK_ROWS) * 0.44, 2), maskRepeat: "repeat-x", WebkitMaskRepeat: "repeat-x" }

const STREETS = [
  { d: "M0 48 H320", w: 6 },
  { d: "M96 0 V96", w: 5 },
  { d: "M200 0 L250 96", w: 5 },
  { d: "M0 14 L140 4", w: 4 },
]
const W = 320
const H = 96
const ROUTE = "M28 70 C 72 70, 82 30, 128 30 S 182 72, 226 64 S 270 26, 292 26"
const START = { x: 28, y: 70 }
const END = { x: 292, y: 26 }

export default function RouteCard({
  stop,
  arrived = false,
  onMessage,
  messageLabel = "Message",
  className,
}: {
  stop: RouteStop
  arrived?: boolean
  onMessage?: () => void
  messageLabel?: string
  className?: string
}) {
  const reduce = useReducedMotion()
  const progress = useMotionValue(0)
  const [replay, setReplay] = useState(0)
  const x = useMotionValue(START.x)
  const y = useMotionValue(START.y)
  const pathRef = useRef<SVGPathElement>(null)

  // The traveller glides to each new position you report.
  useEffect(() => {
    // From the start on the first showing and on a replay; from where it is when a new position is reported.
    if (replay > 0) progress.set(0)
    const fromStart = progress.get() < 0.02
    const controls = animate(progress, arrived ? 1 : stop.progress, { duration: reduce ? 0 : fromStart ? 1.8 : 0.8, delay: reduce || !fromStart ? 0 : 0.5, ease: EASE_OUT })
    return () => controls.stop()
  }, [arrived, stop.progress, progress, reduce, replay])

  const place = (v: number) => {
    const path = pathRef.current
    if (!path) return
    const point = path.getPointAtLength(v * path.getTotalLength())
    x.set(point.x)
    y.set(point.y)
  }
  useMotionValueEvent(progress, "change", place)
  useLayoutEffect(() => place(progress.get()), []) // eslint-disable-line react-hooks/exhaustive-deps -- places once on mount

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className={cn("ai-scope w-full rounded-[1.75rem] bg-[var(--ink)]/[0.045] p-1", className)}
        data-state={arrived ? "arrived" : "on-the-way"}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: EASE_OUT }}
      >
        <div className="flex h-8 items-center justify-between px-3 text-xs text-ink-2">
          <span className="truncate">
            <span className="font-medium text-ink">{stop.title}</span> · {stop.code}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            <span className={cn("size-1.5 rounded-full transition-colors duration-300", arrived ? "bg-[var(--c-live)]" : "bg-[var(--c-accent)]")} />
            {arrived ? "There" : stop.status}
          </span>
        </div>

        <div className="overflow-hidden rounded-[1.5rem] bg-surface shadow-[0_0_0_1px_var(--ring)]">
          <div className="flex items-end justify-between gap-3 px-4 pt-3.5">
            <div className="min-w-0">
              <p className="text-xs text-ink-2">{stop.caption}</p>
              <div className="mt-0.5 h-8 overflow-hidden text-[1.625rem] font-semibold tracking-tight text-ink">
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.span
                    animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                    className="block leading-8"
                    exit={{ y: -14, opacity: 0, filter: "blur(2px)" }}
                    initial={{ y: 14, opacity: 0, filter: "blur(2px)" }}
                    key={arrived ? "done" : stop.value}
                    transition={{ duration: 0.3, ease: EASE_OUT }}
                  >
                    {arrived ? (
                      "You are there"
                    ) : (
                      <>
                        <span className="tabular-nums">{stop.value}</span>
                        <span className="ml-1 text-[0.9375rem] font-medium tracking-normal text-ink-2">{stop.unit}</span>
                      </>
                    )}
                  </motion.span>
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Touch the map to watch it again. */}
          <div
            key={replay}
            className="relative mt-2 cursor-pointer"
            role="button"
            tabIndex={0}
            aria-label="Play the route again"
            onClick={() => setReplay((n) => n + 1)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault()
                setReplay((n) => n + 1)
              }
            }}
          >
            {/* A dithered park, so the map has texture without a tile service. */}
            <motion.span
              aria-hidden="true"
              className="absolute bg-[var(--c-live)]/70"
              style={{ ...PARK_DITHER, left: "32.5%", top: "58%", width: "26%", height: "42%" }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.7, ease: EASE_OUT }}
            />
            <svg aria-hidden="true" className="block h-auto w-full" viewBox={`0 0 ${W} ${H}`}>
              <g stroke="var(--ink)" strokeOpacity="0.06" strokeLinecap="round">
                {STREETS.map((s, i) => (
                  <motion.path key={s.d} d={s.d} strokeWidth={s.w} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, delay: 0.1 + i * 0.12, ease: "easeOut" }} />
                ))}
              </g>
              <motion.path
                d={ROUTE}
                fill="none"
                ref={pathRef}
                stroke="var(--ink)"
                strokeOpacity="0.25"
                strokeDasharray="2 5"
                strokeLinecap="round"
                strokeWidth="2"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.3 }}
              />
              <motion.path
                d={ROUTE}
                fill="none"
                strokeLinecap="round"
                strokeWidth="2.5"
                style={{ pathLength: progress, stroke: arrived ? "var(--c-live)" : "var(--c-accent)" }}
              />
              <Pin x={START.x} y={START.y} delay={0.3}>
                <UserRound height={11} width={11} x={-5.5} y={-5.5} />
              </Pin>
              <Pin done={arrived} x={END.x} y={END.y} delay={0.55}>
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.g animate={{ opacity: 1 }} exit={{ opacity: 0 }} initial={{ opacity: 0 }} key={arrived ? "check" : "flag"} transition={{ duration: 0.2, delay: arrived ? 0.15 : 0 }}>
                    {arrived ? <Check height={12} strokeWidth={3} width={12} x={-6} y={-6} /> : <Flag height={11} width={11} x={-5.5} y={-5.5} />}
                  </motion.g>
                </AnimatePresence>
              </Pin>
              <AnimatePresence>
                {!arrived && (
                  <motion.g exit={{ opacity: 0 }} style={{ x, y }}>
                    <circle r="18" fill="var(--c-accent)" fillOpacity="0.15" />
                    {/* A ripple leaves the walker, like a drop in water: three times, once it has set off. */}
                    <motion.circle
                      r="14"
                      fill="none"
                      stroke="var(--c-accent)"
                      strokeWidth="1.5"
                      initial={{ r: 14, opacity: 0 }}
                      animate={{ r: 34, opacity: [0.6, 0] }}
                      transition={{ duration: 1.5, delay: 1, repeat: 2, repeatDelay: 0.3, ease: "easeOut" }}
                    />
                    <circle r="12" fill="var(--c-accent)" stroke="var(--surface)" strokeWidth="2" />
                    <Footprints height={13} width={13} x={-6.5} y={-6.5} stroke="var(--c-accent-ink)" />
                  </motion.g>
                )}
              </AnimatePresence>
            </svg>
          </div>

          <div className="flex items-center gap-3 border-t border-[var(--line)] px-4 py-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--c-accent-soft)] text-xs font-semibold text-[var(--c-accent-text)]">
              {stop.who.slice(0, 1)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.84375rem] font-medium text-ink">{stop.who}</span>
              <span className="block truncate text-xs text-ink-2">{stop.detail}</span>
            </span>
            {onMessage && (
              <button
                className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[0.78rem] font-medium text-ink shadow-[0_0_0_1px_var(--ring)] transition-colors duration-150 active:bg-surface-2 focus-visible:outline-2 focus-visible:outline-[var(--c-accent)]"
                onClick={onMessage}
                type="button"
              >
                <MessageCircle aria-hidden="true" className="size-3.5" />
                {messageLabel}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </MotionConfig>
  )
}

function Pin({ x, y, done = false, delay = 0, children }: { x: number; y: number; done?: boolean; delay?: number; children: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 16, delay }} style={{ transformOrigin: "0px 0px" }}>
      <circle
        r="11"
        strokeWidth="1.5"
        style={{ transition: "fill 0.5s, stroke 0.5s" }}
        fill={done ? "var(--c-live)" : "var(--surface)"}
        stroke={done ? "var(--c-live)" : "color-mix(in oklab, var(--ink) 25%, transparent)"}
      />
      <g style={{ color: done ? "#fff" : "var(--ink-2)", transition: "color 0.5s" }} stroke="currentColor">
        {children}
      </g>
      </motion.g>
    </g>
  )
}
