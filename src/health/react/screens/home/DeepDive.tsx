import type { CSSProperties, ReactNode } from 'react'
import { typicalRange } from '../../../data/baseline'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET, recoveryAdvice, recoveryLabel, sleepLabel } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'
import { currentWalking, stepGoal } from '../../../data/walking'
import type { TabId } from '../../../core/store'
import { InfoButton, PBar, Spark } from '../../kit'
import { useHealthUi } from '../../HealthUi'
import { HButton, HSheet } from '../../ui'

export type DeepKind = 'sleep' | 'recovery' | 'activity'

const DAYS = 14

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-3xl bg-surface p-4 shadow-[0_0_0_1px_var(--ring)]">
      <h3 className="font-semibold text-ink">{title}</h3>
      {children}
    </section>
  )
}

function Trend({ title, values, label, fmt, tone }: { title: string; values: (number | null)[]; label: string; fmt: (v: number) => string; tone: string }) {
  const recent = values.slice(-DAYS)
  const have = recent.filter((v): v is number => v !== null)
  const band = typicalRange(values)
  if (have.length < 2) {
    return (
      <Block title={title}>
        <p className="mt-1 text-[0.9375rem] text-ink-2">Not enough days yet to draw a line.</p>
      </Block>
    )
  }
  const avg = have.reduce((a, b) => a + b, 0) / have.length
  return (
    <Block title={title}>
      <Spark values={recent} label={label} band={band} tone={tone} />
      <p className="mt-2 text-[0.9375rem] text-ink-2">{`Average ${fmt(avg)} over ${have.length} days${band ? `. Your usual range is ${fmt(band.lo)} to ${fmt(band.hi)}.` : '.'}`}</p>
    </Block>
  )
}

function Parts({ rows }: { rows: { name: string; text: string; pct: number }[] }) {
  return (
    <Block title="What it is made of">
      <ul className="mt-3 grid gap-3.5">
        {rows.map((r) => (
          <li key={r.name}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[0.9375rem]">
              <b className="font-semibold text-ink">{r.name}</b>
              <span className="text-right text-ink-2">{r.text}</span>
            </div>
            <PBar pct={Math.max(3, Math.min(100, Math.round(r.pct)))} label={`${r.name}, ${Math.round(r.pct)} out of 100`} tone="var(--c)" />
          </li>
        ))}
      </ul>
    </Block>
  )
}

interface View {
  title: string
  big: string
  label: string
  note: string
  blocks: ReactNode[]
  tab: TabId
  info?: 'sleepScore' | 'recovery'
  tone: string
}

/** What is behind a gauge, read from the data the app already has. */
function deepView(kind: DeepKind, d: AppData): View {
  const t = d.insights?.trends
  if (kind === 'sleep') {
    const s = d.insights?.sleep
    const night = d.sleep[0]
    const blocks: ReactNode[] = []
    if (s) blocks.push(<Parts key="parts" rows={s.parts.map((p) => ({ name: p.name, text: p.text, pct: (p.points / p.of) * 100 }))} />)
    if (t) blocks.push(<Trend key="trend" title="Last 14 nights" values={t.sleep} label="Time asleep, last 14 nights" fmt={(v) => fmtMinutes(v)} tone="var(--h-sleep)" />)
    if (s) {
      const bits: string[] = []
      if (s.avg7 !== null) bits.push(`7-night average ${fmtMinutes(s.avg7)}`)
      bits.push(s.debt7 > 0 ? `${fmtMinutes(s.debt7)} short in total of ${fmtMinutes(SLEEP_TARGET)} a night` : 'No sleep debt this week')
      if (s.bedtime) bits.push(`Usual bedtime ${s.bedtime.avg}`)
      blocks.push(
        <Block key="week" title="This week">
          <p className="mt-1 text-[0.9375rem] text-ink-2">{`${bits.join('. ')}.`}</p>
        </Block>,
      )
    }
    return {
      title: 'Sleep',
      big: s ? String(s.score) : night ? fmtMinutes(night.asleepMinutes) : '–',
      label: s ? sleepLabel(s.score) : night ? 'asleep last night' : 'No sleep yet',
      note: 'An estimate from your sleep sessions. It is not a device score.',
      blocks,
      tab: 'sleep',
      info: 'sleepScore',
      tone: 'var(--h-sleep)',
    }
  }
  if (kind === 'recovery') {
    const r = d.insights?.recovery
    const blocks: ReactNode[] = []
    if (r) blocks.push(<Parts key="parts" rows={r.parts.map((p) => ({ name: p.name, text: p.text, pct: p.score }))} />)
    if (t) {
      blocks.push(<Trend key="rhr" title="Resting heart rate" values={t.resting} label="Resting heart rate, last 14 days" fmt={(v) => `${Math.round(v)} bpm`} tone="var(--h-heart)" />)
      blocks.push(<Trend key="hrv" title="Heart rate variability" values={t.hrv} label="Heart rate variability, last 14 days" fmt={(v) => `${Math.round(v)} ms`} tone="var(--h-heart)" />)
    }
    return {
      title: 'Recovery',
      big: r ? String(r.score) : '–',
      label: r ? `${recoveryLabel(r.score)}. ${recoveryAdvice(r.score)}` : 'Calibrating. It needs a few days of sleep and heart rate.',
      note: 'An estimate from sleep, resting heart rate and stress. It is not medical advice.',
      blocks,
      tab: 'heart',
      info: 'recovery',
      tone: 'var(--h-body)',
    }
  }
  const steps = d.byId.get('steps')?.today ?? null
  const goal = stepGoal()
  const days = currentWalking()?.days ?? []
  const last = days.slice(-DAYS).filter((x) => x.steps !== null)
  const met = last.filter((x) => (x.steps ?? 0) >= goal).length
  const blocks: ReactNode[] = [<Trend key="steps" title="Steps, last 14 days" values={days.map((x) => x.steps)} label="Steps, last 14 days" fmt={(v) => Math.round(v).toLocaleString()} tone="var(--h-activity)" />]
  if (last.length) {
    blocks.push(
      <Block key="goal" title="Your goal">
        <p className="mt-1 text-[0.9375rem] text-ink-2">{`You reached ${goal.toLocaleString()} steps on ${met} of the last ${last.length} days.`}</p>
      </Block>,
    )
  }
  return {
    title: 'Activity',
    big: steps !== null ? Math.round(steps).toLocaleString() : '–',
    label: steps !== null ? `steps today, ${Math.round((steps / goal) * 100)}% of ${goal.toLocaleString()}` : 'No steps yet today',
    note: 'Steps come from your watch or phone through Health Connect.',
    blocks,
    tab: 'activity',
    tone: 'var(--h-activity)',
  }
}

/**
 * The page behind a ring on Home: what the number is made of, how the last two weeks looked next to your usual range, and a way into
 * the full section. Mount it only while it should be open (as the sheets are).
 */
export function DeepDive({ kind, data, onClose }: { kind: DeepKind; data: AppData; onClose: () => void }) {
  const { setTab } = useHealthUi()
  const v = deepView(kind, data)
  return (
    <HSheet open onClose={onClose} title={v.title} variant="page">
      <div style={{ '--c': v.tone } as CSSProperties} className="grid gap-3">
        <div>
          <b className="num block text-5xl leading-none tracking-tight text-ink">{v.big}</b>
          <span className="mt-1.5 flex items-start gap-1 text-ink-2">
            {v.label}
            {v.info && <InfoButton info={v.info} />}
          </span>
        </div>
        {v.blocks}
        <p className="text-sm text-ink-2">{v.note}</p>
        <div>
          <HButton
            onClick={() => {
              onClose()
              setTab(v.tab)
            }}
          >
            {`Open ${v.title}`}
          </HButton>
        </div>
      </div>
    </HSheet>
  )
}
