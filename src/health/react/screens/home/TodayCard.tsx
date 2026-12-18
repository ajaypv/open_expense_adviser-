import { RiArrowRightSLine, RiFireLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { haptics } from '../../../core/haptics'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET, sleepLabel } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'
import { STRAIN_WORDS, recoveryWords, recoveryZone, sleepZone } from '../../../data/performance'
import { currentWalking, statsFor, stepGoal } from '../../../data/walking'
import { STATUS_TONE } from '../../kit'
import { ReferenceGauge } from '../../kit/ReferenceGauge'
import { OverviewSnapshot } from './OverviewSnapshot'
import type { DeepKind } from './DeepDive'

const tone = (kind: 'good' | 'warn' | 'bad') => STATUS_TONE[kind]
const CHART_COLOR: Record<DeepKind, string> = { sleep: 'var(--health-sleep)', recovery: 'var(--health-recovery)', activity: 'var(--health-strain)' }
const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

export interface Reading {
  kind: DeepKind
  value: string
  sub: string
  pct: number
  color: string
}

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

/** Three immediately available readings, each opening its existing detail screen. */
export function TodayCard({ data: d, onOpen }: { data: AppData; onOpen: (k: DeepKind) => void }) {
  const readings = readingsOf(d)
  const walk = currentWalking()
  const run = walk ? statsFor(walk.days, stepGoal()).streak : 0
  return (
    <section aria-label="Today" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-body-semibold text-text-primary">Today</h2>
        <time dateTime={d.now.toISOString()} className="rounded-full bg-background-primary-default px-4 py-2 text-caption-1-medium text-text-secondary">{dateLabel.format(d.now)}</time>
        {run > 0 && <span className="flex items-center gap-1 text-caption-1-medium text-text-secondary"><RiFireLine aria-hidden="true" className="size-4" />{run}<span className="sr-only">-day streak</span></span>}
      </div>
      <div className="grid grid-cols-3 gap-1">
        {readings.map((r) => {
          const title = r.kind === 'sleep' ? 'Sleep' : r.kind === 'recovery' ? 'Recovery' : d.insights?.strain ? 'Strain' : 'Activity'
          const percent = (r.kind === 'sleep' && !!d.insights?.sleep) || (r.kind === 'recovery' && !!d.insights?.recovery)
          const max = r.kind === 'activity' ? d.insights?.strain ? 21 : stepGoal() : r.kind === 'sleep' && !d.insights?.sleep ? SLEEP_TARGET : 100
          const format = (value: number) => {
            if (r.kind === 'sleep' && !d.insights?.sleep) return fmtMinutes(value)
            if (r.kind === 'activity') return d.insights?.strain ? value.toFixed(1) : value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(Math.round(value))
            return `${Math.round(value)}${percent ? '%' : ''}`
          }
          return (
            <Button
              key={r.kind}
              variant="ghost"
              aria-label={`${title}: ${r.value}, ${r.sub}. See what is behind it.`}
              onClick={() => { haptics.select(); onOpen(r.kind) }}
              className="ai-scope h-auto min-w-0 w-full flex-col gap-2 rounded-3xl p-1 text-text-primary hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <span aria-hidden="true" className="block w-full">
                <ReferenceGauge value={r.pct * max} max={max} color={CHART_COLOR[r.kind]} label={title} compact missing={r.value === '–'} formatValue={format} />
              </span>
              <span aria-hidden="true" className="flex items-center gap-1 text-body-2-semibold">{title}<RiArrowRightSLine className="size-3 rtl:rotate-180" /></span>
              <span aria-hidden="true" className="min-h-8 max-w-full text-caption-2-regular text-text-secondary text-pretty">{r.sub}</span>
            </Button>
          )
        })}
      </div>
      <p className="text-caption-2-regular text-text-secondary">Estimates from your connected health data.</p>
      <OverviewSnapshot data={d} />
    </section>
  )
}
