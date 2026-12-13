import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { useSeen } from '../../../../ui/motion'
import { haptics } from '../../../core/haptics'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET, sleepLabel } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'
import { STRAIN_WORDS, recoveryWords, recoveryZone, sleepZone, strainTarget } from '../../../data/performance'
import { cachedSummary } from '../../../data/summary'
import { currentWalking, statsFor, stepGoal } from '../../../data/walking'
import { scoreWord, vitality } from '../../../data/vitality'
import { HealthIcon } from '../../../ui/HealthIcon'
import type { IconName } from '../../../ui/icons'
import { STATUS_TONE } from '../../kit'
import { useVersion } from '../../kit/useVersion'
import { BeamStage } from './BeamStage'
import type { DeepKind } from './DeepDive'
import type { ReactNode } from 'react'

const Ball = lazy(() => import('@/components/CrystalizedBall'))
const tone = (kind: 'good' | 'warn' | 'bad') => STATUS_TONE[kind]

const ROWS: Record<DeepKind, { icon: IconName; title: string }> = {
  sleep: { icon: 'moon', title: 'Sleep' },
  recovery: { icon: 'heart', title: 'Recovery' },
  activity: { icon: 'steps', title: 'Activity' },
}

export interface Reading {
  kind: DeepKind
  value: string
  sub: string
  pct: number
  color: string
}

const canDraw = () => {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
/** The ball's colour follows the score: green when it is going well, through amber to a warm ember when it is low. */
const lookFor = (score: number | null) => (score === null ? 'frost' : score >= 70 ? 'aurora' : score >= 55 ? 'solar' : score >= 40 ? 'plasma' : 'ember')

/** Sleep, recovery and activity for today, each as a figure, a word and a share from 0 to 1 (with a colour for how it is going). */
export function readingsOf(d: AppData): Reading[] {
  const score = d.insights?.sleep?.score
  const night = d.sleep[0]
  const rec = d.insights?.recovery
  const steps = d.byId.get('steps')?.today ?? null
  const goal = stepGoal()
  const sleep: Reading =
    score !== undefined
      ? { kind: 'sleep', value: String(score), sub: sleepLabel(score), pct: score / 100, color: tone(sleepZone(score) === 'good' ? 'good' : sleepZone(score) === 'fair' ? 'warn' : 'bad') }
      : night
        ? { kind: 'sleep', value: fmtMinutes(night.asleepMinutes), sub: 'asleep', pct: night.asleepMinutes / SLEEP_TARGET, color: 'var(--h-sleep)' }
        : { kind: 'sleep', value: '–', sub: 'No sleep yet', pct: 0, color: 'var(--h-sleep)' }
  const zone = rec ? recoveryZone(rec.score) : null
  const recovery: Reading = rec && zone
    ? { kind: 'recovery', value: String(rec.score), sub: recoveryWords(zone), pct: rec.score / 100, color: tone(zone === 'green' ? 'good' : zone === 'yellow' ? 'warn' : 'bad') }
    : { kind: 'recovery', value: '–', sub: 'Calibrating', pct: 0, color: 'var(--h-body)' }
  const strain = d.insights?.strain
  const activity: Reading = strain
    ? { kind: 'activity', value: strain.strain.toFixed(1), sub: `${STRAIN_WORDS[strain.zone]} strain`, pct: strain.strain / 21, color: 'var(--h-activity)' }
    : steps !== null
      ? { kind: 'activity', value: steps >= 1000 ? `${(steps / 1000).toFixed(1)}k` : String(Math.round(steps)), sub: `${Math.round((steps / goal) * 100)}% of goal`, pct: steps / goal, color: 'var(--h-activity)' }
      : { kind: 'activity', value: '–', sub: 'No steps yet', pct: 0, color: 'var(--h-activity)' }
  return [sleep, recovery, activity]
}

/** The strain a person's recovery suits, so the activity row can say how far along the day is. Kept for the row's hint. */
const hintFor = (d: AppData) => {
  const rec = d.insights?.recovery
  const strain = d.insights?.strain
  if (!rec || !strain) return undefined
  const [lo, hi] = strainTarget(recoveryZone(rec.score))
  return `Suits ${lo} to ${hi}`
}

/** The overall score: the AI's when it has scored the day, otherwise the phone's own blend of sleep, recovery and activity. */
function useOverall(d: AppData) {
  useVersion()
  return useMemo(() => {
    const ai = cachedSummary()?.summary.score ?? null
    if (ai !== null) return { score: ai, word: scoreWord(ai) }
    const v = vitality(d)
    return { score: v.score, word: v.word }
  }, [d])
}

/**
 * The overall score in a small glowing ball (React Bits' CrystalizedBall) on a dark disc, in light and dark themes alike, as the ball is made of
 * light. It is kept calm: a few round dots that loop slowly in small circles, a soft halo and quiet strands, and only a gentle answer to a finger.
 * It stops drawing when it is off screen, and for anyone who asked for less motion.
 */
function Globe({ score, word }: { score: number | null; word: string }) {
  const webgl = useMemo(canDraw, [])
  const still = useMemo(calm, [])
  const box = useRef<HTMLDivElement>(null)
  const [onScreen, setOnScreen] = useState(true)
  useEffect(() => {
    const el = box.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const watch = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.05 })
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return (
    <div
      ref={box}
      role="img"
      aria-label={score === null ? 'No overall score yet' : `Overall score ${score}, ${word}`}
      className="relative size-[8.5rem] shrink-0 overflow-hidden rounded-full bg-[#08110e] shadow-[0_0_0_1px_rgb(255_255_255/0.08),inset_0_0_18px_rgb(0_0_0/0.6)]"
    >
      {webgl && (
        <Suspense fallback={null}>
          <Ball
            className="absolute inset-0"
            preset={lookFor(score)}
            size={0.94}
            fill={0.62}
            strands={5}
            crackle={0.3}
            flares={0.35}
            glow={0.95}
            sparks={0.2}
            particleCount={100}
            motion="orbit"
            particleShape="round"
            depth={0.9}
            sway={0.18}
            twinkle={0.18}
            haze={0.75}
            speed={0.4}
            dustSpeed={0.4}
            interactive
            hoverStrength={0.45}
            intro
            paused={still || !onScreen}
          />
        </Suspense>
      )}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center text-center [text-shadow:0_0_12px_rgba(0,0,0,0.9),0_1px_3px_rgba(0,0,0,0.75)]">
        <div>
          <div className="num text-[2.25rem] font-semibold leading-none tracking-tight text-white">{score ?? '–'}</div>
          <div className="mt-1 text-[0.75rem] font-medium text-white/85">{word}</div>
        </div>
      </div>
    </div>
  )
}

/**
 * Today, in one card: the overall score in a small ball on the left, and on the right Sleep, Recovery and Activity as short rows, each a figure with
 * a word and a thin bar in the colour of how it is going. The step streak sits in the title row. Tapping a row opens the page behind it.
 */
export function TodayCard({ data: d, onOpen, lead }: { data: AppData; onOpen: (k: DeepKind) => void; /** Drawn above the card, in the space the beam of light comes down through. */ lead?: ReactNode }) {
  const [watch, seen] = useSeen(0.3)
  const overall = useOverall(d)
  const readings = readingsOf(d)
  const walk = currentWalking()
  const run = walk ? statsFor(walk.days, stepGoal()).streak : 0
  const hint = hintFor(d)
  return (
    <BeamStage label="Today" lead={lead}>
      <Card ref={watch as never} className={cn(CARD, 'gap-0')}>
        <CardContent className="px-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="min-w-0 truncate text-[1.375rem] font-medium leading-tight text-ink">Today</h2>
            {run > 0 && (
              <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-[0.8125rem] font-semibold text-ink">
                <span aria-hidden="true" style={{ color: 'var(--h-nutrition)' }}>
                  <HealthIcon name="flame" size={14} />
                </span>
                {run}-day streak
              </span>
            )}
          </div>
          <div className="mt-3 flex items-center gap-4">
            <Globe score={overall.score} word={overall.word} />
            <ul className="grid min-w-0 flex-1 gap-1">
              {readings.map((r) => {
                const { icon, title } = ROWS[r.kind]
                return (
                  <li key={r.kind}>
                    <button
                      type="button"
                      aria-label={`${title}: ${r.value}, ${r.sub}. See what is behind it.`}
                      onClick={() => {
                        haptics.select()
                        onOpen(r.kind)
                      }}
                      className="block w-full rounded-xl py-1.5 text-left outline-none focus-visible:bg-surface-2 active:bg-surface-2"
                    >
                      <span aria-hidden="true" className="flex items-center gap-2">
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-ink">
                          <HealthIcon name={icon} size={13} />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[0.9375rem] text-ink">{title}</span>
                        <b className="num shrink-0 text-[0.9375rem] font-semibold text-ink">{r.value}</b>
                      </span>
                      <span aria-hidden="true" className="mt-1 flex items-center gap-2">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                          <span className="block h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${seen ? Math.max(3, Math.min(100, r.pct * 100)) : 0}%`, background: r.color }} />
                        </span>
                      </span>
                      <span aria-hidden="true" className="mt-0.5 block truncate text-[0.75rem] text-ink-2">{r.kind === 'activity' && hint ? `${r.sub}. ${hint}` : r.sub}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </CardContent>
      </Card>
    </BeamStage>
  )
}
