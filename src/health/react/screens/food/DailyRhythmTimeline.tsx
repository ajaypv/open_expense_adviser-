/**
 * Compact Horizontal Daily Routine Timeline for the Food tab:
 * - Collapsed (default): sleek horizontal timeline line with mini energy wave,
 *   icon pins + short time labels, live "Now" indicator, and tap-to-expand chevron.
 * - Expanded (full-screen sheet): horizontal graph at top + full step-by-step
 *   Wake -> Sleep vertical timeline with notes & live emerald checkmarks below.
 */
import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  RiArrowRightSLine,
  RiCapsuleLine,
  RiCheckLine,
  RiCloseLine,
  RiCupLine,
  RiDropLine,
  RiLeafLine,
  RiMoonLine,
  RiRestaurantLine,
  RiSunLine,
} from '@remixicon/react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { haptics } from '../../../core/haptics'
import type { FoodEntry } from '../../../data/food'

type RhythmIcon = 'sun' | 'water' | 'meal' | 'tea' | 'green' | 'supplement' | 'moon'

interface RhythmStep {
  id: string
  time: string
  short: string
  atH: number
  startH: number
  endH: number
  title: string
  note: string
  icon: RhythmIcon
  color: string
  kind: 'meal' | 'water' | 'habit'
}

const START_H = 6.5
const END_H = 22.5
const SPAN_H = END_H - START_H

const STEPS: RhythmStep[] = [
  { id: 'wake', time: '6:30 – 7:00 AM', short: '6:30a', atH: 6.5, startH: 6, endH: 7.5, title: 'Wake up + 500 ml water', note: 'Rehydrates after sleep and wakes up digestion.', icon: 'sun', color: '#0B7EC8', kind: 'water' },
  { id: 'breakfast', time: '7:30 – 9:00 AM', short: '8a', atH: 8.2, startH: 7, endH: 10.5, title: 'Breakfast (protein-first)', note: 'Supports morning cortisol, steady focus, and fewer cravings.', icon: 'meal', color: '#E07A2E', kind: 'meal' },
  { id: 'supp_am', time: '9:00 AM', short: '9a', atH: 9.2, startH: 8.5, endH: 10.5, title: 'Morning supplements', note: 'Vitamin D3 (with breakfast fat), Vitamin B12 / Iron if needed.', icon: 'supplement', color: '#2E947F', kind: 'habit' },
  { id: 'green_tea', time: '10:30 – 11:00 AM', short: '11a', atH: 10.8, startH: 10, endH: 11.75, title: 'Green tea + water', note: 'Gentle antioxidant & focus boost without hurting iron absorption.', icon: 'green', color: '#10B981', kind: 'habit' },
  { id: 'lunch', time: '12:30 – 2:00 PM', short: '1p', atH: 13.2, startH: 12, endH: 15, title: 'Lunch (balanced plate)', note: 'Peak insulin sensitivity — best time for complex carbs + veggies.', icon: 'meal', color: '#E07A2E', kind: 'meal' },
  { id: 'snack_pm', time: '4:00 – 5:00 PM', short: '4:30p', atH: 16.5, startH: 15.5, endH: 17.75, title: 'Tea / light snack', note: 'Nuts, fruit, or herbal tea to prevent an evening sugar crash.', icon: 'tea', color: '#A75D33', kind: 'meal' },
  { id: 'water_pm', time: '5:30 PM', short: '5:30p', atH: 17.6, startH: 17, endH: 18.5, title: 'Hydration top-up', note: 'Finish most daily water before late evening to protect sleep.', icon: 'water', color: '#0B7EC8', kind: 'water' },
  { id: 'dinner', time: '7:00 – 8:30 PM', short: '7:30p', atH: 19.6, startH: 18, endH: 21, title: 'Light dinner', note: 'Finish 2.5–3 hrs before bed for lower RHR and deeper sleep.', icon: 'meal', color: '#2168C1', kind: 'meal' },
  { id: 'supp_pm', time: '9:30 PM', short: '9:30p', atH: 21.4, startH: 21, endH: 23, title: 'Evening supplements', note: 'Optional magnesium glycinate for calm recovery & sleep.', icon: 'supplement', color: '#818CF8', kind: 'habit' },
  { id: 'winddown', time: '10:00 – 10:30 PM', short: '10p', atH: 22.4, startH: 22, endH: 24, title: 'Wind down (kitchen closed)', note: 'Starts your 12–14h overnight fast for repair & gut rest.', icon: 'moon', color: '#A75D33', kind: 'habit' },
]

const COMPACT_IDS = ['wake', 'breakfast', 'green_tea', 'lunch', 'snack_pm', 'dinner', 'winddown']
const COMPACT_STEPS = STEPS.filter((s) => COMPACT_IDS.includes(s.id))

function IconOf({ name, className }: { name: RhythmIcon; className?: string }) {
  switch (name) {
    case 'sun': return <RiSunLine aria-hidden="true" className={className} />
    case 'water': return <RiDropLine aria-hidden="true" className={className} />
    case 'meal': return <RiRestaurantLine aria-hidden="true" className={className} />
    case 'tea': return <RiCupLine aria-hidden="true" className={className} />
    case 'green': return <RiLeafLine aria-hidden="true" className={className} />
    case 'supplement': return <RiCapsuleLine aria-hidden="true" className={className} />
    case 'moon': return <RiMoonLine aria-hidden="true" className={className} />
  }
}

function pctOf(hour: number) {
  return Math.max(2, Math.min(98, ((hour - START_H) / SPAN_H) * 100))
}

function HorizontalGraph({
  isDone,
  nowH,
  isToday,
  nextId,
}: {
  isDone: (s: RhythmStep) => boolean
  nowH: number
  isToday: boolean
  nextId: string
}) {
  const wavePath =
    'M 2 34 C 12 22, 22 10, 34 14 C 46 18, 56 8, 68 18 C 80 28, 90 22, 98 36'
  const showNow = isToday && nowH >= START_H && nowH <= END_H
  const nowPct = pctOf(nowH)

  const compactSteps = COMPACT_STEPS

  return (
    <div className="relative flex flex-col gap-1 pt-2 pb-1">
      {/* Icons row */}
      <div className="relative h-6 w-full">
        {compactSteps.map((s) => {
          const done = isDone(s)
          const isNext = isToday && !done && s.id === nextId
          return (
            <span
              key={s.id}
              title={s.title}
              className={`absolute top-0 flex size-6 -translate-x-1/2 items-center justify-center rounded-full ${isNext ? 'ring-2 ring-ink/40' : ''}`}
              style={{
                left: `${pctOf(s.atH)}%`,
                backgroundColor: done ? '#10B981' : `color-mix(in srgb, ${s.color} 16%, transparent)`,
                color: done ? '#fff' : s.color,
              }}
            >
              {done ? <RiCheckLine aria-hidden="true" className="size-3.5" /> : <IconOf name={s.icon} className="size-3.5" />}
            </span>
          )
        })}
      </div>

      {/* Mini line graph + soft gradient fill + horizontal timeline track */}
      <div className="relative h-10 w-full">
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-full w-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id="rhythmWaveGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0B7EC8" />
              <stop offset="35%" stopColor="#2E947F" />
              <stop offset="65%" stopColor="#E07A2E" />
              <stop offset="100%" stopColor="#A75D33" />
            </linearGradient>
            <linearGradient id="rhythmFillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2E947F" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#2E947F" stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={`${wavePath} L 98 36 L 2 36 Z`} fill="url(#rhythmFillGrad)" />
          <path d={wavePath} fill="none" stroke="url(#rhythmWaveGrad)" strokeWidth={1.8} strokeOpacity={0.9} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <line x1={2} x2={98} y1={36} y2={36} stroke="currentColor" strokeOpacity={0.18} strokeWidth={1} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        </svg>

        {compactSteps.map((s) => {
          const done = isDone(s)
          return (
            <span
              key={`dot-${s.id}`}
              aria-hidden="true"
              className="absolute bottom-[1px] size-2.5 -translate-x-1/2 rounded-full border-2 border-surface"
              style={{
                left: `${pctOf(s.atH)}%`,
                backgroundColor: done ? 'var(--health-recovery, #2E947F)' : s.color,
              }}
            />
          )
        })}

        {showNow && (
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-px border-l border-dashed border-ink/70"
            style={{ left: `${nowPct}%` }}
          >
            <span className="absolute -top-0.5 -left-[3.5px] size-2 rounded-full bg-ink" />
          </span>
        )}
      </div>

      {/* Time labels row */}
      <div className="relative h-4 w-full text-[9.5px] font-semibold text-text-secondary tabular-nums">
        {compactSteps.map((s) => (
          <span
            key={`lbl-${s.id}`}
            className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
            style={{ left: `${pctOf(s.atH)}%` }}
          >
            {s.short}
          </span>
        ))}
      </div>
    </div>
  )
}

export function DailyRhythmTimeline({
  meals,
  waterMl,
  isToday,
}: {
  meals: FoodEntry[]
  waterMl: number
  isToday: boolean
}) {
  const reduce = useReducedMotion() ?? false
  const [open, setOpen] = useState(false)
  const nowH = new Date().getHours() + new Date().getMinutes() / 60

  const isDone = (s: RhythmStep): boolean => {
    if (s.kind === 'meal') {
      return meals.some((m) => {
        const h = new Date(m.at).getHours() + new Date(m.at).getMinutes() / 60
        return h >= s.startH && h <= s.endH
      })
    }
    if (s.kind === 'water') {
      if (s.id === 'wake') return waterMl >= 250
      return waterMl >= 1500
    }
    return false
  }

  const nextStep = COMPACT_STEPS.find((s) => !isDone(s) && s.endH >= nowH) ?? COMPACT_STEPS[COMPACT_STEPS.length - 1]
  const doneCount = COMPACT_STEPS.filter(isDone).length

  return (
    <>
      {/* Compact Horizontal Graph Card (default state on Food page) */}
      <Card className="health-reference-card gap-0 rounded-2xl border-border-button-default py-3 transition active:scale-[0.99]">
        <button
          type="button"
          onClick={() => {
            haptics.tap()
            setOpen(true)
          }}
          aria-label="Open full daily routine timeline"
          className="w-full px-4 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-text-primary">Daily routine</span>
              {isToday && (
                <Badge
                  variant="secondary"
                  className="truncate text-[9.5px] font-bold"
                  style={{ color: nextStep.color }}
                >
                  Next · {nextStep.title.split(' (')[0]}
                </Badge>
              )}
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-semibold text-text-secondary">
              {doneCount}/{COMPACT_STEPS.length}
              <RiArrowRightSLine aria-hidden="true" className="size-4" />
            </span>
          </div>

          <HorizontalGraph isDone={isDone} nowH={nowH} isToday={isToday} nextId={nextStep.id} />
        </button>
      </Card>

      {/* Full-screen expanded view: Horizontal Graph + Vertical Step-by-Step Timeline */}
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Full daily routine timeline"
            initial={reduce ? { opacity: 0 } : { y: 24, opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { y: 24, opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.22 }}
            className="health-overview ai-scope fixed inset-0 z-50 flex h-dvh w-full flex-col bg-bg text-ink"
          >
            <header className="flex shrink-0 items-center justify-between border-b border-line px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
              <div className="flex flex-col">
                <span className="text-body-semibold font-bold text-text-primary">Daily routine timeline</span>
                <span className="text-[11px] text-text-secondary">Suggested meals, water, tea &amp; supplements</span>
              </div>
              <button
                type="button"
                aria-label="Close timeline"
                onClick={() => setOpen(false)}
                className="flex size-10 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]"
              >
                <RiCloseLine aria-hidden="true" className="size-5" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
              <div className="mx-auto flex max-w-xl flex-col gap-4">
                <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
                  <CardContent className="px-4">
                    <HorizontalGraph isDone={isDone} nowH={nowH} isToday={isToday} nextId={nextStep.id} />
                  </CardContent>
                </Card>

                <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
                  <CardContent className="px-4">
                    <div className="flex flex-col">
                      {STEPS.map((s, idx) => {
                        const done = isDone(s)
                        const isNow = isToday && nowH >= s.startH && nowH <= s.endH
                        const last = idx === STEPS.length - 1
                        return (
                          <div key={s.id} className="relative flex gap-3 pb-4 last:pb-0">
                            {!last && (
                              <span
                                aria-hidden="true"
                                className="absolute top-8 bottom-0 left-[15px] w-px border-l border-dashed border-line"
                              />
                            )}
                            <span
                              className="relative z-[1] flex size-8 shrink-0 items-center justify-center rounded-full"
                              style={{
                                backgroundColor: done
                                  ? 'var(--health-recovery, #2E947F)'
                                  : `color-mix(in srgb, ${s.color} 16%, transparent)`,
                                color: done ? '#fff' : s.color,
                                boxShadow: isNow && !done ? `0 0 0 2px ${s.color}` : undefined,
                              }}
                            >
                              {done ? <RiCheckLine aria-hidden="true" className="size-4" /> : <IconOf name={s.icon} className="size-4" />}
                            </span>
                            <div className="flex min-w-0 flex-1 flex-col leading-snug">
                              <div className="flex flex-wrap items-center justify-between gap-x-2">
                                <span className="text-body-2-semibold text-text-primary">{s.title}</span>
                                <span className="tabular-nums text-[10.5px] font-semibold text-text-secondary">
                                  {isNow ? 'Now · ' : ''}{s.time}
                                </span>
                              </div>
                              <span className="mt-0.5 text-[11px] text-text-secondary">{s.note}</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    <p className="mt-3 border-t border-line/40 pt-2.5 text-[10.5px] leading-snug text-text-secondary">
                      General wellness guide — check supplement timing &amp; doses with your doctor (especially iron &amp; Vitamin D).
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
