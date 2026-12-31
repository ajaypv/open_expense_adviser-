/**
 * Dedicated Push-ups Sets & Rep Counter screen modeled on (and upgraded from) the reference HTML.
 * Built with shadcn/ui (Card, Badge, Progress, Separator), beUI (Button), and motion/react.
 * Persists sets & progress to localStorage.
 */
import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  RiAddLine,
  RiArrowLeftSLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiFireLine,
  RiRefreshLine,
  RiSubtractLine,
  RiTimerLine,
} from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { haptics } from '../../core/haptics'
import { DEMO } from '../../core/util'
import { useBackClose } from '../../../ui/backStack'

export interface PushupSet {
  id: number
  target: number
  doneReps: number
  completed: boolean
}

const KEY = 'h2ai.pushups.sets.v1'
const DEFAULT_SETS: PushupSet[] = [
  { id: 1, target: 20, doneReps: 20, completed: true },
  { id: 2, target: 20, doneReps: 20, completed: true },
  { id: 3, target: 20, doneReps: 0, completed: false },
]

function loadSets(): PushupSet[] {
  const fallback = DEMO ? DEFAULT_SETS : []
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PushupSet[]) : fallback
  } catch {
    return fallback
  }
}

function saveSets(sets: PushupSet[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(sets))
  } catch {
    /* blocked */
  }
}

export function PushupTrackerSheet({
  open,
  onClose,
  onSaveSummary,
}: {
  open: boolean
  onClose: () => void
  onSaveSummary?: (summary: { totalDone: number; setsDone: number; setsCount: number; allDone: boolean }) => void
}) {
  const reduce = useReducedMotion() ?? false
  const [sets, setSets] = useState<PushupSet[]>(loadSets)
  const [restSecs, setRestSecs] = useState(0)
  const [popKey, setPopKey] = useState(0)

  useBackClose(open, onClose)

  useEffect(() => {
    if (!open) setRestSecs(0)
  }, [open])

  useEffect(() => {
    if (restSecs <= 0) return
    const timer = window.setTimeout(() => {
      setRestSecs((s) => {
        if (s <= 1) {
          haptics.success()
          return 0
        }
        return s - 1
      })
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [restSecs])

  const update = (next: PushupSet[]) => {
    setSets(next)
    saveSets(next)
  }

  const totalDone = sets.reduce((sum, s) => sum + s.doneReps, 0)
  const totalTarget = sets.reduce((sum, s) => sum + s.target, 0)
  const setsDone = sets.filter((s) => s.completed).length
  const pct = totalTarget > 0 ? Math.min(1, totalDone / totalTarget) : 0
  const kcal = Math.round(totalDone * 0.45)

  const addQuickReps = (delta: number) => {
    haptics.tap()
    const idx = sets.findIndex((s) => !s.completed)
    const targetIdx = idx >= 0 ? idx : sets.length - 1
    if (targetIdx < 0) return
    const next = sets.map((s, i) => {
      if (i !== targetIdx) return s
      const doneReps = Math.max(0, s.doneReps + delta)
      const completed = doneReps >= s.target
      if (completed && !s.completed) {
        haptics.success()
        setRestSecs(45)
      }
      return { ...s, doneReps, completed }
    })
    update(next)
    if (delta > 0) setPopKey((k) => k + 1)
  }

  const adjustSet = (id: number, delta: number) => {
    haptics.tap()
    const next = sets.map((s) => {
      if (s.id !== id) return s
      const doneReps = Math.max(0, s.doneReps + delta)
      const completed = doneReps >= s.target
      if (completed && !s.completed) setRestSecs(45)
      return { ...s, doneReps, completed }
    })
    update(next)
    if (delta > 0) setPopKey((k) => k + 1)
  }

  const toggleSet = (id: number) => {
    haptics.select()
    const next = sets.map((s) => {
      if (s.id !== id) return s
      const completed = !s.completed
      if (completed) setRestSecs(45)
      return { ...s, completed, doneReps: completed ? Math.max(s.target, s.doneReps) : 0 }
    })
    update(next)
    setPopKey((k) => k + 1)
  }

  const addSet = () => {
    haptics.tap()
    const nextId = (sets[sets.length - 1]?.id ?? 0) + 1
    update([...sets, { id: nextId, target: 20, doneReps: 0, completed: false }])
  }

  const removeSet = (id: number) => {
    if (sets.length <= 1) return
    haptics.tap()
    update(sets.filter((s) => s.id !== id))
  }

  const resetAll = () => {
    haptics.tap()
    setRestSecs(0)
    update(sets.map((s) => ({ ...s, doneReps: 0, completed: false })))
  }

  const handleSave = () => {
    haptics.success()
    onSaveSummary?.({
      totalDone,
      setsDone,
      setsCount: sets.length,
      allDone: sets.length > 0 && setsDone === sets.length,
    })
    onClose()
  }

  const r = 68
  const c = 2 * Math.PI * r

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Push-ups tracker"
          initial={reduce ? { opacity: 0 } : { x: '100%' }}
          animate={reduce ? { opacity: 1 } : { x: 0 }}
          exit={reduce ? { opacity: 0 } : { x: '100%' }}
          transition={reduce ? { duration: 0.12 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="ai-scope fixed inset-0 z-[60] flex h-dvh w-full flex-col bg-bg"
        >
          {/* Header */}
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-separator-border px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button variant="secondary" size="icon" aria-label="Back" onClick={onClose} className="size-9 shrink-0 rounded-full">
                <RiArrowLeftSLine aria-hidden="true" />
              </Button>
              <div className="min-w-0 leading-tight">
                <h2 className="truncate text-title-3-semibold font-bold text-text-primary">Push-ups</h2>
                <p className="tabular-nums text-caption-2-regular text-text-secondary">
                  {sets.length} sets · {totalTarget} reps target
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <Button variant="ghost" size="icon" aria-label="Reset session" onClick={resetAll} className="size-9 rounded-full text-text-secondary">
                <RiRefreshLine aria-hidden="true" />
              </Button>
              <Button variant="primary" size="sm" onClick={handleSave} className="rounded-full px-4">
                Save
              </Button>
            </div>
          </header>

          {/* Scrollable Body */}
          <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
            {/* Hero Animated Rep Ring */}
            <div className="flex flex-col items-center gap-3 py-2">
              <div className="relative flex size-44 items-center justify-center">
                <svg aria-hidden="true" className="size-full -rotate-90" viewBox="0 0 160 160">
                  <circle cx="80" cy="80" r={r} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="12" />
                  <circle
                    cx="80"
                    cy="80"
                    r={r}
                    fill="none"
                    stroke={pct >= 1 ? 'var(--health-recovery)' : '#F08A84'}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={c}
                    strokeDashoffset={c * (1 - pct)}
                    className="transition-all duration-300"
                  />
                </svg>
                <motion.div
                  key={popKey}
                  initial={reduce ? false : { scale: 1.16 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className="absolute flex flex-col items-center leading-none"
                >
                  <span className="tabular-nums text-display-1-bold font-bold text-text-primary">
                    {totalDone}
                  </span>
                  <span className="tabular-nums mt-1 text-caption-1-medium text-text-secondary">
                    of {totalTarget} reps
                  </span>
                </motion.div>
              </div>

              {/* Quick Thumb-Zone Rep Buttons */}
              <div className="grid w-full grid-cols-4 gap-2">
                <Button variant="secondary" onClick={() => addQuickReps(-1)} className="h-11 rounded-2xl font-bold">
                  −1
                </Button>
                <Button variant="secondary" onClick={() => addQuickReps(1)} className="h-11 rounded-2xl font-bold">
                  +1
                </Button>
                <Button variant="primary" onClick={() => addQuickReps(5)} className="h-11 rounded-2xl font-bold">
                  +5
                </Button>
                <Button variant="secondary" onClick={() => addQuickReps(10)} className="h-11 rounded-2xl font-bold">
                  +10
                </Button>
              </div>
            </div>

            {/* Rest Timer Banner */}
            <AnimatePresence>
              {restSecs > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#7AD3A8]/40 bg-background-secondary-default px-4 py-3"
                >
                  <div className="flex items-center gap-2.5">
                    <RiTimerLine aria-hidden="true" className="size-5" style={{ color: '#7AD3A8' }} />
                    <div className="leading-tight">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                        Rest timer
                      </span>
                      <span className="tabular-nums text-title-3-semibold font-bold text-text-primary">
                        0:{String(restSecs).padStart(2, '0')}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button variant="ghost" size="sm" onClick={() => setRestSecs((s) => s + 15)} className="rounded-full">
                      +15s
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setRestSecs(0)} className="rounded-full">
                      Skip
                    </Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 3-stat summary row */}
            <div className="grid grid-cols-3 gap-2">
              <Card className="gap-0 rounded-2xl border-border-button-default py-3 text-center">
                <CardContent className="px-2">
                  <span className="tabular-nums block text-body-semibold font-bold text-text-primary">
                    {setsDone} / {sets.length}
                  </span>
                  <span className="text-[10.5px] text-text-secondary">Sets done</span>
                </CardContent>
              </Card>
              <Card className="gap-0 rounded-2xl border-border-button-default py-3 text-center">
                <CardContent className="px-2">
                  <span className="tabular-nums inline-flex items-center gap-1 text-body-semibold font-bold text-text-primary">
                    <RiFireLine aria-hidden="true" className="size-3.5" style={{ color: 'var(--h-nutrition)' }} />
                    {kcal}
                  </span>
                  <span className="block text-[10.5px] text-text-secondary">kcal est.</span>
                </CardContent>
              </Card>
              <Card className="gap-0 rounded-2xl border-border-button-default py-3 text-center">
                <CardContent className="px-2">
                  <span className="tabular-nums block text-body-semibold font-bold" style={{ color: pct >= 1 ? 'var(--health-recovery)' : '#F08A84' }}>
                    {Math.round(pct * 100)}%
                  </span>
                  <span className="text-[10.5px] text-text-secondary">Complete</span>
                </CardContent>
              </Card>
            </div>

            <Separator />

            {/* Sets list */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-widest text-text-secondary">Sets</span>
                <Button variant="secondary" size="sm" onClick={addSet} className="h-8 rounded-full px-3 text-xs">
                  <RiAddLine data-icon="inline-start" aria-hidden="true" />
                  Add set
                </Button>
              </div>

              {sets.map((s) => {
                const spct = Math.min(100, Math.round((s.doneReps / s.target) * 100))
                return (
                  <Card
                    key={s.id}
                    className="gap-2.5 rounded-2xl border py-3.5"
                    style={{ borderColor: s.completed ? 'rgba(122, 211, 168, 0.5)' : 'var(--line)' }}
                  >
                    <CardContent className="flex flex-col gap-2.5 px-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleSet(s.id)}
                            aria-label={`Mark Set ${s.id} as ${s.completed ? 'incomplete' : 'complete'}`}
                            className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90"
                            style={{
                              borderColor: s.completed ? '#7AD3A8' : '#F08A84',
                              backgroundColor: s.completed ? '#7AD3A8' : 'transparent',
                            }}
                          >
                            {s.completed && <RiCheckLine className="size-4 text-[#111315]" />}
                          </button>
                          <div className="leading-tight">
                            <span className="block text-body-2-semibold font-bold text-text-primary">Set {s.id}</span>
                            <span className="tabular-nums text-caption-2-regular text-text-secondary">
                              {s.doneReps} / {s.target} reps
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="icon"
                            aria-label={`Remove 2 reps from Set ${s.id}`}
                            onClick={() => adjustSet(s.id, -2)}
                            className="size-8 rounded-full"
                          >
                            <RiSubtractLine aria-hidden="true" className="size-4" />
                          </Button>
                          <Badge variant="secondary" className="tabular-nums min-w-10 justify-center font-bold">
                            {s.doneReps}
                          </Badge>
                          <Button
                            variant="secondary"
                            size="icon"
                            aria-label={`Add 2 reps to Set ${s.id}`}
                            onClick={() => adjustSet(s.id, 2)}
                            className="size-8 rounded-full"
                          >
                            <RiAddLine aria-hidden="true" className="size-4" />
                          </Button>
                          {sets.length > 1 && (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete Set ${s.id}`}
                              onClick={() => removeSet(s.id)}
                              className="size-8 rounded-full text-text-secondary"
                            >
                              <RiDeleteBinLine aria-hidden="true" className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>

                      <Progress
                        value={spct}
                        aria-label={`Set ${s.id}: ${spct}%`}
                        className="h-2 bg-background-secondary-default [&>[data-slot=progress-indicator]]:bg-current"
                        style={{ color: s.completed ? '#7AD3A8' : '#F08A84' }}
                      />
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </main>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
