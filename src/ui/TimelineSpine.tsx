import { memo, useId, type CSSProperties } from 'react'
import { parseLocalDate } from '../db/money'
import { riverPath } from './river'

/** Where the dot sits down the row, so the line runs from dot to dot. */
export const DOT_Y = '1.7rem'
/** How far below the top of the scrolling area a date stops when its day is scrolled past, and stays until the next day takes its place. */
export const STICK_TOP = '0.5rem'

/** One stretch of the line, from the dot of one day to the next, straight down and as wide as the money on it. */
function RiverBase({ from, to, wFrom, wTo, edge, top = DOT_Y, left = '50%' }: { from: string; to: string; wFrom: number; wTo: number; edge?: boolean; top?: string; left?: string }) {
  const id = useId().replace(/:/g, '')
  const d = riverPath(wFrom, edge ? wFrom : wTo)
  const end = edge ? from : to
  return (
    <span
      data-seg
      className="tl-river absolute w-6 -translate-x-1/2"
      style={{ top, left, bottom: edge ? 0 : `calc(${DOT_Y} * -1)`, '--from': from, '--to': end } as CSSProperties}
    >
      <svg aria-hidden="true" viewBox="0 0 24 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
        <path d={d} fill="var(--edge)" opacity="0.5" />
      </svg>
      {/* The coloured river is shown from the top down as far as the page has been scrolled; a bead of light rides its edge. */}
      <svg aria-hidden="true" viewBox="0 0 24 100" preserveAspectRatio="none" className="tl-fill absolute inset-0 size-full">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: from }} />
            <stop offset="1" style={{ stopColor: end }} />
          </linearGradient>
        </defs>
        <path d={d} fill={`url(#${id})`} />
      </svg>
      <span className="tl-head absolute size-3 rounded-full" />
    </span>
  )
}

let weekdayFormat: Intl.DateTimeFormat | undefined
const weekdayOf = (date: string) => (weekdayFormat ??= new Intl.DateTimeFormat(undefined, { weekday: 'short' })).format(parseLocalDate(date))
let longWeekdayFormat: Intl.DateTimeFormat | undefined
export const longWeekdayOf = (date: string) => (longWeekdayFormat ??= new Intl.DateTimeFormat(undefined, { weekday: 'long' })).format(parseLocalDate(date))
/** The day of the month, as a number. */
const dateOf = (date: string) => parseLocalDate(date).getDate()

/** A date as it sits in its dot: the weekday small over the number. */
export function DateChip({ date }: { date: string }) {
  return (
    <>
      <span data-weekday className="text-xs font-medium opacity-80">
        {weekdayOf(date)}
      </span>
      <span data-date className="mt-0.5 text-[1.0625rem] font-semibold tabular-nums">
        {dateOf(date)}
      </span>
    </>
  )
}

/**
 * The river and the dot beside a row. The dot is the date of the day, weekday over number. It is unlit until the line reaches
 * it as the page is scrolled, then fills in the colour for how much was spent on it; today's gives out a ring now and then, as a
 * ping. The river runs from this dot to the next, from one colour into the next's, and stops at the foot of the row when a month
 * heading comes next, which carries it on.
 *
 * The dot sticks: as the day is scrolled past (a long one, opened, can be taller than the screen) it stays at the top, riding the line,
 * until the next day's dot comes up and pushes it off. While it is stuck a pill opens out behind it with the date and the weekday in
 * words, so you can tell which day you are in (a browser that cannot tell when a thing is stuck leaves the dot as it is).
 */
export function Spine({ color, next, wFrom, wTo, today, edge, label, children }: { color: string; next: string | null; wFrom: number; wTo: number; today?: boolean; edge?: boolean; label?: { main: string; sub?: string }; children: React.ReactNode }) {
  return (
    <div aria-hidden="true" className="relative">
      {next !== null && <River from={color} to={next} wFrom={wFrom} wTo={wTo} edge={edge} />}
      <span data-stick className="tl-stick sticky z-10 mx-auto block size-[2.625rem]" style={{ top: STICK_TOP, marginTop: `calc(${DOT_Y} - 1.3125rem)` }}>
        {label && (
          <span data-pill className="tl-pill pointer-events-none absolute -inset-y-1 -left-1 flex items-center gap-1.5 whitespace-nowrap rounded-full bg-surface/90 pl-[3.25rem] pr-4 shadow-[0_0_0_1px_var(--ring)] backdrop-blur-md">
            <span className="font-semibold">{label.main}</span>
            {label.sub && <span className="text-ink-2">{label.sub}</span>}
          </span>
        )}
        {today && <span className="tl-ping absolute inset-0 rounded-full" style={{ color }} />}
        <span data-dot className="tl-dot relative flex size-[2.625rem] flex-col items-center justify-center rounded-full leading-none" style={{ '--c': color } as CSSProperties}>
          {children}
        </span>
      </span>
    </div>
  )
}

export const River = memo(RiverBase)
