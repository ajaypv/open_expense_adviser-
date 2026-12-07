import { useState, type KeyboardEvent } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { CARD } from '@/lib/look'
import { haptics } from '../../../core/haptics'
import type { AppData } from '../../../data/health'
import { currentWalking, stepGoal } from '../../../data/walking'
import { useSeen } from '../../../../ui/motion'
import { useVersion } from '../../kit/useVersion'
import { stepsOn } from './homeData'

const BAR_H = 112
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: 'long' })

const sum = (xs: (number | null)[]) => xs.reduce<number>((a, v) => a + (v ?? 0), 0)
const count = (xs: (number | null)[]) => xs.filter((v) => v !== null && v > 0).length

/**
 * The last seven days of steps as rounded bars: a dashed line at the step goal, the day picked (today to begin with) in full colour with its
 * number in a bubble over it, the average of the days that have a reading as the big figure, and a pill for how that compares with the week
 * before. Tap or drag along the bars, or use the arrow keys, to pick another day. The bars rise once, when they come into view.
 */
export function OverviewWeek({ data }: { data: AppData }) {
  useVersion()
  const [watch, seen] = useSeen(0.2)
  const [picked, setPicked] = useState<number | null>(null)
  const goal = stepGoal()
  const walk = currentWalking()
  const today = new Date()

  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(today)
    d.setDate(today.getDate() - (13 - i))
    return d
  })
  const all = days.map((d) => stepsOn(data, d, today))
  const week = all.slice(7)
  const before = all.slice(0, 7)
  if (!walk && count(week) === 0) return null

  const avg = count(week) ? Math.round(sum(week) / count(week)) : 0
  const prev = count(before) ? sum(before) / count(before) : 0
  const change = prev > 0 && avg > 0 ? Math.round(((avg - prev) / prev) * 100) : null

  const last = week.length - 1
  const sel = picked ?? last
  const top = Math.max(goal * 1.15, ...week.map((v) => v ?? 0))
  const px = (v: number | null) => (v ? Math.max(10, (v / top) * BAR_H) : 0)

  const pick = (i: number) => {
    const at = Math.min(last, Math.max(0, i))
    if (at !== sel) haptics.select()
    setPicked(at)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const moves: Record<string, number> = { ArrowLeft: sel - 1, ArrowRight: sel + 1, Home: 0, End: last }
    if (!(e.key in moves)) return
    e.preventDefault()
    pick(moves[e.key])
  }

  const selDay = days[7 + sel]
  const selSteps = week[sel]
  const words = `${weekdayLong.format(selDay)}: ${selSteps === null ? 'no reading' : `${selSteps.toLocaleString()} steps`}`

  return (
    <section aria-label="This week" className="mt-8">
      <h2 className="mb-2 min-w-0 truncate text-[1.375rem] font-medium leading-tight text-ink">This week</h2>
      <Card className={`${CARD} gap-0`}>
        <CardContent className="px-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[0.8125rem] text-ink-2">Daily average</p>
              <p className="num mt-0.5 flex items-baseline gap-1.5 leading-none">
                <span className="text-[2.25rem] font-semibold tracking-tight text-ink">{avg.toLocaleString()}</span>
                <span className="text-ink-2">steps</span>
              </p>
            </div>
            {change !== null && (
              <span
                className="shrink-0 rounded-full px-3 py-1 text-[0.8125rem] font-semibold"
                style={{
                  color: change >= 0 ? 'var(--pin-good)' : 'var(--ink-2)',
                  background: `color-mix(in oklab, ${change >= 0 ? 'var(--pin-good)' : 'var(--ink-2)'} 15%, transparent)`,
                }}
              >
                {change >= 0 ? '↑ +' : '↓ −'}
                {Math.abs(change)}% vs last week
              </span>
            )}
          </div>

          <div
            ref={watch}
            role="group"
            aria-label="Steps for the last seven days"
            aria-roledescription="bar chart"
            tabIndex={0}
            onKeyDown={onKeyDown}
            onPointerDown={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              pick(Math.floor(((e.clientX - box.left) / box.width) * week.length))
            }}
            onPointerMove={(e) => {
              if (e.buttons === 0) return
              const box = e.currentTarget.getBoundingClientRect()
              pick(Math.floor(((e.clientX - box.left) / box.width) * week.length))
            }}
            className="relative mt-8 touch-pan-y outline-offset-4 focus-visible:outline-2 focus-visible:outline-ink"
          >
            <div className="relative flex items-end justify-between gap-2" style={{ height: BAR_H }}>
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ink-2/50" style={{ bottom: (goal / top) * BAR_H }} />
              {week.map((v, i) => {
                const on = i === sel
                return (
                  <div key={i} className="relative flex h-full flex-1 items-end justify-center">
                    <i
                      className="block w-full max-w-[2.25rem] rounded-full transition-[height,background-color] duration-700 ease-out motion-reduce:transition-none"
                      style={{
                        height: seen ? px(v) : 0,
                        minHeight: v ? undefined : 6,
                        // Quiet grey bars, and the day picked in the strong ink colour (white on dark), as in the design.
                        background: on ? 'var(--ink)' : v ? 'color-mix(in oklab, var(--ink) 9%, transparent)' : 'var(--line)',
                      }}
                    />
                    {on && selSteps !== null && (
                      <span
                        aria-hidden="true"
                        className="num pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-0.5 text-[0.75rem] font-semibold text-surface"
                        style={{ bottom: px(selSteps) + 8 }}
                      >
                        {selSteps.toLocaleString()}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
            <ul aria-hidden="true" className="mt-2 flex justify-between gap-2">
              {week.map((_, i) => (
                <li key={i} className={`flex-1 text-center text-[0.75rem] ${i === sel ? 'font-semibold text-ink' : 'text-ink-2'}`}>
                  {weekday.format(days[7 + i]).slice(0, 3)}
                </li>
              ))}
            </ul>
          </div>
          <p aria-live="polite" className="sr-only">
            {words}
          </p>
          <p className="mt-2 text-[0.8125rem] text-ink-2">Goal {goal.toLocaleString()} steps</p>
        </CardContent>
      </Card>
    </section>
  )
}
