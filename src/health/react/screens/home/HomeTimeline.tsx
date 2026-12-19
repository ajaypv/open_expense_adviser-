import { memo, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { MotionConfig, motion } from 'motion/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { BTN, CARD } from '@/lib/look'
import { cn } from '@/lib/utils'
import { haptics } from '../../../core/haptics'
import { HealthIcon } from '../../../ui/HealthIcon'
import type { IconName } from '../../../ui/icons'
import { fmtMinutes } from '../../../data/metrics'
import { SLEEP_TARGET } from '../../../data/insights'
import { calorieGoal } from '../../../data/goals'
import type { AppData } from '../../../data/health'
import { stepGoal } from '../../../data/walking'
import { WATER_GOAL } from '../../../data/water'
import { dayKey } from '../../../core/util'
import { Icon } from '../../../../ui/Icon'
import { useCountWhen, useSeen } from '../../../../ui/motion'
import { widthFor } from '../../../../ui/river'
import { DateChip, River, Spine } from '../../../../ui/TimelineSpine'
import { useLineScroll } from '../../../../ui/useLineScroll'
import { useVersion } from '../../kit/useVersion'
import { DAYS, STEP, collectDays, colourOf, daysAvailable, shareOf, timelineRows, verdictOf, type HealthDay, type TimelineRow } from './timelineLogic'

interface Props {
  data: AppData
  today: Date
  /** Opens the day on Overview (the old behaviour of tapping a day). */
  onPickDay: (date: Date) => void
}

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
const shortFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long' })
const dayLabel = (d: Date) => dayFormat.format(d)
const shortLabel = (d: Date) => shortFormat.format(d)
const titleOf = (x: HealthDay) => (x.ago === 0 ? 'Today' : x.ago === 1 ? 'Yesterday' : dayLabel(x.date))
const pillOf = (d: Date) => ({ main: shortLabel(d), sub: weekdayFormat.format(d) })

/** 12,400 steps is "12k" in a month heading, anything smaller is written in full. */
const k = (n: number) => (n >= 10_000 ? `${(n / 1000).toFixed(0)}k` : Math.round(n).toLocaleString())
const litres = (ml: number) => `${(ml / 1000).toFixed(1)} L`
const delayOf = (ms: number): CSSProperties => ({ '--d': `${ms}ms` }) as CSSProperties
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** One measurement of a day: its name, the figure written out against what it aims for, and a bar that is drawn from the left when seen. */
function Measure({ label, icon, value, of, pct, tone, active }: { label: string; icon: IconName; value: ReactNode; of: string; pct: number; tone: string; active: boolean }) {
  return (
    <span data-measure={label} className="mt-3 block first:mt-3.5">
      <span className="flex items-center justify-between gap-3 text-sm">
        <span className="flex items-center gap-2 text-ink-2">
          <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full bg-surface-2" style={{ color: tone }}>
            <HealthIcon name={icon} size={14} />
          </span>
          {label}
        </span>
        <span className="text-right">
          <b className="num text-base text-ink">{value}</b>
          <span className="text-ink-2">{` ${of}`}</span>
        </span>
      </span>
      <span aria-hidden="true" className="mt-1.5 block">
        <span data-bar="" data-value={Math.round(Math.min(1, Math.max(0, pct)) * 100)} className="block h-2 w-full overflow-hidden rounded-full bg-surface-2">
          <span
            className="block h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
            style={{ width: `${active ? Math.round(Math.min(1, Math.max(0, pct)) * 100) : 0}%`, background: tone }}
          />
        </span>
      </span>
    </span>
  )
}

/** Steps that count up when the row is reached and land exactly on the figure. */
function Steps({ n, seen }: { n: number; seen: boolean }) {
  const v = useCountWhen(n, seen, 150)
  return <>{(v === n ? n : Math.round(v)).toLocaleString()}</>
}

interface DayProps {
  day: HealthDay
  goal: number
  kcalGoal: number
  color: string
  next: string | null
  /** A month heading comes next, so the line stops at the foot of this row. */
  edge: boolean
  wFrom: number
  wTo: number
  onPickDay: (date: Date) => void
}

function DayRowBase({ day, goal, kcalGoal, color, next, edge, wFrom, wTo, onPickDay }: DayProps) {
  const [watch, seen] = useSeen(0.2)
  const title = titleOf(day)
  const verdict = verdictOf(day.score)
  const steps = day.steps !== null && day.steps > 0 ? day.steps : null
  const sleep = day.sleep !== null && day.sleep > 0 ? day.sleep : null
  const figures = [
    steps !== null ? `${steps.toLocaleString()} steps` : '',
    sleep !== null ? `slept ${fmtMinutes(sleep)}` : '',
    day.kcal > 0 ? `${Math.round(day.kcal).toLocaleString()} kcal` : '',
    day.water > 0 ? `${litres(day.water)} of water` : '',
    day.resting !== null ? `resting ${Math.round(day.resting)} bpm` : '',
  ].filter(Boolean)
  return (
    <li ref={watch} data-seen={seen} data-day={day.key} className="when-seen grid grid-cols-[3rem_minmax(0,1fr)] gap-x-2" style={delayOf(0)}>
      <Spine color={color} next={next} edge={edge} wFrom={wFrom} wTo={wTo} today={day.ago === 0} label={pillOf(day.date)}>
        <DateChip date={day.key} />
      </Spine>
      {/* The card rises into place the first time it is on screen, and presses in under a thumb. */}
      <motion.div
        // A card that is far off screen is not laid out or drawn until it is near (the page has a month of them). The padding is room for the
        // ring round today's card, which a drawn-inside box would cut off.
        className="tl-card -mx-1 px-1 pb-4"
        initial={{ opacity: 0, y: 22 }}
        animate={seen ? { opacity: 1, y: 0 } : undefined}
        transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
      >
        <Card className={cn(CARD, 'gap-0 overflow-hidden py-0', day.ago === 0 && 'shadow-[0_0_0_2px_var(--accent)]')}>
          <CardContent className="px-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              transition={{ type: 'spring', stiffness: 500, damping: 32 }}
              aria-label={`${title}${day.ago > 1 ? `, ${day.ago} days ago` : ''}${verdict ? `, ${verdict.toLowerCase()}` : ''}, ${figures.join(', ')}. Open this day.`}
              onClick={() => {
                haptics.tap()
                onPickDay(day.date)
              }}
              className="block w-full p-4 text-left outline-none focus-visible:bg-surface-2 active:bg-surface-2 [@media(hover:hover)]:hover:bg-surface-2"
            >
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-lg font-semibold leading-tight">{title}</span>
                  <span className="block text-sm text-ink-2">{day.ago <= 1 ? dayLabel(day.date) : `${day.ago} days ago`}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {verdict && (
                    <Badge data-verdict variant="secondary" className="h-7 gap-1.5 bg-surface-2! px-2.5 text-sm font-medium text-ink!">
                      <span aria-hidden="true" className="size-2 rounded-full" style={{ background: color }} />
                      {verdict}
                    </Badge>
                  )}
                  <span aria-hidden="true" className="text-ink-2">
                    <HealthIcon name="chevron" size={18} />
                  </span>
                </span>
              </span>
              {steps !== null && <Measure label="Steps" icon="steps" value={<Steps n={steps} seen={seen} />} of={`of ${goal.toLocaleString()} · ${shareOf(steps, goal)}%`} pct={steps / goal} tone="var(--success)" active={seen} />}
              {sleep !== null && <Measure label="Sleep" icon="moon" value={fmtMinutes(sleep)} of={`of ${fmtMinutes(SLEEP_TARGET)} · ${shareOf(sleep, SLEEP_TARGET)}%`} pct={sleep / SLEEP_TARGET} tone="var(--bui-accent)" active={seen} />}
              {day.kcal > 0 && <Measure label="Meals" icon="food" value={`${Math.round(day.kcal).toLocaleString()} kcal`} of={`of ${kcalGoal.toLocaleString()}`} pct={day.kcal / kcalGoal} tone="var(--warning)" active={seen} />}
              {day.water > 0 && <Measure label="Water" icon="droplet" value={litres(day.water)} of={`of ${litres(WATER_GOAL)}`} pct={day.water / WATER_GOAL} tone="var(--bui-accent)" active={seen} />}
              {day.resting !== null && (
                <span data-measure="Resting" className="mt-3 flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 text-ink-2">
                    <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full bg-surface-2 text-[var(--danger)]">
                      <HealthIcon name="heart" size={14} />
                    </span>
                    Resting heart rate
                  </span>
                  <span>
                    <b className="num text-base text-ink">{Math.round(day.resting)}</b>
                    <span className="text-ink-2"> bpm</span>
                  </span>
                </span>
              )}
            </motion.button>
          </CardContent>
        </Card>
      </motion.div>
    </li>
  )
}

/** A run of days with nothing recorded is told in one plain line: one day has its date in the dot, a run of them a tick. */
function QuietRowBase({ row, color, next, edge, wFrom, wTo }: { row: Extract<TimelineRow, { kind: 'quiet' }>; color: string; next: string | null; edge: boolean; wFrom: number; wTo: number }) {
  const one = row.count === 1
  return (
    <li data-quiet={dayKey(row.to)} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-2">
      <Spine color={color} next={next} edge={edge} wFrom={wFrom} wTo={wTo} label={one ? pillOf(row.to) : { main: `${shortLabel(row.from)} – ${shortLabel(row.to)}` }}>
        {one ? <DateChip date={dayKey(row.to)} /> : <Icon name="check" size={18} />}
      </Spine>
      <div className="pb-4 pt-3.5">
        <p className="px-1 text-[0.9375rem] leading-snug text-ink-2">
          {one ? `Nothing recorded on ${dayLabel(row.to)}` : `${plural(row.count, 'day')} with nothing recorded, ${shortLabel(row.from)} to ${shortLabel(row.to)}`}
        </p>
      </div>
    </li>
  )
}

/* Each row is drawn again only when something about it has changed, as the Money Timeline's are. */
const DayRow = memo(DayRowBase)
const QuietRow = memo(QuietRowBase)

/**
 * The last 30 days, newest first, down a line of dots, each dot the date of its day, ringed in a colour for how the day went: red for a
 * lighter day, through amber, to green for one on track (steps against your goal, sleep against what you aim for). Every figure is
 * written out beside its bar and the day says its verdict in words, so the colour only backs them up. Each day has a card with its steps,
 * sleep, meals, water and resting heart rate; tapping it opens that day on the Overview. A month has a heading with its average steps, runs of days with
 * nothing recorded fold into one line, and the line takes the colour of one day into the next, drawing itself as the page is scrolled.
 */
export function HomeTimeline({ data, today, onPickDay }: Props) {
  const version = useVersion() // a meal or a glass of water was logged elsewhere
  const [span, setSpan] = useState(DAYS)
  const listRef = useRef<HTMLOListElement>(null)
  const goal = stepGoal()
  const kcalGoal = calorieGoal()
  const available = daysAvailable(today)
  const count = Math.min(span, available)

  // Kept while nothing has changed, so the rows (which are memoised) are not drawn again for another row's sake.
  const days = useMemo(() => {
    void version
    return collectDays(data, today, count, goal)
  }, [data, today, count, goal, version])
  const rows = useMemo(() => timelineRows(days), [days])

  // The line is drawn as the page scrolls; it looks again when the list gets longer.
  useLineScroll(listRef, rows.length)

  if (days.every((x) => x.quiet)) {
    return (
      <div className="pb-6 pt-2">
        <p className="rounded-3xl bg-surface p-5 text-ink-2 shadow-[0_0_0_1px_var(--ring)]">Nothing to show yet. Once your watch records steps or sleep, or you log a meal or a glass of water, your days appear here.</p>
      </div>
    )
  }

  const colors = rows.map((r) => (r.kind === 'day' ? colourOf(r.day.score) : colourOf(null)))
  const widths = rows.map((r) => widthFor(r.kind === 'day' ? (r.day.score ?? 0) : 0))
  // The nearest row with a dot, before or after, skipping the month headings between.
  const dotted = (from: number, step: 1 | -1) => {
    for (let j = from + step; j >= 0 && j < rows.length; j += step) if (rows[j].kind !== 'month') return j
    return -1
  }
  const thisYear = today.getFullYear()

  return (
    <MotionConfig reducedMotion="user">
    <div className="ai-scope pb-6 pt-2">
      <div className="flex items-center gap-3 px-1 text-sm text-ink-2">
        <span>A lighter day</span>
        <span aria-hidden="true" data-testid="day-scale" className="h-2 flex-1 rounded-full" style={{ background: 'linear-gradient(to right in oklab, var(--danger), var(--warning), var(--success))' }} />
        <span>On track</span>
      </div>

      <ol ref={listRef} aria-label="Your days, day by day" className="mt-4">
        {rows.map((r, i) => {
          const before = dotted(i, -1)
          const after = dotted(i, 1)
          if (r.kind === 'month') {
            const [y, m] = r.month.split('-').map(Number)
            const label = new Date(y, m - 1, 1).toLocaleDateString([], { month: 'long' }) + (y === thisYear ? '' : ` ${y}`)
            return (
              <li key={r.key} className="relative flex items-baseline justify-between gap-3 pb-3 pl-[3.5rem] pr-1 pt-2">
                {before !== -1 && after !== -1 && <River from={colors[before]} to={colors[after]} wFrom={widths[before]} wTo={widths[after]} top="0px" left="1.5rem" />}
                <h3 className="text-lg font-bold tracking-tight">{label}</h3>
                {r.average !== null && (
                  <Badge variant="secondary" className="h-7 bg-surface-2! px-2.5 text-sm font-normal text-ink-2!">
                    <HealthIcon name="steps" size={14} />
                    {'Average '}
                    <b className="num text-ink">{k(r.average)}</b>
                    {' steps'}
                  </Badge>
                )}
              </li>
            )
          }
          const next = after === -1 ? null : colors[after]
          const edge = rows[i + 1]?.kind === 'month'
          const wTo = after === -1 ? widths[i] : widths[after]
          if (r.kind === 'quiet') return <QuietRow key={r.key} row={r} color={colors[i]} next={next} edge={edge} wFrom={widths[i]} wTo={wTo} />
          return <DayRow key={r.key} day={r.day} goal={goal} kcalGoal={kcalGoal} color={colors[i]} next={next} edge={edge} wFrom={widths[i]} wTo={wTo} onPickDay={onPickDay} />
        })}
      </ol>

      {available > count && (
        <Button
          variant="secondary"
          className={cn(BTN, 'mt-1 w-full')}
          onClick={() => {
            haptics.tap()
            setSpan((s) => s + STEP)
          }}
        >
          Show earlier days
        </Button>
      )}
    </div>
    </MotionConfig>
  )
}
