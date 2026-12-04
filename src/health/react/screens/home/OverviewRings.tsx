import type { AppData } from '../../../data/health'
import { SLEEP_TARGET, recoveryLabel, sleepLabel } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'
import { stepGoal } from '../../../data/walking'
import { HealthIcon } from '../../../ui/HealthIcon'
import type { IconName } from '../../../ui/icons'
import { STATUS_TONE } from '../../kit'
import { HCard, HMeter } from '../../ui'
import type { DeepKind } from './DeepDive'

const tone = (kind: 'good' | 'warn' | 'bad') => STATUS_TONE[kind]

const GAUGES: Record<DeepKind, { icon: IconName; accent: string }> = {
  sleep: { icon: 'moon', accent: 'var(--h-sleep)' },
  recovery: { icon: 'heart', accent: 'var(--h-heart)' },
  activity: { icon: 'steps', accent: 'var(--h-activity)' },
}

function Gauge({ kind, label, value, sub, pct, color, onOpen }: { kind: DeepKind; label: string; value: string; sub: string; pct: number; color: string; onOpen: (k: DeepKind) => void }) {
  const { icon, accent } = GAUGES[kind]
  return (
    <HCard className="health-overview-gauge health-overview-press min-w-0" label={`${label}: ${value}, ${sub}. See what is behind it.`} onClick={() => onOpen(kind)}>
      <span aria-hidden="true" className="flex items-center justify-between gap-1">
        <span className="health-overview-icon grid size-8 shrink-0 place-items-center rounded-xl" style={{ color: accent }}>
          <HealthIcon name={icon} size={16} />
        </span>
        <span className="shrink-0 text-ink-2"><HealthIcon name="chevron" size={14} /></span>
      </span>
      <span className="mt-2 block text-xs font-semibold text-ink-2">{label}</span>
      <b className="num block text-[clamp(1.25rem,5vw,2rem)] leading-tight tracking-tight text-ink">{value}</b>
      <span className="block min-h-8 text-xs leading-snug text-ink-2">{sub}</span>
      <div className="health-overview-meter mt-1.5">
        <HMeter label={`${label}, ${value}, ${sub}`} fraction={pct} tone={color} />
      </div>
    </HCard>
  )
}

/**
 * The three gauges at the top of Home for today: Sleep, Recovery and Activity. Each is coloured by how the day is going and says in words
 * when it is still calibrating or has nothing yet. Tapping one opens the page with what is behind it.
 */
export function OverviewRings({ data: d, onOpen }: { data: AppData; onOpen: (k: DeepKind) => void }) {
  const score = d.insights?.sleep?.score
  const night = d.sleep[0]
  const rec = d.insights?.recovery
  const steps = d.byId.get('steps')?.today ?? null
  const goal = stepGoal()
  return (
    <section aria-label="Sleep, recovery and activity" className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
      {score !== undefined ? (
        <Gauge kind="sleep" label="Sleep" value={String(score)} sub={sleepLabel(score)} pct={score / 100} color={tone(score >= 80 ? 'good' : score >= 60 ? 'warn' : 'bad')} onOpen={onOpen} />
      ) : night ? (
        <Gauge kind="sleep" label="Sleep" value={fmtMinutes(night.asleepMinutes)} sub="asleep" pct={night.asleepMinutes / SLEEP_TARGET} color="var(--h-sleep)" onOpen={onOpen} />
      ) : (
        <Gauge kind="sleep" label="Sleep" value="–" sub="No sleep yet" pct={0} color="var(--h-sleep)" onOpen={onOpen} />
      )}
      {rec ? (
        <Gauge kind="recovery" label="Recovery" value={String(rec.score)} sub={recoveryLabel(rec.score)} pct={rec.score / 100} color={tone(rec.score >= 70 ? 'good' : rec.score >= 40 ? 'warn' : 'bad')} onOpen={onOpen} />
      ) : (
        <Gauge kind="recovery" label="Recovery" value="–" sub="Calibrating" pct={0} color="var(--h-body)" onOpen={onOpen} />
      )}
      {steps !== null ? (
        <Gauge
          kind="activity"
          label="Activity"
          value={steps >= 1000 ? `${(steps / 1000).toFixed(1)}k` : String(Math.round(steps))}
          sub={`${Math.round((steps / goal) * 100)}% of goal`}
          pct={steps / goal}
          color="var(--h-activity)"
          onOpen={onOpen}
        />
      ) : (
        <Gauge kind="activity" label="Activity" value="–" sub="No steps yet" pct={0} color="var(--h-activity)" onOpen={onOpen} />
      )}
    </section>
  )
}
