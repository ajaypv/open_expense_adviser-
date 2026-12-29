import { MotionConfig, motion } from 'motion/react'
import { useSeen } from '../../../../ui/motion'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import type { WorkoutDetail } from '../../../data/insights'
import { METRICS, fmtMinutes, type Metric } from '../../../data/metrics'
import type { MetricResult } from '../../../data/types'
import { currentWalking, stepGoal } from '../../../data/walking'
import { HealthIcon } from '../../../ui/HealthIcon'
import type { IconName } from '../../../ui/icons'
import { useHealthUi } from '../../HealthUi'
import { DetailBlock, DetailHead, DetailLine } from '../../kit/detail'
import { WorkoutRow } from '../../kit/insights'
import { RaysBackdrop } from '../../kit/RaysBackdrop'
import { useVersion } from '../../kit/useVersion'
import { HButton } from '../../ui'
import { HourlyBars } from './DayCharts'
import { GoalPlanBlock } from './GoalPlanBlock'
import { MonthTiles } from './MonthTiles'
import { WalkDistance } from './WalkDistance'
import { ExercisePillars } from './ExercisePillars'

const EASE = [0.2, 0.8, 0.2, 1] as const
const fmt = (id: string, v: number) => METRICS.find((m) => m.id === id)?.format(v) ?? String(Math.round(v))
const n0 = (v: number) => Math.round(v).toLocaleString()

/** Shown in the blocks above, so left out of "Readings". */
const SHOWN = new Set(['steps', 'distance', 'calories', 'flightsClimbed'])
const ICON: Partial<Record<string, IconName>> = {
  distanceCycling: 'bike', totalCalories: 'flame', mindfulness: 'flower', weight: 'scale', height: 'ruler', bodyFat: 'percent', bodyTemperature: 'thermo',
  basalBodyTemperature: 'thermo', basalCalories: 'flame', bloodGlucose: 'droplet', dietaryEnergyConsumed: 'food', dietaryProtein: 'meat', dietaryWater: 'droplet',
}

/** The figure to write for a reading: today's total for a sum, the latest for the rest (the average when there is no latest); undefined when there is none. */
function valueOf(r: MetricResult, m: Metric): string | undefined {
  if (r.kind === 'sum') {
    const v = r.today ?? r.daily?.[r.daily.length - 1]?.value
    return v ? m.format(v) : undefined
  }
  if (r.latest) return r.latest.text ?? m.format(r.latest.value)
  return r.avg !== undefined ? m.format(r.avg) : undefined
}

/** The steps against the goal as an arc round the number, drawn along as it is seen. Full at the goal. */
function StepsRing({ steps, goal }: { steps: number; goal: number }) {
  const [watch, seen] = useSeen(0.3)
  const pct = Math.min(1, steps / goal)
  return (
    <div ref={watch} className="relative mx-auto my-8 grid size-56 place-items-center" role="img" aria-label={`${n0(steps)} steps, ${Math.round((steps / goal) * 100)}% of the ${n0(goal)} goal`}>
      <svg viewBox="0 0 200 200" aria-hidden="true" className="absolute inset-0 size-full -rotate-90">
        <circle cx="100" cy="100" r="88" fill="none" stroke="var(--surface-2)" strokeWidth="12" />
        <motion.circle
          cx="100"
          cy="100"
          r="88"
          fill="none"
          stroke="var(--h-activity)"
          strokeWidth="12"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: seen ? Math.max(0.015, pct) : 0 }}
          transition={{ duration: 1.2, ease: EASE }}
        />
      </svg>
      <span className="relative text-center">
        <b className="num block text-[3.25rem] font-medium leading-none tracking-[-0.02em] text-[var(--h-activity)]">{n0(steps)}</b>
        <span className="mt-1 block text-[0.9375rem] text-ink-2">{steps >= goal ? 'Goal reached' : `of ${n0(goal)} steps`}</span>
      </span>
    </div>
  )
}

/** A line that opens something: the same as a detail line, with a chevron where the figure would be. */
function LinkLine({ icon, title, sub, onOpen }: { icon: IconName; title: string; sub: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex min-h-14 w-full items-center gap-4 rounded-2xl py-2.5 text-left outline-none active:bg-surface-2 focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
      <span aria-hidden="true" className="flex w-7 shrink-0 justify-center text-ink-2">
        <HealthIcon name={icon} size={24} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[1.0625rem] font-medium leading-snug text-ink">{title}</span>
        <span className="block text-[0.9375rem] leading-snug text-ink-2">{sub}</span>
      </span>
      <span aria-hidden="true" className="shrink-0 text-ink-2">
        <HealthIcon name="chevron" size={20} />
      </span>
    </button>
  )
}

/**
 * Activity, in the Sleep page's flat layout with a figure of its own: today's steps as an arc round the number under a wash of green light,
 * then plain blocks (Today: the steps by hour, distance, active calories, floors and workouts; This week; This month: the calendar of
 * tiles; How far you walked (kilometres for today, the week or the month); Your goals (the AI's suggestion); Readings: what else Health Connect has; Workouts, each opening to its heart rate), and a way into the body scans. No cards. A line
 * is left out when there is nothing for it.
 */
export function ActivityDetail({ data: d }: { data: AppData }) {
  useVersion() // walking is read again when it changes
  const { openSheet } = useHealthUi()
  const goal = stepGoal()
  const w = currentWalking()
  const hourly = w?.hourly ?? []
  const total = hourly.reduce<number>((a, v) => a + (v ?? 0), 0)
  const steps = d.byId.get('steps')?.today ?? (total > 0 ? total : null)
  const dist = d.byId.get('distance')?.today
  const kcal = d.byId.get('calories')?.today
  const floors = d.byId.get('flightsClimbed')?.today
  const todays = d.workouts.filter((x) => dayKey(new Date(x.startDate)) === dayKey(d.now)).length

  const today = [
    dist ? <DetailLine key="dist" icon="walk" title="Distance" value={fmt('distance', dist)} /> : null,
    kcal ? <DetailLine key="kcal" icon="flame" title="Active calories" sub="Burned by moving, not counting rest" value={`${n0(kcal)} kcal`} /> : null,
    floors ? <DetailLine key="floors" icon="mountain" title="Floors climbed" value={n0(floors)} /> : null,
    <DetailLine key="wk" icon="dumbbell" title={todays === 1 ? 'Workout' : 'Workouts'} sub="Today" value={String(todays)} />,
  ].filter(Boolean)

  // The last seven days from the walking record.
  const week = (w?.days ?? []).slice(-7)
  const counted = week.filter((x): x is typeof x & { steps: number } => x.steps !== null && x.steps > 0)
  const best = counted.reduce<(typeof counted)[number] | null>((a, x) => (!a || x.steps > a.steps ? x : a), null)
  const onGoal = counted.filter((x) => x.steps >= goal).length
  const average = counted.length ? counted.reduce((a, x) => a + x.steps, 0) / counted.length : null

  const readings = d.withData
    .filter((r) => (r.group === 'Activity' || r.group === 'Body' || r.group === 'Nutrition') && !SHOWN.has(r.id))
    .flatMap((r) => {
      const m = METRICS.find((x) => x.id === r.id)
      const v = m && valueOf(r, m)
      return v ? [<DetailLine key={r.id} icon={ICON[r.id] ?? (r.group === 'Body' ? 'scale' : r.group === 'Nutrition' ? 'food' : 'activity')} title={r.label} value={v} />] : []
    })

  const details = d.insights?.workouts ?? new Map<string, WorkoutDetail>()
  const mins = d.workouts.reduce((a, x) => a + x.duration / 60, 0)
  const burned = d.workouts.reduce((a, x) => a + (x.totalEnergyBurned ?? 0), 0)

  return (
    <MotionConfig reducedMotion="user">
      <div className="ai-scope font-gsans relative isolate mt-4">
        {/* Green light from the top, wider the nearer the day is to the goal. */}
        <RaysBackdrop color="#1f9d6e" darkColor="#2ed39a" strength={steps !== null ? Math.min(1, steps / goal) : 0.3} className="absolute -inset-x-5 -top-2 -z-10 h-80" />
        <h4 className="text-[1.375rem] font-medium leading-tight text-ink">{steps !== null ? 'Steps today' : 'Activity'}</h4>
        <p className="mt-1 flex items-center gap-1.5 text-[0.9375rem] text-ink-2">
          <HealthIcon name="steps" size={16} />
          <span>{steps !== null ? `Goal ${n0(goal)} · ${Math.round((steps / goal) * 100)}% of it` : 'Nothing counted yet today'}</span>
        </p>

        {steps !== null && <StepsRing steps={steps} goal={goal} />}
        <div className={`flex flex-wrap justify-center gap-2 ${steps === null ? 'mt-5' : ''}`}>
          <HButton tone="soft" onClick={() => openSheet('walk')}>
            Live walk
          </HButton>
          <HButton tone="soft" onClick={() => openSheet('goals', { focus: 'steps' })}>
            Change the goal
          </HButton>
        </div>

        {(total > 0 || today.length > 0) && (
          <DetailBlock title="Today" className="mt-10">
            {total > 0 && (
              <div className="mt-4">
                <DetailHead icon="steps" title="Steps by hour" aside={n0(total)} sub="(so far)" />
                <HourlyBars values={hourly} unit="Steps" label={`Steps by hour today, ${n0(total)} so far`} />
              </div>
            )}
            <div className="mt-3">{today}</div>
          </DetailBlock>
        )}

        <WalkDistance />

        <ExercisePillars now={d.now} workoutsAllowed={!d.denied.includes('Workouts')} heartAllowed={!d.denied.includes('Heart rate')} />
        <HButton tone="soft" onClick={() => openSheet('fitness')}>Home fitness tests</HButton>

        {average !== null && best && (
          <DetailBlock title="This week">
            <div className="mt-2">
              <DetailLine icon="steps" title="Daily average" sub={`Over ${counted.length} ${counted.length === 1 ? 'day' : 'days'} with steps`} value={n0(average)} />
              <DetailLine icon="medal" title="Best day" sub={best.date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })} value={n0(best.steps)} />
              <DetailLine icon="check" title="On goal" sub={`Goal ${n0(goal)} steps`} value={`${onGoal} of ${week.length}`} />
            </div>
          </DetailBlock>
        )}

        {(steps !== null || total > 0) && (
          <DetailBlock title="This month">
            <div className="mt-4">
              <MonthTiles data={d} />
            </div>
          </DetailBlock>
        )}

        <GoalPlanBlock data={d} />

        {readings.length > 0 && (
          <DetailBlock title="Readings">
            <div className="mt-2">{readings}</div>
          </DetailBlock>
        )}

        {d.workouts.length > 0 && (
          <DetailBlock title="Workouts">
            <p className="mt-1 text-[0.9375rem] text-ink-2">{`${d.workouts.length} ${d.workouts.length === 1 ? 'workout' : 'workouts'} · ${fmtMinutes(mins)}${burned > 0 ? ` · ${n0(burned)} kcal` : ''}${details.size > 0 ? '. Tap one for its heart rate.' : ''}`}</p>
            <ul aria-label="Workouts" className="mt-2">
              {d.workouts.slice(0, 10).map((x) => (
                <WorkoutRow key={`${x.startDate}-${x.workoutType}`} w={x} det={details.get(x.startDate)} />
              ))}
            </ul>
          </DetailBlock>
        )}

        <DetailBlock title="Body">
          <div className="mt-2">
            <LinkLine icon="scale" title="Body composition" sub="Keep your smart scale scans: body fat, muscle, water and more" onOpen={() => openSheet('scan')} />
          </div>
        </DetailBlock>
      </div>
    </MotionConfig>
  )
}
