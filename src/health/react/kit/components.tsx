/**
 * The everyday cards and lists: one measurement as a tile, last night's sleep, the sleep and workout lists, the strips of bars under a
 * figure, and the message that says what to do when Health Connect has not been allowed to share something.
 */
import type { Workout } from '@capgo/capacitor-health'
import type { CSSProperties, ReactNode } from 'react'
import { useToday } from '../../../data/useToday'
import { haptics } from '../../core/haptics'
import type { TabId } from '../../core/store'
import { ago, dateTime, num, prettify, time } from '../../core/util'
import { toast } from '../../core/notify'
import { requestAccess } from '../../core/events'
import { Health } from '../../data/health'
import { fmtDistance, fmtMinutes } from '../../data/metrics'
import type { Metric } from '../../data/metrics'
import type { MetricResult, SleepSession } from '../../data/types'
import { HealthIcon } from '../../ui/HealthIcon'
import { metricIcon, workoutIcon } from '../../ui/icons'
import { useIntro } from '../../../ui/motion'
import { HButton } from '../ui'
import { CardHead, KitCard, Source, Sub, Value } from './primitives'
import { series, splitUnit } from './format'
import { GROUP_SLUG, STAGE_TONE } from './tones'

// ---------- strips of bars ----------

export interface BarStripProps {
  /** One bar each: its height (0 to 100), and optionally its own colour and kind. `empty` is a day with no reading, `last` the one to pick out. */
  bars: { height: number; tone?: string; kind?: 'empty' | 'last' | 'asleep' }[]
  /** What the strip shows. The figure it illustrates should be written beside it, so this is for a screen reader. */
  label: string
  /** The colour of the bars that have none of their own. Defaults to the colour of the card (`--c`). */
  tone?: string
  className?: string
}

/** A row of thin vertical bars, the building block of `Bars`, `HourlyBars` and the stress and blood oxygen strips. */
export function BarStrip({ bars, label, tone = 'var(--c, var(--h-activity))', className = '' }: BarStripProps) {
  const intro = useIntro()
  return (
    <div role="img" aria-label={label} title={label} className={`mt-2.5 flex h-10 items-end gap-0.5 ${className}`}>
      {bars.map((b, i) => {
        const own = b.tone ?? tone
        const background = b.kind === 'empty' ? 'var(--line)' : b.kind === 'last' ? own : b.kind === 'asleep' ? `color-mix(in srgb, var(--h-sleep) 35%, transparent)` : `color-mix(in srgb, ${own} 38%, transparent)`
        return (
          <i
            key={i}
            style={{ height: `${b.height}%`, background, '--i': i } as CSSProperties}
            className={`block min-w-0.5 flex-1 origin-bottom rounded-t-[3px] rounded-b-[1px] ${intro ? 'animate-[bar-rise_0.7s_cubic-bezier(0.22,1,0.36,1)_both] [animation-delay:calc(var(--i)*14ms)] motion-reduce:animate-none' : ''}`}
          />
        )
      })}
    </div>
  )
}

export interface BarsProps {
  /** One value for each day, oldest first; the last one (today) is picked out. */
  values: number[]
  label: string
  tone?: string
}

/** Bars for the last few days, today in the full colour and a day with nothing as a faint stub. */
export function Bars({ values, label, tone }: BarsProps) {
  const max = Math.max(...values, 1)
  return (
    <BarStrip
      label={label}
      tone={tone}
      bars={values.map((v, i) => ({ height: Math.max(6, (v / max) * 100), kind: i === values.length - 1 ? 'last' : v === 0 ? 'empty' : undefined }))}
    />
  )
}

export interface HourlyBarsProps {
  /** Average heart rate in each hour of today (24 values, `null` for an hour without readings). */
  hourly: (number | null)[]
  /** The hour to pick out. Defaults to the current hour. */
  hour?: number
}

/** The heart rate hour by hour for today. */
export function HourlyBars({ hourly, hour }: HourlyBarsProps) {
  const now = useToday().getHours()
  const vals = hourly.filter(num)
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  return (
    <BarStrip
      label="Average heart rate by hour, today"
      bars={hourly.map((v, i) => ({
        height: v === null ? 6 : 25 + (hi === lo ? 40 : ((v - lo) / (hi - lo)) * 75),
        kind: v === null ? 'empty' : i === (hour ?? now) ? 'last' : undefined,
      }))}
    />
  )
}

// ---------- a measurement ----------

export interface MetricCardProps {
  result: MetricResult
  metric: Metric
  /** How many days the screen covers (1 is today). */
  days: number
  /** The end of the range, normally `data.now`. */
  now: Date
  /** Makes the card a shortcut to this tab (as the Home tiles that open Heart or Sleep). */
  go?: TabId
  goLabel?: string
}

/**
 * One measurement as a tile: its name, the latest figure or today's total, when it was read, the range, and a strip of bars for the
 * days (totals) or the hours of today (heart rate). Put these in a `CardGrid`; they take half a row.
 */
export function MetricCard({ result: r, metric: m, days, now, go, goLabel }: MetricCardProps) {
  const slug = GROUP_SLUG[m.group]
  const head = <CardHead icon={metricIcon(m.id)} label={r.label} slug={slug} />
  const card = (children: ReactNode) => (
    <KitCard slug={slug} wide={false} go={go} goLabel={goLabel ?? (go ? `${r.label}, open ${go}` : undefined)}>
      {head}
      {children}
    </KitCard>
  )

  if (m.kind === 'sum') {
    const total = (r.daily ?? []).reduce((a, d) => a + d.value, 0)
    return card(
      <>
        <Value text={m.format(r.today ?? 0)} />
        <Sub>{days === 1 ? 'today' : `today · avg ${m.format(total / days)} a day`}</Sub>
        {days > 1 && <Bars values={series(r, days, now)} label={`${r.label} each day, last ${days} days`} />}
      </>,
    )
  }

  const l = r.latest
  const [avg, unit] = num(r.avg) ? splitUnit(m.format(r.avg)) : ['', '']
  return card(
    <>
      {l ? <Value text={l.text ?? m.format(l.value)} /> : <p className="mt-2 type-greeting text-ink">–</p>}
      {l && <Sub>{ago(l.at)}</Sub>}
      {r.kind === 'stat' && num(r.avg) && num(r.min) && num(r.max) && (
        <Sub>{`avg ${avg} · range ${splitUnit(m.format(r.min))[0]}–${splitUnit(m.format(r.max))[0]} ${unit}`.trim()}</Sub>
      )}
      {r.hourly && (
        <>
          <HourlyBars hourly={r.hourly} />
          <Sub>today by hour</Sub>
        </>
      )}
      {l?.source && <Source>{l.source}</Source>}
    </>,
  )
}

// ---------- sleep ----------

export interface StageBarProps {
  /** Minutes in each stage (`deep`, `light`, `rem`, `awake`…). Stages with no minutes are left out. */
  stages: Record<string, number>
  /** Draw only the bar, not the legend under it. */
  compact?: boolean
}

/** One bar for how a night was split into stages, with a legend that writes the minutes. Nothing when there are no stages. */
export function StageBar({ stages, compact = false }: StageBarProps) {
  const entries = Object.entries(stages).filter(([, v]) => v > 0)
  const intro = useIntro()
  if (!entries.length) return null
  return (
    <div>
      <div aria-hidden="true" className="mt-3 flex h-3.5 gap-0.5 overflow-hidden rounded-full">
        {entries.map(([k, v]) => (
          <i
            key={k}
            style={{ flex: `${v} 1 0`, background: STAGE_TONE[k] ?? '#94a3b8' }}
            className={`block min-w-[3px] origin-left ${intro ? 'animate-[bar-reveal_0.9s_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none' : ''}`}
          />
        ))}
      </div>
      {!compact && (
        <ul className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-sm text-ink-2">
          {entries.map(([k, v]) => (
            <li key={k} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 rounded-full" style={{ background: STAGE_TONE[k] ?? '#94a3b8' }} />
              {prettify(k)} {fmtMinutes(v)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export interface LastSleepCardProps {
  /** Newest first, as `data.sleep` is. */
  sessions: SleepSession[]
  /** Smaller: no source, and the bar without its legend (as on Home). */
  compact?: boolean
  go?: TabId
  goLabel?: string
}

/** Last night's sleep: how long, from when to when, and the stage bar. Nothing when there is no sleep. */
export function LastSleepCard({ sessions, compact = false, go, goLabel }: LastSleepCardProps) {
  const last = sessions[0]
  if (!last) return null
  return (
    <KitCard slug="sleep" go={go} goLabel={goLabel ?? (go ? 'Sleep details' : undefined)}>
      <CardHead icon="moon" label="Last sleep" slug="sleep" />
      <Value text={fmtMinutes(last.asleepMinutes)} />
      <Sub>{`${time(last.start)} to ${time(last.end)}${!compact && last.source ? ` · ${last.source}` : ''}`}</Sub>
      <StageBar stages={last.stages} compact={compact} />
    </KitCard>
  )
}

function ListRow({ icon, title, sub, end }: { icon?: ReactNode; title: string; sub: string; end: string }) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
      {icon}
      <div className="min-w-0 flex-1">
        <b className="block font-semibold text-ink">{title}</b>
        <small className="block text-sm text-ink-2">{sub}</small>
      </div>
      <span className="font-semibold tabular-nums text-ink">{end}</span>
    </li>
  )
}

/** The earlier nights, newest first, up to two weeks (the latest night is `LastSleepCard`). */
export interface SleepListProps {
  sessions: SleepSession[]
}
export function SleepList({ sessions }: SleepListProps) {
  const rows = sessions.slice(1, 15)
  if (!rows.length) return null
  return (
    <ul aria-label="Earlier nights" className="rounded-3xl bg-surface px-4 shadow-[0_0_0_1px_var(--ring)]">
      {rows.map((s) => (
        <ListRow key={s.start} title={dateTime(s.start)} sub={`${time(s.start)} to ${time(s.end)}`} end={fmtMinutes(s.asleepMinutes)} />
      ))}
    </ul>
  )
}

export interface WorkoutListProps {
  workouts: Workout[]
}

/** The latest workouts (up to 20): the kind, when, how far, how many calories, and how long. For the heart rate of each, use `WorkoutSection`. */
export function WorkoutList({ workouts }: WorkoutListProps) {
  const rows = workouts.slice(0, 20)
  if (!rows.length) return null
  return (
    <ul aria-label="Workouts" className="rounded-3xl bg-surface px-4 shadow-[0_0_0_1px_var(--ring)]">
      {rows.map((w) => {
        const bits = [w.totalDistance ? fmtDistance(w.totalDistance) : '', w.totalEnergyBurned ? `${Math.round(w.totalEnergyBurned)} kcal` : '', w.sourceName ?? ''].filter(Boolean)
        return (
          <ListRow
            key={`${w.startDate}-${w.workoutType}`}
            icon={<span aria-hidden="true" className="flex text-[var(--h-activity)]"><HealthIcon name={workoutIcon(w.workoutType)} size={22} /></span>}
            title={prettify(w.workoutType)}
            sub={[dateTime(w.startDate), ...bits].join(' · ')}
            end={fmtMinutes(w.duration / 60)}
          />
        )
      })}
    </ul>
  )
}

// ---------- missing permission ----------

export interface AccessNoteProps {
  /** What is missing, in plain words. */
  message: string
}

/**
 * The message for data that Health Connect has not been allowed to share: it says what is missing and offers the two ways to fix it,
 * ask again or open Health Connect itself. (A plain note, with no buttons, is `Note`.)
 */
export function AccessNote({ message }: AccessNoteProps) {
  const open = () => {
    haptics.tap()
    Health.openHealthConnectSettings().catch(() => toast('Open Health Connect from your phone settings.'))
  }
  return (
    <div role="group" aria-label="Allow access" className="rounded-3xl bg-surface p-4 shadow-[0_0_0_1px_var(--ring)]">
      <p className="text-ink">{message}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <HButton onClick={requestAccess}>Allow access</HButton>
        <HButton tone="soft" onClick={open}>Open Health Connect</HButton>
      </div>
      <p className="mt-3 text-sm text-ink-2">
        If the allow screen does not appear, Android has stopped asking. Tap Open Health Connect, then App permissions, then Health to AI, and switch the data on.
      </p>
    </div>
  )
}
