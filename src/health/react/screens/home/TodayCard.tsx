import { Button } from '@/components/motion/button/base'
import { haptics } from '../../../core/haptics'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET, sleepLabel } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'
import { STRAIN_WORDS, recoveryWords, recoveryZone } from '../../../data/performance'
import { stepGoal } from '../../../data/walking'
import { recoveryScoreColor, sleepScoreColor, strainScoreColor } from '../../kit/tones'
import { ReferenceGauge } from '../../kit/ReferenceGauge'
import { OverviewSnapshot } from './OverviewSnapshot'
import type { DeepKind } from './DeepDive'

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
      ? { kind: 'sleep', value: String(score), sub: sleepLabel(score), pct: score / 100, color: sleepScoreColor(score) }
      : night
        ? { kind: 'sleep', value: fmtMinutes(night.asleepMinutes), sub: 'asleep', pct: night.asleepMinutes / SLEEP_TARGET, color: 'var(--ink-2)' }
        : { kind: 'sleep', value: '–', sub: 'No sleep yet', pct: 0, color: 'var(--ink-2)' }
  const zone = rec ? recoveryZone(rec.score) : null
  const recovery: Reading = rec && zone
    ? { kind: 'recovery', value: String(rec.score), sub: recoveryWords(zone), pct: rec.score / 100, color: recoveryScoreColor(rec.score) }
    : { kind: 'recovery', value: '–', sub: 'Calibrating', pct: 0, color: 'var(--ink-2)' }
  const strain = d.insights?.strain
  const activity: Reading = strain
    ? { kind: 'activity', value: strain.strain.toFixed(1), sub: `${STRAIN_WORDS[strain.zone]} strain`, pct: strain.strain / 21, color: strainScoreColor(strain.strain) }
    : steps !== null
      ? { kind: 'activity', value: steps >= 1000 ? `${(steps / 1000).toFixed(1)}k` : String(Math.round(steps)), sub: `${Math.round((steps / goal) * 100)}% of goal`, pct: steps / goal, color: 'var(--health-strain, var(--h-water))' }
      : { kind: 'activity', value: '–', sub: 'No steps yet', pct: 0, color: 'var(--ink-2)' }
  return [sleep, recovery, activity]
}

/** The dials and the four monitor shortcuts share one surface. */
export function TodayCard({ data: d, onOpen }: { data: AppData; onOpen: (k: DeepKind) => void }) {
  const readings = readingsOf(d)
  return (
    <section aria-label="Today" className="health-reference-card mb-3 rounded-3xl border border-border-button-default px-2 pt-2 pb-1">
      <div className="grid grid-cols-3 gap-1 pb-1">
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
              className="ai-scope h-auto min-w-0 w-full flex-col justify-start gap-1 whitespace-normal rounded-3xl p-1 text-text-primary outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <span aria-hidden="true" className="mb-1 block w-full max-w-19">
                <ReferenceGauge value={r.pct * max} max={max} color={r.color} label={title} compact replay={false} missing={r.value === '–'} formatValue={format} />
              </span>
              <span aria-hidden="true" className="text-body-2-semibold">{title}</span>
              <span aria-hidden="true" className="text-caption-2-regular text-text-secondary text-pretty">{r.kind === 'activity' && d.insights?.strain ? STRAIN_WORDS[d.insights.strain.zone] : r.sub}</span>
            </Button>
          )
        })}
      </div>
      <OverviewSnapshot data={d} />
    </section>
  )
}
