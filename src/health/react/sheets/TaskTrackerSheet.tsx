/**
 * Full-screen animated left drawer combining:
 * 1. Structured-style Day Timeline (Month/Year header, 7-day strip with colored dots,
 *    Energy Level ring, duration-scaled pill capsules, dashed connectors, check rings, floating + FAB)
 * 2. Habits & Streaks full view (featured hero habit card, 3-col paginated deck, 2-col all habits grid)
 * Persists daily tasks, habits, and completion state to localStorage.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  RiAddLine,
  RiAlarmLine,
  RiArrowRightSLine,
  RiBarChartLine,
  RiCheckLine,
  RiCloseLine,
  RiCupLine,
  RiDeleteBinLine,
  RiDropLine,
  RiFireLine,
  RiFlashlightLine,
  RiHeartPulseLine,
  RiMentalHealthLine,
  RiMoonLine,
  RiRestaurantLine,
  RiRunLine,
  RiSunLine,
  RiTaskLine,
  RiUserLine,
} from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { HabitTracker, type HabitAccent } from '@/components/ui/habit-tracker'
import { haptics } from '../../core/haptics'
import { DEMO } from '../../core/util'
import { useBackClose } from '../../../ui/backStack'
import { PushupTrackerSheet } from './PushupTrackerSheet'

export type RoutineIcon = 'alarm' | 'water' | 'meditate' | 'workout' | 'meal' | 'break' | 'tea' | 'moon' | 'task'
type DrawerView = 'timeline' | 'habits' | 'weekly'

export interface RoutineTask {
  id: string
  start: string
  dur: number
  title: string
  sub: string
  color: string
  filled: boolean
  icon: RoutineIcon
  energy: number
  done: boolean
  skipped?: boolean
  gapNote?: string
}

export interface RoutineHabit {
  id: string
  name: string
  streak: string
  unit?: string
  mode: 'dots' | 'counter'
  done: boolean
  dots: number[]
  icon: RoutineIcon
}

const TASKS_KEY = 'h2ai.routine.tasks.v3'
const HABITS_KEY = 'h2ai.routine.habits.v2'

const DEFAULT_HABITS: RoutineHabit[] = [
  { id: 'morning_run', name: 'Morning run', streak: '39', mode: 'dots', done: true, icon: 'workout', dots: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0] },
  { id: 'meditate', name: 'Meditate', streak: '64', mode: 'dots', done: false, icon: 'meditate', dots: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0] },
  { id: 'gym', name: 'Gym', streak: '11', unit: 'wk', mode: 'dots', done: true, icon: 'workout', dots: [0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1] },
  { id: 'no_sugar', name: 'No sugar', streak: '48', unit: 'days', mode: 'counter', done: false, icon: 'break', dots: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
  { id: 'water_3l', name: 'Water 3L', streak: '19', unit: 'd', mode: 'dots', done: true, icon: 'water', dots: [1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1] },
  { id: 'sleep_8h', name: 'Sleep 8h', streak: '9', unit: 'd', mode: 'dots', done: true, icon: 'moon', dots: [1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1] },
]

const DEFAULT_TASKS: RoutineTask[] = [
  { id: '1', start: '06:30', dur: 15, title: 'Rise and Shine', sub: '06:30 AM', color: 'var(--h-nutrition, #E07A2E)', filled: true, icon: 'alarm', energy: 0, done: true, gapNote: 'Morning routine active' },
  { id: '2', start: '06:45', dur: 15, title: 'Hydrate · 500ml Water', sub: 'Start fresh · 15 min', color: 'var(--h-water, #0B7EC8)', filled: false, icon: 'water', energy: 1, done: true },
  { id: '3', start: '07:00', dur: 20, title: 'Meditation', sub: 'Mindful breathing · 20 min', color: 'var(--health-sleep, #A75D33)', filled: false, icon: 'meditate', energy: 1, done: true },
  { id: '4', start: '07:20', dur: 15, title: 'Push-ups (3 × 20)', sub: 'Upper body wake-up', color: 'var(--health-recovery, #2E947F)', filled: true, icon: 'workout', energy: 2, done: false },
  { id: '5', start: '08:30', dur: 30, title: 'Eat Breakfast', sub: '08:30 – 09:00 AM', color: 'var(--h-nutrition, #E07A2E)', filled: false, icon: 'meal', energy: 1, done: false },
  { id: '6', start: '11:00', dur: 15, title: 'Break & Stretch', sub: 'Reset posture & water', color: 'var(--health-strain, #2168C1)', filled: false, icon: 'break', energy: 1, done: false },
  { id: '7', start: '13:00', dur: 45, title: 'Lunch & Short Walk', sub: '01:00 – 01:45 PM', color: 'var(--health-recovery, #2E947F)', filled: false, icon: 'meal', energy: 1, done: false },
  { id: '8', start: '16:30', dur: 15, title: 'Tea Time', sub: 'Light afternoon recharge', color: 'var(--health-sleep, #A75D33)', filled: false, icon: 'tea', energy: 0, done: false },
  { id: '9', start: '18:00', dur: 60, title: 'Gym Time', sub: '06:00 – 07:00 PM · Strength', color: 'var(--health-strain, #2168C1)', filled: true, icon: 'workout', energy: 3, done: false },
  { id: '10', start: '20:00', dur: 45, title: 'Dinner', sub: '08:00 – 08:45 PM', color: 'var(--h-nutrition, #E07A2E)', filled: false, icon: 'meal', energy: 1, done: false },
  { id: '11', start: '22:00', dur: 15, title: 'Wind Down', sub: '10:00 PM', color: 'var(--health-sleep, #A75D33)', filled: false, icon: 'moon', energy: 0, done: false },
]

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length ? (parsed as T) : fallback
  } catch {
    return fallback
  }
}

let cachedTasks: RoutineTask[] = DEMO ? loadJson(TASKS_KEY, DEFAULT_TASKS) : loadJson(TASKS_KEY, [])
let cachedHabits: RoutineHabit[] = DEMO ? loadJson(HABITS_KEY, DEFAULT_HABITS) : loadJson(HABITS_KEY, [])
const listeners = new Set<() => void>()
const emit = () => {
  for (const fn of listeners) fn()
}

function updateTasks(next: RoutineTask[]) {
  cachedTasks = next
  try {
    localStorage.setItem(TASKS_KEY, JSON.stringify(next))
  } catch {
    /* blocked */
  }
  emit()
}

function updateHabits(next: RoutineHabit[]) {
  cachedHabits = next
  try {
    localStorage.setItem(HABITS_KEY, JSON.stringify(next))
  } catch {
    /* blocked */
  }
  emit()
}

export function useRoutineTasks() {
  const tasks = useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
    () => cachedTasks,
  )
  const habits = useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
    () => cachedHabits,
  )
  const doneCount = tasks.filter((t) => t.done).length
  return { tasks, habits, doneCount, total: tasks.length }
}

const ICONS: Record<RoutineIcon, typeof RiTaskLine> = {
  alarm: RiAlarmLine,
  water: RiDropLine,
  meditate: RiMentalHealthLine,
  workout: RiRunLine,
  meal: RiRestaurantLine,
  break: RiSunLine,
  tea: RiCupLine,
  moon: RiMoonLine,
  task: RiHeartPulseLine,
}

const QUICK_PRESETS: { title: string; sub: string; start: string; icon: RoutineIcon; color: string; energy: number }[] = [
  { title: 'Drink water', sub: '250 ml hydration', start: '15:00', icon: 'water', color: 'var(--h-water, #0B7EC8)', energy: 0 },
  { title: 'Short walk', sub: '10 min movement', start: '16:00', icon: 'workout', color: 'var(--health-recovery, #2E947F)', energy: 1 },
  { title: 'Stretch break', sub: '5 min mobility', start: '17:30', icon: 'break', color: 'var(--health-strain, #2168C1)', energy: 1 },
  { title: 'Read 20m', sub: 'Evening focus', start: '21:00', icon: 'moon', color: 'var(--health-sleep, #A75D33)', energy: 1 },
]

const shortDay = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const monthName = new Intl.DateTimeFormat(undefined, { month: 'long' })

const HABIT_COLORS: Record<string, string> = {
  morning_run: 'var(--health-recovery, #2E947F)',
  meditate: 'var(--health-sleep, #A75D33)',
  gym: 'var(--h-nutrition, #E07A2E)',
  no_sugar: 'var(--h-water, #0B7EC8)',
  water_3l: 'var(--health-strain, #2168C1)',
  sleep_8h: 'var(--health-sleep, #A75D33)',
}

const habitColor = (id: string) => HABIT_COLORS[id] ?? 'var(--health-recovery, #2E947F)'

function DotMatrix({
  dots,
  interactive = false,
  color = 'var(--health-recovery, #2E947F)',
}: {
  dots: number[]
  interactive?: boolean
  color?: string
}) {
  const [hovered, setHovered] = useState<number | null>(null)
  const reduce = useReducedMotion() ?? false
  const dayLabel = (idx: number) => {
    const d = new Date()
    d.setDate(d.getDate() - (dots.length - 1 - idx))
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
  }
  return (
    <div
      className="relative grid grid-cols-7 gap-1"
      onPointerLeave={() => interactive && setHovered(null)}
    >
      {dots.map((dot, i) => {
        const lvl = dot ? (i % 3 === 0 ? 4 : i % 2 === 0 ? 3 : 2) : 0
        const isLast = i === dots.length - 1
        const bg =
          lvl === 0
            ? 'color-mix(in srgb, var(--ink) 12%, transparent)'
            : lvl === 2
              ? `color-mix(in oklab, ${color} 55%, var(--surface))`
              : lvl === 3
                ? `color-mix(in oklab, ${color} 80%, var(--surface))`
                : color
        return (
          <motion.span
            key={isLast ? `${i}-${dot}` : i}
            initial={isLast && dot && !reduce ? { scale: 0.4, opacity: 0.4 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 460, damping: 22 }}
            onPointerEnter={() => interactive && setHovered(i)}
            aria-label={interactive ? `${dayLabel(i)}: ${dot ? 'Completed' : 'Rest day'}` : undefined}
            className={`aspect-square w-full rounded-[3px] transition-transform duration-150 ${interactive ? 'cursor-pointer hover:scale-110' : ''} ${hovered === i ? 'ring-2 ring-ink/70' : ''}`}
            style={{ backgroundColor: bg }}
          />
        )
      })}
      {interactive && hovered !== null && (
        <span
          role="tooltip"
          className="pointer-events-none absolute -top-9 right-0 z-20 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink shadow-md"
        >
          {dayLabel(hovered)} · {dots[hovered] ? 'Completed' : 'Rest day'}
        </span>
      )}
    </div>
  )
}

function EnergyRing({ remaining, max = 20 }: { remaining: number; max?: number }) {
  const pct = Math.max(0, Math.min(1, remaining / max))
  const r = 18
  const c = 2 * Math.PI * r
  return (
    <div className="relative flex size-11 shrink-0 items-center justify-center">
      <svg aria-hidden="true" className="size-full -rotate-90" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r={r} fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="3.2" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke="var(--health-recovery, #2E947F)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="transition-all duration-500"
        />
      </svg>
      <RiFlashlightLine aria-hidden="true" className="absolute size-4 text-text-primary" />
    </div>
  )
}

/** Round header trigger button with live completion progress ring around the checklist icon. */
export function TaskTrackerTrigger({ onClick }: { onClick: () => void }) {
  const { doneCount, total } = useRoutineTasks()
  const pct = total > 0 ? doneCount / total : 0
  const circumference = 2 * Math.PI * 16.5
  const dashOffset = circumference * (1 - pct)

  return (
    <button
      type="button"
      onClick={() => {
        haptics.tap()
        onClick()
      }}
      aria-label={`Open daily task tracker: ${doneCount} of ${total} completed`}
      className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] outline-none transition active:scale-95 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
    >
      <svg aria-hidden="true" className="absolute inset-0 size-full -rotate-90" viewBox="0 0 38 38">
        <circle cx="19" cy="19" r="16.5" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="2.4" />
        <circle
          cx="19"
          cy="19"
          r="16.5"
          fill="none"
          stroke="var(--health-recovery, #2E947F)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-500"
        />
      </svg>
      <RiTaskLine aria-hidden="true" className="size-4.5" />
    </button>
  )
}

function linkedHabitId(task: RoutineTask): string | null {
  const t = task.title.toLowerCase()
  if (t.includes('meditat') || t.includes('breath')) return 'meditate'
  if (t.includes('hydrat') || t.includes('water')) return 'water_3l'
  if (t.includes('gym') || t.includes('strength')) return 'gym'
  if (t.includes('run') || t.includes('jog')) return 'morning_run'
  if (t.includes('wind down') || t.includes('sleep')) return 'sleep_8h'
  if (t.includes('sugar')) return 'no_sugar'
  return null
}

function todayWeekIndex(): number {
  return (new Date().getDay() + 6) % 7 // Mon=0 ... Sun=6
}

export function TaskTrackerSheet({
  open,
  onClose,
  onOpenProfile,
}: {
  open: boolean
  onClose: () => void
  onOpenProfile: () => void
}) {
  const { tasks, habits, doneCount, total } = useRoutineTasks()
  const reduce = useReducedMotion() ?? false
  const [view, setView] = useState<DrawerView>('timeline')
  const [taskFilter, setTaskFilter] = useState<'all' | 'unfinished'>('all')
  const [selectedDay, setSelectedDay] = useState(4)
  const [deckPage, setDeckPage] = useState(0)
  const [title, setTitle] = useState('')
  const [start, setStart] = useState('19:15')
  const [newDur, setNewDur] = useState(30)
  const [newRepeat, setNewRepeat] = useState<'once' | 'daily'>('once')
  const [adding, setAdding] = useState(false)
  const [pushupOpen, setPushupOpen] = useState(false)
  const [headerOpen, setHeaderOpen] = useState(true)
  const [actionTask, setActionTask] = useState<RoutineTask | null>(null)
  const nowLineRef = useRef<HTMLDivElement>(null)

  const toMins = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number)
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0)
  }
  const nowDate = new Date()
  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes()
  const nowLabel = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`
  const remainingCount = tasks.filter((t) => !t.done && !t.skipped).length
  const earlierCount = tasks.filter((t) => !t.done && !t.skipped && toMins(t.start) + t.dur < nowMins).length

  const days = useMemo(() => {
    const today = new Date()
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today)
      d.setDate(d.getDate() - (4 - i))
      return d
    })
  }, [])

  const activeDate = days[selectedDay] ?? new Date()
  const usedEnergy = tasks.filter((t) => t.done).reduce((sum, t) => sum + t.energy, 0)
  const remEnergy = Math.max(2, 20 - usedEnergy)

  useBackClose(open, onClose)

  useEffect(() => {
    if (!open) {
      setAdding(false)
      setHeaderOpen(true)
      return
    }
    setHeaderOpen(true)
    const timer = window.setTimeout(() => setHeaderOpen(false), 2000)
    return () => window.clearTimeout(timer)
  }, [open])

  // Auto-center the live NOW divider whenever the Timeline opens
  useEffect(() => {
    if (!open || view !== 'timeline' || taskFilter !== 'all') return
    const raf = window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        nowLineRef.current?.scrollIntoView({
          block: 'center',
          behavior: reduce ? 'auto' : 'smooth',
        })
      }, 260)
    })
    return () => window.cancelAnimationFrame(raf)
  }, [open, view, taskFilter, reduce])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const toggleTask = (id: string) => {
    haptics.select()
    const target = tasks.find((t) => t.id === id)
    if (!target) return
    const nextDone = !target.done
    updateTasks(tasks.map((t) => (t.id === id ? { ...t, done: nextDone, skipped: false } : t)))

    // Two-way sync: mirror matching Timeline task into Habits & Weekly today's slot
    const hId = linkedHabitId(target)
    if (hId) {
      const tIdx = todayWeekIndex()
      updateHabits(
        habits.map((h) => {
          if (h.id !== hId) return h
          const dots = [...h.dots]
          const slot = Math.max(0, dots.length - 7 + tIdx)
          dots[slot] = nextDone ? 1 : 0
          return { ...h, done: nextDone, dots }
        }),
      )
    }
  }

  const skipTask = (id: string) => {
    haptics.tap()
    updateTasks(tasks.map((t) => (t.id === id ? { ...t, done: false, skipped: !t.skipped } : t)))
    setActionTask(null)
  }

  const deferTask = (id: string) => {
    haptics.select()
    const next = tasks
      .map((t) => {
        if (t.id !== id) return t
        const shifted = Math.min(23 * 60 + 45, Math.max(nowMins + 15, toMins(t.start) + 60))
        const hh = String(Math.floor(shifted / 60)).padStart(2, '0')
        const mm = String(shifted % 60).padStart(2, '0')
        return { ...t, start: `${hh}:${mm}`, sub: `Moved to ${hh}:${mm}`, skipped: false }
      })
      .sort((a, b) => a.start.localeCompare(b.start))
    updateTasks(next)
    setActionTask(null)
  }

  const removeTask = (id: string) => {
    haptics.tap()
    updateTasks(tasks.filter((t) => t.id !== id))
    setActionTask(null)
  }

  const toggleHabit = (id: string) => {
    haptics.select()
    const tIdx = todayWeekIndex()
    let nextDone = false
    updateHabits(
      habits.map((h) => {
        if (h.id !== id) return h
        const done = !h.done
        nextDone = done
        const dots = [...h.dots]
        const slot = Math.max(0, dots.length - 7 + tIdx)
        dots[slot] = done ? 1 : 0
        return { ...h, done, dots }
      }),
    )
    // Two-way sync: mirror Habit toggle back onto matching Timeline task(s)
    if (tasks.some((t) => linkedHabitId(t) === id)) {
      updateTasks(tasks.map((t) => (linkedHabitId(t) === id ? { ...t, done: nextDone, skipped: false } : t)))
    }
  }

  const addTask = (task: Omit<RoutineTask, 'id' | 'done' | 'dur' | 'filled'> & { dur?: number }) => {
    haptics.success()
    const next = [...tasks, { ...task, id: `t_${Date.now()}`, dur: task.dur ?? 20, filled: false, done: false }].sort((a, b) =>
      a.start.localeCompare(b.start),
    )
    updateTasks(next)
  }

  const submitCustom = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    const subLabel = `${newDur} min · ${newRepeat === 'daily' ? 'Daily' : 'Once'}`
    addTask({ title: trimmed, sub: subLabel, start, dur: newDur, icon: 'task', color: '#10B981', energy: 1 })
    setTitle('')
    setAdding(false)
  }

  const deckPages = Math.max(1, Math.ceil((habits.length - 1) / 3))
  const featured = habits[0]
  const deckItems = habits.slice(1 + deckPage * 3, 1 + deckPage * 3 + 3)

  return (
    <AnimatePresence>
      {open && (
        <div className="ai-scope fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Daily routine">
          {/* Animated backdrop */}
          <motion.button
            type="button"
            aria-label="Close daily routine"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
          />

          {/* 96%-width animated left side drawer (expands to full width on Habits / Weekly) */}
          <motion.aside
            initial={reduce ? { opacity: 0 } : { x: '-100%' }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: '-100%' }}
            transition={reduce ? { duration: 0.12 } : { duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className={`relative z-10 flex h-dvh w-full max-w-none flex-col border-e-0 bg-bg shadow-2xl will-change-transform ${view === 'timeline' ? 'text-ink' : 'health-overview text-text-primary'}`}
          >
            {/* Structured Month / Year Header (auto-collapses 2s after opening) */}
            <div className={`flex shrink-0 flex-col gap-2.5 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 ${view === 'timeline' ? '' : 'border-b border-separator-border'}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => setHeaderOpen((v) => !v)}
                    aria-expanded={headerOpen}
                    className="flex items-center gap-1.5 rounded-lg text-start outline-none transition active:opacity-75 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  >
                    <h2 className="text-title-2-bold tracking-tight">
                      {monthName.format(activeDate)}{' '}
                      <span style={{ color: view === 'timeline' ? '#F08A84' : 'var(--health-recovery, #2E947F)' }}>
                        {activeDate.getFullYear()}
                      </span>
                    </h2>
                    <span className="text-caption-2-medium opacity-60">
                      {headerOpen ? '▴' : '▾'}
                    </span>
                  </button>
                  {view === 'timeline' && (
                    <div className="flex items-center gap-2.5">
                      <span className="tabular-nums text-[11px] font-medium text-ink-2">
                        {doneCount} of {total} completed
                      </span>
                      <span className="h-1 w-16 overflow-hidden rounded-full bg-line">
                        <span
                          className="block h-full rounded-full transition-all duration-300"
                          style={{ width: `${total ? Math.round((doneCount / total) * 100) : 0}%`, backgroundColor: '#10B981' }}
                        />
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {view === 'timeline' ? (
                    <button
                      type="button"
                      onClick={() => setView('habits')}
                      className="inline-flex h-8 items-center gap-0.5 rounded-full border border-[#2E947F]/40 bg-[#2E947F]/12 px-3 text-[11.5px] font-bold text-[#2E947F] transition active:scale-95"
                    >
                      Habits
                      <RiArrowRightSLine aria-hidden="true" className="size-3.5" />
                    </button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Open profile"
                      onClick={() => {
                        onClose()
                        onOpenProfile()
                      }}
                      className="size-9 rounded-full text-text-secondary"
                    >
                      <RiUserLine aria-hidden="true" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Close"
                    onClick={onClose}
                    className={`size-9 rounded-full ${view === 'timeline' ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]' : 'text-text-secondary'}`}
                  >
                    <RiCloseLine aria-hidden="true" />
                  </Button>
                </div>
              </div>

              {/* 7-day strip (collapses smoothly after 2 seconds) */}
              <AnimatePresence initial={false}>
                {headerOpen && (
                  <motion.div
                    initial={reduce ? false : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    transition={{ duration: reduce ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-7 gap-1 pt-0.5 text-center">
                      {days.map((d, idx) => {
                        const active = idx === selectedDay
                        return (
                          <button
                            key={d.toISOString()}
                            type="button"
                            onClick={() => setSelectedDay(idx)}
                            className="flex flex-col items-center gap-1 rounded-xl py-1 transition outline-none"
                          >
                            <span className={`text-[10.5px] font-medium ${view === 'timeline' ? (active ? 'text-ink' : 'text-ink-2') : (active ? 'text-text-primary' : 'text-text-secondary')}`}>
                              {shortDay.format(d)}
                            </span>
                            <span
                              className={`tabular-nums flex size-8 items-center justify-center rounded-full text-xs font-bold transition ${active ? 'text-white' : (view === 'timeline' ? 'text-ink' : 'text-text-primary')}`}
                              style={active ? { backgroundColor: view === 'timeline' ? '#E56B65' : 'var(--health-recovery, #2E947F)' } : undefined}
                            >
                              {d.getDate()}
                            </span>
                            <span className="flex items-center gap-0.5">
                              <span className="size-1.5 rounded-full" style={{ backgroundColor: view === 'timeline' ? '#F08A84' : 'var(--health-recovery, #2E947F)' }} />
                              <span className="size-1.5 rounded-full" style={{ backgroundColor: view === 'timeline' ? '#6CA6E8' : 'var(--health-strain, #2168C1)' }} />
                              {active && <span className="size-1.5 rounded-full" style={{ backgroundColor: view === 'timeline' ? '#84C488' : 'var(--h-nutrition, #E07A2E)' }} />}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Segmented Timeline | Habits | Weekly switcher (shown on Habits / Weekly views) */}
              {view !== 'timeline' && (
                <div role="tablist" aria-label="Task tracker view" className="grid grid-cols-3 gap-1 rounded-xl bg-background-secondary-default p-1">
                  <Button
                    role="tab"
                    aria-selected={false}
                    variant="ghost"
                    size="sm"
                    onClick={() => setView('timeline')}
                    className="h-8 rounded-lg text-xs font-bold"
                  >
                    Timeline
                  </Button>
                  <Button
                    role="tab"
                    aria-selected={view === 'habits'}
                    variant={view === 'habits' ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setView('habits')}
                    className="h-8 rounded-lg text-xs font-bold"
                  >
                    Habits ({habits.filter((h) => h.done).length}/{habits.length})
                  </Button>
                  <Button
                    role="tab"
                    aria-selected={view === 'weekly'}
                    variant={view === 'weekly' ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setView('weekly')}
                    className="h-8 rounded-lg text-xs font-bold"
                  >
                    Weekly
                  </Button>
                </div>
              )}
            </div>

            {/* Scrollable body (elevated rounded-t-[28px] panel adapting strictly to app theme tokens) */}
            <div className={`flex flex-1 flex-col gap-3.5 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(5.5rem,env(safe-area-inset-bottom))] ${view === 'timeline' ? 'rounded-t-[28px] border-t border-line bg-surface text-ink shadow-[0_-4px_24px_rgb(0_0_0/0.06)]' : ''}`}>
              {view === 'timeline' ? (
                <>
                  {/* Energy Level Ring + Habit Streaks Pill Row */}
                  <div className="flex items-center justify-between gap-3 border-b border-line pb-3.5">
                    <div className="flex items-center gap-2.5">
                      <EnergyRing remaining={remEnergy} />
                      <div className="flex flex-col leading-tight">
                        <span className="text-[11px] font-medium text-ink-2">Energy Level</span>
                        <span className="tabular-nums text-body-semibold font-bold text-ink">
                          {remEnergy} <span className="font-normal text-ink-2">/ 20</span>
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setView('habits')}
                      className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-bg px-3.5 text-xs font-bold text-ink transition active:scale-95"
                    >
                      <span>Habit Streaks</span>
                      <span className="flex size-5 items-center justify-center rounded-full bg-[#2E947F]/15 text-[#2E947F]">
                        <RiArrowRightSLine aria-hidden="true" className="size-3.5" />
                      </span>
                    </button>
                  </div>

                  {/* Quick-add tray when toggled by the + FAB */}
                  {adding && (
                    <Card className="gap-2.5 rounded-2xl border border-line bg-bg/90 py-3 shadow-md">
                      <CardContent className="flex flex-col gap-2.5 px-3">
                        <form onSubmit={submitCustom} className="flex items-center gap-2">
                          <Input
                            autoFocus
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="Add task..."
                            aria-label="Task title"
                            className="h-10 flex-1 rounded-xl border border-line bg-surface shadow-none focus-visible:border-[#FB7185] focus-visible:ring-0"
                          />
                          <Input
                            type="time"
                            value={start}
                            onChange={(e) => setStart(e.target.value)}
                            aria-label="Task time"
                            className="tabular-nums h-10 w-27 rounded-xl border border-line bg-surface shadow-none focus-visible:border-[#FB7185] focus-visible:ring-0"
                          />
                          <Button
                            type="submit"
                            variant={title.trim() ? 'primary' : 'secondary'}
                            size="sm"
                            disabled={!title.trim()}
                            className={`h-10 rounded-xl px-3 font-bold transition ${
                              title.trim()
                                ? 'bg-[#FB7185] text-white'
                                : 'bg-ink/10 text-ink-2 opacity-60'
                            }`}
                          >
                            Add
                          </Button>
                        </form>
                        {/* Duration & Recurrence pills */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {[15, 30, 45, 60].map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => setNewDur(d)}
                                className={`tabular-nums rounded-full px-2.5 py-1 text-[10.5px] font-bold transition ${
                                  newDur === d
                                    ? 'border border-line bg-surface text-ink shadow-sm'
                                    : 'text-ink-2'
                                }`}
                              >
                                {d === 60 ? '1h' : `${d}m`}
                              </button>
                            ))}
                          </div>
                          <div className="inline-flex rounded-full border border-line/70 bg-surface/60 p-0.5">
                            {(['once', 'daily'] as const).map((mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => setNewRepeat(mode)}
                                className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold capitalize transition ${
                                  newRepeat === mode ? 'bg-ink/12 text-ink' : 'text-ink-2'
                                }`}
                              >
                                {mode}
                              </button>
                            ))}
                          </div>
                        </div>
                        {/* Single-row horizontal scroll preset strip with category icons */}
                        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                          {QUICK_PRESETS.map((p) => {
                            const PresetIcon = ICONS[p.icon]
                            return (
                              <button
                                key={p.title}
                                type="button"
                                onClick={() => addTask(p)}
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line/70 bg-surface/75 px-3 py-1.5 text-[11px] font-semibold text-ink transition active:scale-95"
                              >
                                <PresetIcon aria-hidden="true" className="size-3.5" style={{ color: p.color }} />
                                {p.title}
                              </button>
                            )
                          })}
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* All | Remaining filter pills */}
                  {tasks.length > 0 && (
                    <div
                      role="tablist"
                      aria-label="Filter tasks"
                      className="grid grid-cols-2 gap-1 rounded-xl border border-line/70 bg-bg p-1"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={taskFilter === 'all'}
                        onClick={() => {
                          haptics.tap()
                          setTaskFilter('all')
                        }}
                        className={`tabular-nums inline-flex h-8 items-center justify-center rounded-lg text-[11.5px] font-bold transition ${
                          taskFilter === 'all'
                            ? 'bg-surface text-ink shadow-sm'
                            : 'text-ink-2'
                        }`}
                      >
                        All ({tasks.length})
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={taskFilter === 'unfinished'}
                        onClick={() => {
                          haptics.tap()
                          setTaskFilter('unfinished')
                        }}
                        className={`tabular-nums inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-bold transition ${
                          taskFilter === 'unfinished'
                            ? 'bg-surface text-ink shadow-sm'
                            : 'text-ink-2'
                        }`}
                      >
                        {earlierCount > 0 && (
                          <span aria-hidden="true" className="size-1.5 rounded-full bg-[#F59E0B]" />
                        )}
                        Remaining ({remainingCount})
                        {earlierCount > 0 && (
                          <span className="text-[9.5px] font-semibold text-[#F59E0B]">
                            · {earlierCount} earlier
                          </span>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Full Structured Timeline */}
                  <div className="flex flex-col">
                    {(() => {
                      const shownTasks = taskFilter === 'unfinished' ? tasks.filter((t) => !t.done && !t.skipped) : tasks
                      if (taskFilter === 'unfinished' && shownTasks.length === 0) {
                        return (
                          <div className="rounded-2xl border border-dashed border-line bg-bg/50 px-4 py-6 text-center">
                            <p className="text-body-2-semibold font-bold text-[#10B981]">All caught up!</p>
                            <p className="mt-1 text-caption-1-regular text-ink-2">
                              Nothing left remaining for today.
                            </p>
                          </div>
                        )
                      }
                      let nowShown = false
                      return shownTasks.map((task, idx) => {
                        const Icon = ICONS[task.icon]
                        const isLast = idx === shownTasks.length - 1
                        const taskMins = toMins(task.start)
                        const isPassed = !task.done && !task.skipped && taskMins + task.dur < nowMins
                        const insertNow = !nowShown && taskMins >= nowMins
                        if (insertNow) nowShown = true
                        return (
                          <div key={task.id} className="flex flex-col">
                            {insertNow && (
                              <div ref={nowLineRef} aria-hidden="true" className="my-2 flex scroll-my-16 items-center gap-2 pl-1">
                                <span className="tabular-nums rounded-full bg-[#FB7185]/15 px-2 py-0.5 text-[10px] font-bold text-[#FB7185]">
                                  {nowLabel}
                                </span>
                                <span className="size-2 shrink-0 rounded-full bg-[#FB7185] shadow-[0_0_8px_rgba(251,113,133,0.75)]" />
                                <div className="h-[1.5px] flex-1 bg-[#FB7185]/55" />
                                <span className="text-[9px] font-bold uppercase tracking-wider text-[#FB7185]">Now</span>
                              </div>
                            )}
                            <div className={`flex items-stretch gap-3 ${task.skipped ? 'opacity-50' : ''}`}>
                              <span className="tabular-nums w-11 shrink-0 pt-3 text-end text-[11px] font-semibold text-ink-2">
                                {task.start}
                              </span>

                              <div className="flex w-11 shrink-0 flex-col items-center">
                                <button
                                  type="button"
                                  onClick={() => toggleTask(task.id)}
                                  aria-label={`Toggle ${task.title}`}
                                  className="flex w-11 shrink-0 items-center justify-center rounded-full border border-line bg-bg transition active:scale-95"
                                  style={{
                                    height: task.dur >= 55 ? '4rem' : task.dur >= 25 ? '3.25rem' : '2.75rem',
                                    color: task.skipped ? 'var(--ink-2)' : task.color,
                                  }}
                                >
                                  <Icon className="size-5" />
                                </button>
                                {!isLast && (
                                  <div
                                    aria-hidden="true"
                                    className="min-h-5 flex-1 border-l-2 border-dashed border-line"
                                  />
                                )}
                              </div>

                              <div className="flex min-w-0 flex-1 flex-col pb-4 pt-1">
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setActionTask(task)}
                                    className="flex min-w-0 flex-1 flex-col text-start outline-none"
                                  >
                                    <span className="flex items-center gap-1.5 truncate text-[11px] text-ink-2">
                                      <span className="truncate">{task.skipped ? 'Skipped today' : task.sub}</span>
                                      {isPassed && (
                                        <span className="shrink-0 rounded-full bg-[#F59E0B]/12 px-1.5 py-0.5 text-[9px] font-semibold text-[#FBBF24]">
                                          Earlier
                                        </span>
                                      )}
                                    </span>
                                    <span className={`truncate text-body-semibold font-bold ${task.done || task.skipped ? 'text-ink-2/60 line-through' : 'text-ink'}`}>
                                      {task.title}
                                    </span>
                                  </button>
                                  <div className="flex shrink-0 items-center gap-2">
                                    {task.id === '4' && (
                                      <button
                                        type="button"
                                        aria-label="Open Push-ups tracker"
                                        onClick={() => setPushupOpen(true)}
                                        className="flex size-7 items-center justify-center rounded-full border border-line bg-bg text-ink-2 transition active:scale-90"
                                      >
                                        <RiBarChartLine aria-hidden="true" className="size-3.5" />
                                      </button>
                                    )}
                                    <motion.button
                                      type="button"
                                      whileTap={reduce ? undefined : { scale: 0.85 }}
                                      animate={task.done && !reduce ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                                      onClick={() => toggleTask(task.id)}
                                      aria-label={`Mark ${task.title} as ${task.done ? 'incomplete' : 'complete'}`}
                                      className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${isPassed ? 'border-dashed' : ''}`}
                                      style={{
                                        borderColor: task.done
                                          ? '#10B981'
                                          : task.skipped
                                            ? 'var(--ink-2)'
                                            : isPassed
                                              ? 'rgba(251, 191, 36, 0.45)'
                                              : 'rgba(148, 163, 184, 0.4)',
                                        backgroundColor: task.done ? '#10B981' : 'transparent',
                                      }}
                                    >
                                      {task.skipped ? (
                                        <span aria-hidden="true" className="h-0.5 w-2.5 rounded-full bg-ink-2" />
                                      ) : (
                                        <AnimatePresence initial={false}>
                                          {task.done && (
                                            <motion.span
                                              key="check"
                                              initial={reduce ? false : { scale: 0, rotate: -25 }}
                                              animate={{ scale: 1, rotate: 0 }}
                                              exit={reduce ? { opacity: 0 } : { scale: 0, opacity: 0 }}
                                              transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                                            >
                                              <RiCheckLine className="size-3.5 text-white" />
                                            </motion.span>
                                          )}
                                        </AnimatePresence>
                                      )}
                                    </motion.button>
                                  </div>
                                </div>
                                {task.gapNote && (
                                  <span className="mt-2 text-[11px] text-ink-2">{task.gapNote}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      })
                    })()}
                  </div>
                </>
              ) : view === 'weekly' ? (
                <HabitTracker
                  className="max-w-none"
                  habits={habits.map((h, i) => ({
                    id: h.id,
                    name: h.name,
                    accent: (['emerald', 'violet', 'amber', 'rose', 'sky'][i % 5]) as HabitAccent,
                    target: 7,
                  }))}
                  initialEntries={Object.fromEntries(habits.map((h) => [h.id, h.dots.slice(-7).map(Boolean)]))}
                  todayIndex={todayWeekIndex()}
                  weekLabel={monthName.format(activeDate) + ' ' + activeDate.getFullYear()}
                  onToggle={(habitId, dayIndex, done) => {
                    haptics.select()
                    const tIdx = todayWeekIndex()
                    updateHabits(
                      habits.map((h) => {
                        if (h.id !== habitId) return h
                        const dots = [...h.dots]
                        const targetIdx = Math.max(0, dots.length - 7 + dayIndex)
                        dots[targetIdx] = done ? 1 : 0
                        return { ...h, dots, done: dayIndex === tIdx ? done : h.done }
                      }),
                    )
                    // If toggling today's column in Weekly, mirror back to matching Timeline task
                    if (dayIndex === tIdx && tasks.some((t) => linkedHabitId(t) === habitId)) {
                      updateTasks(tasks.map((t) => (linkedHabitId(t) === habitId ? { ...t, done, skipped: false } : t)))
                    }
                  }}
                  onClear={() => {
                    updateHabits(habits.map((h) => ({ ...h, dots: [...h.dots.slice(0, -7), 0, 0, 0, 0, 0, 0, 0], done: false })))
                  }}
                />
              ) : (
                /* Full Habits & Streaks view matching screenshot 3 */
                <div className="flex flex-col gap-3">
                  {/* Featured Hero Habit Card */}
                  {featured && (() => {
                    const FIcon = ICONS[featured.icon]
                    const fColor = habitColor(featured.id)
                    return (
                      <Card
                        className="health-reference-card gap-5 rounded-3xl border py-5"
                        style={{ borderColor: featured.done ? `color-mix(in srgb, ${fColor} 50%, transparent)` : 'var(--line)' }}
                      >
                        <CardContent className="flex flex-col gap-6 px-5">
                          <button
                            type="button"
                            onClick={() => toggleHabit(featured.id)}
                            className="flex w-full items-start justify-between gap-4 text-start outline-none"
                          >
                            <span
                              className="flex size-13 shrink-0 items-center justify-center rounded-full transition"
                              style={{
                                backgroundColor: featured.done ? fColor : 'color-mix(in srgb, var(--ink) 14%, transparent)',
                                color: featured.done ? '#FFFFFF' : 'var(--ink)',
                              }}
                            >
                              {featured.done ? <RiCheckLine className="size-6" /> : <FIcon className="size-6" />}
                            </span>
                            <div className="w-32 pt-1">
                              <DotMatrix dots={featured.dots} interactive color={fColor} />
                            </div>
                          </button>

                          <div className="flex items-end justify-between gap-2">
                            <div>
                              <div className="text-title-2-bold text-text-primary">{featured.name}</div>
                              <motion.div
                                key={`${featured.id}-${featured.done}`}
                                initial={reduce || !featured.done ? false : { scale: 1.15, rotate: -4 }}
                                animate={{ scale: 1, rotate: 0 }}
                                transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                                className="tabular-nums mt-1 flex origin-left items-center gap-1 text-body-semibold font-bold"
                                style={{ color: fColor }}
                              >
                                <RiFireLine aria-hidden="true" className="size-4" />
                                {featured.streak}
                              </motion.div>
                            </div>
                            <Button
                              variant="secondary"
                              size="icon"
                              onClick={() => toggleHabit(featured.id)}
                              aria-label={`Toggle ${featured.name}`}
                              className="size-9 rounded-full"
                            >
                              <RiArrowRightSLine aria-hidden="true" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })()}

                  {/* 3-Column Paginated Habit Deck */}
                  <div className="grid grid-cols-3 gap-2">
                    {deckItems.map((h) => {
                      const HIcon = ICONS[h.icon]
                      const c = habitColor(h.id)
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => toggleHabit(h.id)}
                          className="health-reference-card flex min-h-36 flex-col justify-between rounded-2xl border bg-surface p-3 text-start transition active:scale-[0.97]"
                          style={{ borderColor: h.done ? `color-mix(in srgb, ${c} 60%, transparent)` : 'var(--line)' }}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className="flex size-8 items-center justify-center rounded-full"
                                style={{
                                  backgroundColor: h.done ? c : 'color-mix(in srgb, var(--ink) 12%, transparent)',
                                  color: h.done ? '#FFFFFF' : 'var(--ink)',
                                }}
                              >
                                {h.done ? <RiCheckLine className="size-4" /> : <HIcon className="size-4" />}
                              </span>
                              {h.mode === 'dots' && (
                                <motion.span
                                  key={`${h.id}-${h.done}`}
                                  initial={reduce || !h.done ? false : { scale: 1.25 }}
                                  animate={{ scale: 1 }}
                                  transition={{ type: 'spring', stiffness: 460, damping: 20 }}
                                  className="tabular-nums flex items-center gap-0.5 text-[10.5px] font-bold"
                                  style={{ color: c }}
                                >
                                  <RiFireLine aria-hidden="true" className="size-3" />
                                  {h.streak}{h.unit ? ` ${h.unit}` : ''}
                                </motion.span>
                              )}
                            </div>
                            <div className="mt-2.5 truncate text-caption-1-semibold font-bold text-text-primary">
                              {h.name}
                            </div>
                          </div>
                          <div className="pt-2">
                            {h.mode === 'counter' ? (
                              <div className="tabular-nums flex items-baseline gap-1">
                                <span className="text-title-2-bold leading-none" style={{ color: c }}>
                                  {h.streak}
                                </span>
                                <span className="text-[10.5px] text-text-secondary">{h.unit ?? 'days'}</span>
                              </div>
                            ) : (
                              <DotMatrix dots={h.dots} interactive color={c} />
                            )}
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  {deckPages > 1 && (
                    <div className="flex items-center justify-between px-1">
                      <span className="tabular-nums text-caption-2-regular text-text-secondary">
                        {1 + deckPage * 3}–{Math.min(habits.length, 1 + deckPage * 3 + 3)} of {habits.length}
                      </span>
                      <Button
                        variant="secondary"
                        size="icon"
                        aria-label="Next habits"
                        onClick={() => setDeckPage((p) => (p + 1) % deckPages)}
                        className="size-8 rounded-full"
                      >
                        <RiArrowRightSLine aria-hidden="true" />
                      </Button>
                    </div>
                  )}

                  {/* All Habits 2-column grid */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {habits.map((h) => {
                      const HIcon = ICONS[h.icon]
                      const c = habitColor(h.id)
                      return (
                        <button
                          key={`all-${h.id}`}
                          type="button"
                          onClick={() => toggleHabit(h.id)}
                          className="health-reference-card flex flex-col justify-between gap-3 rounded-2xl border bg-surface p-3 text-start transition active:scale-[0.98]"
                          style={{ borderColor: h.done ? `color-mix(in srgb, ${c} 50%, transparent)` : 'var(--line)' }}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="flex size-7 shrink-0 items-center justify-center rounded-full"
                              style={{
                                backgroundColor: h.done ? c : 'color-mix(in srgb, var(--ink) 12%, transparent)',
                                color: h.done ? '#FFFFFF' : 'var(--ink)',
                              }}
                            >
                              {h.done ? <RiCheckLine className="size-3.5" /> : <HIcon className="size-3.5" />}
                            </span>
                            <span className="truncate text-caption-1-semibold font-bold text-text-primary">{h.name}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="tabular-nums flex items-center gap-0.5 text-[11px] font-bold" style={{ color: c }}>
                              <RiFireLine aria-hidden="true" className="size-3" />
                              {h.streak}{h.unit ? ` ${h.unit}` : ''}
                            </span>
                            <div className="w-16">
                              <DotMatrix dots={h.dots} interactive color={c} />
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom action bar: Profile button on left + floating coral + FAB on right (Timeline view) */}
            {view === 'timeline' && (
              <>
                <button
                  type="button"
                  aria-label="Open profile"
                  onClick={() => {
                    onClose()
                    onOpenProfile()
                  }}
                  className="absolute left-4 bottom-[max(1.25rem,env(safe-area-inset-bottom))] flex h-12 items-center gap-2 rounded-full border border-line bg-surface px-4 text-xs font-bold text-ink shadow-lg transition active:scale-95"
                >
                  <RiUserLine aria-hidden="true" className="size-4" />
                  <span>Profile</span>
                </button>
                <button
                  type="button"
                  aria-label="Add task"
                  onClick={() => setAdding((v) => !v)}
                  className="absolute right-4 bottom-[max(1.25rem,env(safe-area-inset-bottom))] flex size-13 items-center justify-center rounded-full text-white shadow-xl transition active:scale-95"
                  style={{ backgroundColor: '#E56B65' }}
                >
                  <RiAddLine className={`size-6 transition-transform ${adding ? 'rotate-45' : ''}`} />
                </button>
              </>
            )}
          </motion.aside>
          <AnimatePresence>
            {actionTask && (
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label={`Options for ${actionTask.title}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[110] flex items-end justify-center bg-black/55 backdrop-blur-[3px]"
                onClick={() => setActionTask(null)}
              >
                <motion.div
                  initial={reduce ? { opacity: 0 } : { y: 32, opacity: 0 }}
                  animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { y: 32, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={(e) => e.stopPropagation()}
                  className="ai-scope w-full max-w-lg rounded-t-[28px] border-t border-line bg-bg px-5 pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink shadow-2xl"
                >
                  <div aria-hidden="true" className="mx-auto mb-3 h-1 w-9 rounded-full bg-ink/25" />
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="min-w-0 leading-tight">
                      <span className="block truncate text-body-semibold font-bold text-ink">{actionTask.title}</span>
                      <span className="tabular-nums text-[11px] text-ink-2">{actionTask.start} · {actionTask.sub}</span>
                    </div>
                    <button
                      type="button"
                      aria-label="Close"
                      onClick={() => setActionTask(null)}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-ink"
                    >
                      <RiCloseLine className="size-5" />
                    </button>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => { toggleTask(actionTask.id); setActionTask(null) }}
                      className="flex items-center gap-3 rounded-2xl border border-line bg-surface/75 px-4 py-3 text-start text-sm font-semibold text-ink transition active:scale-[0.99]"
                    >
                      <RiCheckLine className="size-4.5 text-[#10B981]" />
                      {actionTask.done ? 'Mark as remaining' : 'Done earlier (log at scheduled time)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deferTask(actionTask.id)}
                      className="flex items-center gap-3 rounded-2xl border border-line bg-surface/75 px-4 py-3 text-start text-sm font-semibold text-ink transition active:scale-[0.99]"
                    >
                      <RiAlarmLine className="size-4.5 text-[#38BDF8]" />
                      Move +1h later today
                    </button>
                    <button
                      type="button"
                      onClick={() => skipTask(actionTask.id)}
                      className="flex items-center gap-3 rounded-2xl border border-line bg-surface/75 px-4 py-3 text-start text-sm font-semibold text-ink transition active:scale-[0.99]"
                    >
                      <span aria-hidden="true" className="inline-flex size-4.5 items-center justify-center rounded-full border border-ink-2 text-[10px] font-bold text-ink-2">−</span>
                      {actionTask.skipped ? 'Unskip task' : 'Skip today (no penalty)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTask(actionTask.id)}
                      className="flex items-center gap-3 rounded-2xl border border-line/60 bg-surface/40 px-4 py-3 text-start text-sm font-semibold text-[#F43F5E] transition active:scale-[0.99]"
                    >
                      <RiDeleteBinLine className="size-4.5" />
                      Delete task
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
          <PushupTrackerSheet
            open={pushupOpen}
            onClose={() => setPushupOpen(false)}
            onSaveSummary={({ totalDone, setsDone, setsCount, allDone }) => {
              updateTasks(
                tasks.map((t) =>
                  t.id === '4'
                    ? { ...t, title: `Push-ups (${setsCount} sets · ${totalDone} reps)`, sub: `${setsDone}/${setsCount} sets completed`, done: allDone }
                    : t,
                ),
              )
            }}
          />
        </div>
      )}
    </AnimatePresence>
  )
}
