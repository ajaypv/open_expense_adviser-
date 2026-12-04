/**
 * The numbers behind the AI summary, drawn on the phone (no tokens): today against its target as bars, and the last seven days of steps
 * and sleep as columns with the target as a dashed line. The same columns are the chart at the top of the Sleep and Activity pages.
 */
import { DAY, dayKey, startOfDay } from '../../core/util'
import * as Food from '../../data/food'
import { calorieGoal, macroTargets } from '../../data/goals'
import type { AppData } from '../../data/health'
import { fmtMinutes } from '../../data/metrics'
import { LEVELS, levelOf } from '../../data/stress'
import { currentWalking, stepGoal } from '../../data/walking'
import { n0 } from './format'
import { STATUS_TONE } from './tones'
import type { Tone } from './tones'
import { useVersion } from './useVersion'

interface Row {
  label: string
  value: string
  of: string
  ratio: number
  tone: Tone
}

/** Bars run to 125% of the target so going past it is visible, with a tick where the target is. */
const SCALE = 1.25

function todayRows(d: AppData): Row[] {
  const rows: Row[] = []
  const goal = stepGoal()
  const steps = d.byId.get('steps')?.today
  if (steps !== undefined && steps !== null) {
    const r = steps / goal
    rows.push({ label: 'Steps', value: n0(steps), of: `of ${n0(goal)}`, ratio: r, tone: r >= 1 ? 'good' : r >= 0.6 ? 'warn' : 'bad' })
  }
  const sl = d.sleep[0]
  if (sl) {
    const m = sl.asleepMinutes
    rows.push({ label: 'Sleep', value: fmtMinutes(m), of: 'of 7 h 30 m', ratio: m / 450, tone: m >= 420 ? 'good' : m >= 300 ? 'warn' : 'bad' })
  }
  const from = startOfDay(d.now).getTime()
  const eaten = Food.totalsOf(Food.inRange(from, from + DAY - 1))
  if (eaten.kcal > 0) {
    const kg = calorieGoal()
    const r = eaten.kcal / kg
    rows.push({ label: 'Calories', value: n0(eaten.kcal), of: `of ${n0(kg)}`, ratio: r, tone: r > 1.1 ? 'bad' : r >= 0.5 ? 'good' : 'warn' })
    const pt = macroTargets(kg).protein
    rows.push({ label: 'Protein', value: `${n0(eaten.protein)} g`, of: `of ${pt} g`, ratio: eaten.protein / pt, tone: eaten.protein / pt >= 0.8 ? 'good' : 'warn' })
  }
  if (d.stress) {
    const st = d.stress.today ?? d.stress.now?.score ?? null
    if (st !== null) rows.push({ label: 'Body stress', value: `${Math.round(st)}`, of: LEVELS[levelOf(st)].toLowerCase(), ratio: (st / 100) * SCALE * 0.8, tone: levelOf(st) <= 1 ? 'good' : levelOf(st) === 2 ? 'warn' : 'bad' })
  }
  if (d.spo2) {
    const v = d.spo2.latest.value
    rows.push({ label: 'Blood oxygen', value: `${Math.round(v)}%`, of: `lowest ${Math.round(d.spo2.lowest.value)}%`, ratio: v >= 95 ? 1 : v / 95, tone: v >= 95 ? 'good' : v >= 92 ? 'warn' : 'bad' })
  }
  return rows
}

function TargetBar({ r }: { r: Row }) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-semibold text-ink-2">{r.label}</span>
        <b className="font-bold tabular-nums text-ink">
          {r.value}
          <small className="text-xs font-medium text-ink-2"> {r.of}</small>
        </b>
      </div>
      <div aria-hidden="true" className="relative mt-1.5 h-2 rounded-full bg-ink/10">
        <i className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${Math.max(3, Math.min(1, r.ratio / SCALE) * 100)}%`, background: STATUS_TONE[r.tone] }} />
        <s className="absolute -inset-y-[3px] w-0.5 -translate-x-1/2 rounded-sm bg-ink/55" style={{ left: `${(1 / SCALE) * 100}%` }} />
      </div>
    </li>
  )
}

export interface AiChartProps {
  title: string
  /** One column each, oldest first: the short name under it, the long name for a screen reader, and the value (`null` for no reading). */
  cols: { day: string; name: string; v: number | null }[]
  /** The target, drawn as a dashed line. */
  goal: number
  /** Writes a value as text ("6 h 20 m", "4,200"). */
  fmt: (v: number) => string
  /** Says how good a value is, which sets the colour of its column. */
  tone: (v: number) => Tone
}

/**
 * Columns for a few days against a target, each coloured by how it did, with the latest value written in the heading. Nothing when no
 * column has a reading.
 */
export function AiChart({ title, cols, goal, fmt, tone }: AiChartProps) {
  if (!cols.some((c) => c.v)) return null
  const max = Math.max(goal * 1.15, ...cols.map((c) => c.v ?? 0))
  const last = [...cols].reverse().find((c) => c.v)
  const summary = `${title}: ${cols.map((c) => `${c.name} ${c.v ? fmt(c.v) : 'no data'}`).join(', ')}. Target ${fmt(goal)}.`
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <b className="font-bold text-ink">{title}</b>
        <span className="tabular-nums text-xs text-ink-2">{last?.v ? `latest ${fmt(last.v)}` : ''}</span>
      </div>
      <div role="img" aria-label={summary} className="relative mt-2 flex h-[72px] items-end gap-1.5 border-b border-line">
        <s aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-ink/40" style={{ bottom: `${(goal / max) * 100}%` }} />
        {cols.map((c, i) => (
          <div key={i} className="flex h-full shrink-0 grow-0 basis-[calc((100%-36px)/7)] items-end">
            <i
              className="block w-full rounded-t"
              style={{
                height: c.v ? `${Math.max(4, (c.v / max) * 100)}%` : 2,
                background: c.v === null || !c.v ? 'var(--line)' : STATUS_TONE[tone(c.v)],
                opacity: c.v && i < cols.length - 1 ? 0.45 : 1,
              }}
            />
          </div>
        ))}
      </div>
      <ul aria-hidden="true" className="mt-1 flex gap-1.5">
        {cols.map((c, i) => (
          <li key={i} className="shrink-0 grow-0 basis-[calc((100%-36px)/7)] text-center text-[0.6875rem] font-semibold text-muted">
            {c.day}
          </li>
        ))}
      </ul>
    </div>
  )
}

const narrow = (d: Date) => d.toLocaleDateString([], { weekday: 'narrow' })
const long = (d: Date) => d.toLocaleDateString([], { weekday: 'long' })
const stepTone = (goal: number) => (v: number): Tone => (v >= goal ? 'good' : v >= goal * 0.6 ? 'warn' : 'bad')
const sleepTone = (v: number): Tone => (v >= 420 ? 'good' : v >= 300 ? 'warn' : 'bad')

/** Steps for the last seven days, as columns against the goal. Nothing when there is no walking data. */
export function StepsWeekChart() {
  useVersion()
  const w = currentWalking()
  const goal = stepGoal()
  const week = w?.days.slice(-7).map((x) => ({ day: narrow(x.date), name: long(x.date), v: x.steps }))
  return week ? <AiChart title="Steps, 7 days" cols={week} goal={goal} fmt={n0} tone={stepTone(goal)} /> : null
}

/** The longest sleep ending on each of the latest seven mornings (one session a morning). */
function nightsOf(d: AppData) {
  const byDay = new Map<string, { end: Date; m: number }>()
  for (const s of d.sleep) {
    const k = dayKey(s.end)
    const have = byDay.get(k)
    if (!have || s.asleepMinutes > have.m) byDay.set(k, { end: new Date(s.end), m: s.asleepMinutes })
  }
  return [...byDay.values()].sort((a, b) => a.end.getTime() - b.end.getTime()).slice(-7)
}

/** Time asleep for the last nights (the longest session of each morning), as columns against 7 h 30 m. Nothing without sleep. */
export function SleepNightsChart({ data }: { data: AppData }) {
  const nights = nightsOf(data)
  return <AiChart title="Time asleep, last nights" cols={nights.map((n) => ({ day: narrow(n.end), name: long(n.end), v: n.m }))} goal={450} fmt={fmtMinutes} tone={sleepTone} />
}

export interface AiChartsProps {
  data: AppData
}

/** Today against each target as bars (steps, sleep, calories, protein, stress, blood oxygen), then the week of steps and sleep. Nothing when none of it exists. */
export function AiCharts({ data }: AiChartsProps) {
  useVersion()
  const rows = todayRows(data)
  const w = currentWalking()
  const goal = stepGoal()
  const week = w?.days.slice(-7).map((x) => ({ day: narrow(x.date), name: long(x.date), v: x.steps }))
  const nights = nightsOf(data)
  const steps = week ? <AiChart title="Steps, 7 days" cols={week} goal={goal} fmt={n0} tone={stepTone(goal)} /> : null
  const sleep = <AiChart title="Sleep, last nights" cols={nights.map((n) => ({ day: narrow(n.end), name: long(n.end), v: n.m }))} goal={450} fmt={fmtMinutes} tone={sleepTone} />
  if (!rows.length && !week?.some((x) => x.v) && !nights.some((n) => n.m)) return null
  return (
    <div className="mt-4 grid gap-4">
      {rows.length > 0 && (
        <ul aria-label="Today against your targets" className="grid gap-3">
          {rows.map((r) => (
            <TargetBar key={r.label} r={r} />
          ))}
        </ul>
      )}
      {steps}
      {sleep}
    </div>
  )
}
