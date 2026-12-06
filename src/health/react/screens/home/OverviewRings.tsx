import { useId, useState, type ReactNode } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { BTN, CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { useSeen } from '../../../../ui/motion'
import { dayKey } from '../../../core/util'
import { haptics } from '../../../core/haptics'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET, recoveryAdvice, recoveryLabel, sleepLabel } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'
import { stepGoal } from '../../../data/walking'
import { HealthIcon } from '../../../ui/HealthIcon'
import type { IconName } from '../../../ui/icons'
import { STATUS_TONE } from '../../kit'
import { WakeBars } from '../../kit/WakeBars'
import { BeamStage } from './BeamStage'
import type { DeepKind } from './DeepDive'

const tone = (kind: 'good' | 'warn' | 'bad') => STATUS_TONE[kind]
const EASE = [0.2, 0.8, 0.2, 1] as const

const ROWS: Record<DeepKind, { icon: IconName; title: string }> = {
  sleep: { icon: 'moon', title: 'Sleep' },
  recovery: { icon: 'heart', title: 'Recovery' },
  activity: { icon: 'steps', title: 'Activity' },
}

interface Reading {
  kind: DeepKind
  value: string
  sub: string
  pct: number
  color: string
  /** Real data behind it (not "No sleep yet" or "Calibrating"). */
  has: boolean
  /** On track today. */
  good: boolean
}

/** What opens under the row that was tapped: a line in words, then the parts it is made of. */
interface Detail {
  lead: string
  rows: { name: string; text: string; pct: number }[]
}

const width = (pct: number) => `${Math.max(3, Math.round(Math.min(1, Math.max(0, pct)) * 100))}%`

/** One line of the list: a small grey icon, the name, the figure in bold with a word beside it, and a thin bar in the colour of how it is going. */
function Row({ r, open, controls, active, onToggle, children }: { r: Reading; open: boolean; controls: string; active: boolean; onToggle: () => void; children?: React.ReactNode }) {
  const { icon, title } = ROWS[r.kind]
  return (
    <li>
      <motion.button
        type="button"
        whileTap={{ scale: 0.985 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        aria-label={`${title}: ${r.value}, ${r.sub}. See what is behind it.`}
        aria-expanded={open}
        aria-controls={controls}
        onClick={onToggle}
        className="block w-full rounded-2xl py-3 text-left outline-none focus-visible:bg-surface-2 active:bg-surface-2"
      >
        <span aria-hidden="true" className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-ink">
            <HealthIcon name={icon} size={17} />
          </span>
          <span className="min-w-0 flex-1 text-[1.0625rem] text-ink">{title}</span>
          <span className="shrink-0 text-right">
            <b className="num text-[1.0625rem] font-semibold text-ink">{r.value}</b>
            <span className="ml-1.5 text-[0.9375rem] text-ink-2">{r.sub}</span>
          </span>
          <span className={cn('shrink-0 text-ink-2 transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-90')}>
            <HealthIcon name="chevron" size={16} />
          </span>
        </span>
        <span aria-hidden="true" className="mt-2 block">
          <WakeBars fraction={r.pct} color={r.color} active={active} loop />
        </span>
      </motion.button>
      {children}
    </li>
  )
}

/** Under the row: what it is made of and a button to the full page behind it. Plain grey, no outline. */
function Panel({ id, r, detail, onMore }: { id: string; r: Reading; detail: Detail; onMore: () => void }) {
  const { title } = ROWS[r.kind]
  return (
    <motion.div
      id={id}
      role="region"
      aria-label={`${title} in detail`}
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.35, ease: EASE }}
      className="overflow-hidden"
    >
      <div className="mb-2 mt-1 rounded-2xl bg-surface-2 p-4">
        <p className="text-[0.9375rem] leading-snug text-ink-2">{detail.lead}</p>
        {detail.rows.length > 0 && (
          <ul className="mt-4 grid gap-3.5">
            {detail.rows.map((row, i) => (
              <li key={row.name}>
                <div className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
                  <span className="shrink-0 font-medium text-ink">{row.name}</span>
                  <span className="text-right text-ink-2">{row.text}</span>
                </div>
                <span aria-hidden="true" className="mt-1.5 block h-1 overflow-hidden rounded-full bg-surface">
                  <motion.span
                    className="block h-full origin-left rounded-full"
                    style={{ background: r.color, width: width(row.pct) }}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.6, ease: EASE, delay: 0.1 + i * 0.06 }}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
        <Button
          onClick={() => {
            haptics.tap()
            onMore()
          }}
          className={cn(BTN, 'mt-4 w-full')}
        >
          {`All about ${title.toLowerCase()}`}
        </Button>
      </div>
    </motion.div>
  )
}

/**
 * Sleep, Recovery and Activity for today as a short list on the page, the way the Money home lists where the money went: a small grey icon,
 * the name, the figure in bold with a word beside it, and a thin bar in the colour of how it is going (the only colour on the row). Says in
 * words when it is still calibrating or has nothing yet. Tapping a row opens what it is made of under it, one at a time; one button there
 * opens the full page behind it.
 */
export function OverviewRings({ data: d, onOpen, lead }: { data: AppData; onOpen: (k: DeepKind) => void; /** Drawn above the card, in the space the beam of light comes down through. */ lead?: ReactNode }) {
  const [open, setOpen] = useState<DeepKind | null>(null)
  const [watch, seen] = useSeen(0.3)
  const panelId = useId()
  const score = d.insights?.sleep?.score
  const night = d.sleep[0]
  const rec = d.insights?.recovery
  const steps = d.byId.get('steps')?.today ?? null
  const goal = stepGoal()
  const todaysWorkouts = d.workouts.filter((w) => dayKey(new Date(w.startDate)) === dayKey(d.now)).length
  const kcal = d.byId.get('calories')?.today

  const sleep: Reading =
    score !== undefined
      ? { kind: 'sleep', value: String(score), sub: sleepLabel(score), pct: score / 100, color: tone(score >= 80 ? 'good' : score >= 60 ? 'warn' : 'bad'), has: true, good: score >= 80 }
      : night
        ? { kind: 'sleep', value: fmtMinutes(night.asleepMinutes), sub: 'asleep', pct: night.asleepMinutes / SLEEP_TARGET, color: 'var(--h-sleep)', has: true, good: night.asleepMinutes >= SLEEP_TARGET * 0.9 }
        : { kind: 'sleep', value: '–', sub: 'No sleep yet', pct: 0, color: 'var(--h-sleep)', has: false, good: false }
  const recovery: Reading = rec
    ? { kind: 'recovery', value: String(rec.score), sub: recoveryLabel(rec.score), pct: rec.score / 100, color: tone(rec.score >= 70 ? 'good' : rec.score >= 40 ? 'warn' : 'bad'), has: true, good: rec.score >= 70 }
    : { kind: 'recovery', value: '–', sub: 'Calibrating', pct: 0, color: 'var(--h-body)', has: false, good: false }
  const activity: Reading =
    steps !== null
      ? { kind: 'activity', value: steps >= 1000 ? `${(steps / 1000).toFixed(1)}k` : String(Math.round(steps)), sub: `${Math.round((steps / goal) * 100)}% of goal`, pct: steps / goal, color: 'var(--h-activity)', has: true, good: steps / goal >= 0.8 }
      : { kind: 'activity', value: '–', sub: 'No steps yet', pct: 0, color: 'var(--h-activity)', has: false, good: false }

  const details: Record<DeepKind, Detail> = {
    sleep: d.insights?.sleep
      ? {
          lead: `You slept ${fmtMinutes(d.insights.sleep.asleep)} against ${fmtMinutes(SLEEP_TARGET)} to aim for.`,
          rows: d.insights.sleep.parts.map((p) => ({ name: p.name, text: p.text, pct: p.of ? p.points / p.of : 0 })),
        }
      : night
        ? { lead: `You slept ${fmtMinutes(night.asleepMinutes)} against ${fmtMinutes(SLEEP_TARGET)} to aim for.`, rows: [{ name: 'Time asleep', text: `${fmtMinutes(night.asleepMinutes)} of ${fmtMinutes(SLEEP_TARGET)}`, pct: night.asleepMinutes / SLEEP_TARGET }] }
        : { lead: 'No sleep yet. Make sure your watch or sleep app writes sleep to Health Connect, then refresh.', rows: [] },
    recovery: rec
      ? { lead: recoveryAdvice(rec.score), rows: rec.parts.map((p) => ({ name: p.name, text: p.text, pct: p.score / 100 })) }
      : { lead: 'Recovery needs a few days of sleep and heart readings to learn what is usual for you.', rows: [] },
    activity:
      steps !== null
        ? {
            lead: `${Math.round(steps).toLocaleString()} steps so far, ${Math.round((steps / goal) * 100)}% of your ${goal.toLocaleString()} goal.`,
            rows: [
              { name: 'Steps', text: `${Math.round(steps).toLocaleString()} of ${goal.toLocaleString()}`, pct: steps / goal },
              ...(kcal ? [{ name: 'Active calories', text: `${Math.round(kcal).toLocaleString()} kcal`, pct: Math.min(1, kcal / 500) }] : []),
              { name: 'Workouts', text: String(todaysWorkouts), pct: Math.min(1, todaysWorkouts) },
            ],
          }
        : { lead: 'No steps yet today. Carry your phone or wear your watch and they appear here.', rows: [] },
  }
  const readings = [sleep, recovery, activity]
  const have = readings.filter((x) => x.has)
  const good = have.filter((x) => x.good).length
  const headline = !have.length ? 'Nothing to read yet' : good === have.length ? 'You are on track' : good === 0 ? 'A quieter day' : 'Mostly on track'
  const caption = !have.length
    ? 'Sleep, recovery and steps show here once your watch shares them.'
    : good === have.length
      ? have.length === 1 ? 'It looks good today.' : `All ${have.length} look good today.`
      : good === 0
        ? 'None are at their best yet. Small steps help.'
        : `${good} of ${have.length} look good today.`

  return (
    <MotionConfig reducedMotion="user">
      <BeamStage label="Sleep, recovery and activity" lead={lead}>
        <Card ref={watch as never} className={cn(CARD, 'gap-0')}>
          <CardContent className="px-4">
            <p className="text-[0.9375rem] text-ink-2">How you are doing</p>
            <h2 className="mt-0.5 text-[1.75rem] font-medium leading-tight tracking-tight text-ink">{headline}</h2>
            <p className="mt-1 text-[0.9375rem] text-ink-2">{caption}</p>
            <ul className="mt-3">
              {readings.map((r) => (
                <Row
                  key={r.kind}
                  r={r}
                  open={open === r.kind}
                  controls={`${panelId}-${r.kind}`}
                  active={seen}
                  onToggle={() => {
                    haptics.select()
                    setOpen((cur) => (cur === r.kind ? null : r.kind))
                  }}
                >
                  <AnimatePresence initial={false}>{open === r.kind && <Panel key="panel" id={`${panelId}-${r.kind}`} r={r} detail={details[r.kind]} onMore={() => onOpen(r.kind)} />}</AnimatePresence>
                </Row>
              ))}
            </ul>
          </CardContent>
        </Card>
      </BeamStage>
    </MotionConfig>
  )
}
