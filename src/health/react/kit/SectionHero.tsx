/**
 * The top of Heart, Sleep and Activity: one big figure with a ring, a few small ones, and a chart, in the same cards as Home, so every
 * section opens with its answer before the detail cards.
 */
import type { ReactNode } from 'react'
import { dayKey } from '../../core/util'
import type { AppData } from '../../data/health'
import type { InfoKey } from '../../data/info'
import { sleepLabel } from '../../data/insights'
import { METRICS, fmtMinutes } from '../../data/metrics'
import { spo2Level } from '../../data/spo2'
import { LEVELS, levelOf } from '../../data/stress'
import { stepGoal } from '../../data/walking'
import { HealthIcon } from '../../ui/HealthIcon'
import type { IconName } from '../../ui/icons'
import { HCard } from '../ui'
import { SleepNightsChart, StepsWeekChart } from './AiCharts'
import { InfoButton } from './InfoButton'
import { Ring } from './Ring'
import { n0 } from './format'
import { LEVEL_TONE } from './tones'
import { useVersion } from './useVersion'

const metricById = new Map(METRICS.map((m) => [m.id, m]))

const IconTile = ({ name, size }: { name: IconName; size: number }) => (
  <span aria-hidden="true" className="flex items-center justify-center rounded-xl bg-surface-2 p-2 text-ink" style={{ width: size + 16, height: size + 16 }}>
    <HealthIcon name={name} size={size} />
  </span>
)

export interface BigRingCardProps {
  /** The big figure ("6h 12m", "8,432"). */
  value: string
  /** What it is ("Slept last night"). */
  label: string
  /** A line under it ("of 8,000", "Sleep score 74, fair"). */
  sub: string
  /** How far round the ring goes, 0 to 1. */
  pct: number
  /** The colour of the arc, as a CSS value. */
  tone: string
  icon: IconName
  /** Adds the "i" next to the label. */
  info?: InfoKey
  /** Makes the whole card a button that does this (not with `info`, which is a button of its own), named for a screen reader by `openLabel`. */
  onOpen?: () => void
  openLabel?: string
}

/** One big figure on the left and a ring with an icon on the right, the answer a section opens with. */
export function BigRingCard({ value, label, sub, pct, tone, icon, info, onOpen, openLabel }: BigRingCardProps) {
  return (
    <HCard onClick={onOpen} label={openLabel}>
      <section aria-label={label} className="flex items-center justify-between gap-3 py-1">
        <div className="grid min-w-0 gap-1.5">
          <b className="num text-[2.6rem] leading-none tracking-tight text-ink">{value}</b>
          <span className="flex items-center gap-1 font-semibold text-ink">
            {label}
            {info && <InfoButton info={info} />}
          </span>
          <span className="text-[0.9375rem] font-medium text-ink-2">{sub}</span>
        </div>
        <Ring pct={pct} size={104} stroke={10} tone={tone}>
          <IconTile name={icon} size={20} />
        </Ring>
      </section>
    </HCard>
  )
}

export interface MiniRingCardProps {
  value: string
  label: string
  pct: number
  tone: string
  icon: IconName
  /** Past the target: the ring turns red. */
  over?: boolean
  /** Makes the whole card a button that does this, named for a screen reader by `openLabel`. */
  onOpen?: () => void
  openLabel?: string
}

/** A small tile with one figure, what it is, and a ring with an icon: three of these sit in a row under the big one. */
export function MiniRingCard({ value, label, pct, tone, icon, over, onOpen, openLabel }: MiniRingCardProps) {
  return (
    <HCard className="min-w-0" onClick={onOpen} label={openLabel}>
      <section aria-label={label} className="grid content-start gap-0.5">
        <b className="whitespace-nowrap text-xl font-bold tabular-nums tracking-tight text-ink">{value}</b>
        <span className="text-[0.8125rem] font-semibold text-ink-2">{label}</span>
        <Ring pct={pct} size={62} stroke={6} tone={tone} over={over} className="mx-auto mt-3.5">
          <IconTile name={icon} size={16} />
        </Ring>
      </section>
    </HCard>
  )
}

function Row({ children }: { children: ReactNode[] }) {
  const cards = children.filter(Boolean)
  if (!cards.length) return null
  return <div className={`grid gap-3 ${cards.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>{cards}</div>
}

export interface SectionHeroProps {
  data: AppData
}

/** The top of the Heart page: resting heart rate (or the latest heart rate) with a ring, then HRV, blood oxygen and stress. Nothing without a heart reading. */
export function HeartHero({ data: d }: SectionHeroProps) {
  const rhr = d.byId.get('restingHeartRate')?.latest?.value
  const hr = d.byId.get('heartRate')?.latest?.value
  const main = rhr ?? hr
  if (main === undefined) return null
  const hrv = d.byId.get('heartRateVariability')?.latest?.value
  const st = d.stress ? (d.stress.today ?? d.stress.now?.score ?? null) : null
  return (
    <div className="grid gap-3">
      <BigRingCard value={String(Math.round(main))} label={rhr !== undefined ? 'Resting heart rate' : 'Heart rate'} sub="beats a minute, latest reading" pct={1} tone="var(--h-heart)" icon="pulse" info="resting" />
      <Row>
        {[
          hrv !== undefined && <MiniRingCard key="hrv" value={String(Math.round(hrv))} label="HRV, ms" pct={Math.min(1, hrv / 100)} tone="var(--h-heart)" icon="activity" />,
          d.spo2 && <MiniRingCard key="spo2" value={`${Math.round(d.spo2.latest.value)}%`} label="Blood oxygen" pct={d.spo2.latest.value / 100} tone={LEVEL_TONE[spo2Level(d.spo2.latest.value)]} icon="wind" />,
          st !== null && <MiniRingCard key="stress" value={String(Math.round(st))} label={`Stress, ${LEVELS[levelOf(st)].toLowerCase()}`} pct={st / 100} tone={LEVEL_TONE[levelOf(st)]} icon="zap" />,
        ]}
      </Row>
    </div>
  )
}

/** The top of the Sleep page: last night's time asleep against 7 h 30 m with a ring, and the last nights as columns. Nothing without sleep. */
export function SleepHero({ data: d }: SectionHeroProps) {
  const s = d.sleep[0]
  if (!s) return null
  const score = d.insights?.sleep?.score
  const night = dayKey(new Date(s.end)) === dayKey(d.now)
  return (
    <div className="grid gap-3">
      <BigRingCard
        value={fmtMinutes(s.asleepMinutes)}
        label={night ? 'Slept last night' : 'Last sleep'}
        sub={score !== undefined ? `Sleep score ${score}, ${sleepLabel(score).toLowerCase()}` : 'of a 7 h 30 m target'}
        pct={s.asleepMinutes / 450}
        tone="var(--h-sleep)"
        icon="moon"
        info={score !== undefined ? 'sleepScore' : undefined}
      />
      <ChartCard>
        <SleepNightsChart data={d} />
      </ChartCard>
    </div>
  )
}

/** The top of the Activity page: steps against the goal with a ring, then distance, active calories and workouts today, and the week of steps. Nothing without steps. */
export function ActivityHero({ data: d }: SectionHeroProps) {
  useVersion()
  const steps = d.byId.get('steps')?.today
  if (steps === undefined || steps === null) return null
  const goal = stepGoal()
  const dist = d.byId.get('distance')?.today
  const kcal = d.byId.get('calories')?.today
  const todays = d.workouts.filter((w) => dayKey(new Date(w.startDate)) === dayKey(d.now)).length
  return (
    <div className="grid gap-3">
      <BigRingCard value={n0(steps)} label="Steps today" sub={`of ${n0(goal)}`} pct={steps / goal} tone="var(--h-activity)" icon="steps" />
      <Row>
        {[
          dist ? <MiniRingCard key="dist" value={metricById.get('distance')!.format(dist)} label="Distance" pct={Math.min(1, steps / goal)} tone="var(--h-activity)" icon="walk" /> : null,
          kcal ? <MiniRingCard key="kcal" value={n0(kcal)} label="Active kcal" pct={Math.min(1, kcal / 500)} tone="#e0523f" icon="flame" /> : null,
          <MiniRingCard key="wk" value={String(todays)} label={todays === 1 ? 'Workout today' : 'Workouts today'} pct={Math.min(1, todays / 1)} tone="var(--h-activity)" icon="dumbbell" />,
        ]}
      </Row>
      <ChartCard>
        <StepsWeekChart />
      </ChartCard>
    </div>
  )
}

function ChartCard({ children }: { children: ReactNode }) {
  return <HCard>{children}</HCard>
}

/**
 * The hero at the top of Heart, Sleep or Activity, picked by `kind`. It is the same as using `HeartHero`, `SleepHero` or `ActivityHero`
 * directly. Draws nothing when there is no reading to put in it, so a screen can always render it.
 */
export function SectionHero({ kind, data }: SectionHeroProps & { kind: 'heart' | 'sleep' | 'activity' }) {
  if (kind === 'heart') return <HeartHero data={data} />
  if (kind === 'sleep') return <SleepHero data={data} />
  return <ActivityHero data={data} />
}
