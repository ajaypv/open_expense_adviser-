import { useId, useMemo, useRef, useState } from 'react'
import { RiAddLine, RiCloseLine, RiSubtractLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Input } from '@/components/ui/input'
import SwipeRow from '@/components/SwipeRow'
import { cx } from '@/utils/cx'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { myHeight, myWaist, setMyHeight, setMyWaist, validHeight, validWaist } from '../../../data/profile'
import { waistHeightRatio } from '../../../data/vitality'
import { logWeight, removeWeight, setWeightGoal, validKg, weightEntries, weightGoal, weightPoints, type WeightPoint } from '../../../data/weight'
import { useVersion } from '../../kit/useVersion'

export const TONE = 'var(--h-body, var(--h-water))'
const PANEL = 'rounded-3xl border border-border-button-default p-4'
const ACTION = 'min-h-11 rounded-xl text-body-2-medium focus-visible:ring-2 focus-visible:ring-border-focus-ring'
export const RANGES = [
  { id: '30', label: '30 days', days: 30 },
  { id: '90', label: '90 days', days: 90 },
  { id: 'all', label: 'All', days: Infinity },
] as const
type RangeId = (typeof RANGES)[number]['id']

export const r1 = (n: number) => Math.round(n * 10) / 10
export const kgText = (n: number) => r1(n).toFixed(1)
export const signed = (n: number) => (r1(n) === 0 ? 'No change' : `${n > 0 ? '+' : '−'}${Math.abs(r1(n)).toFixed(1)} kg`)
const dateOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const short = (key: string) => dateOf(key).toLocaleDateString([], { month: 'short', day: 'numeric' })
const long = (key: string) => dateOf(key).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })

const DAY_MS = 86_400_000
/** Gaps between the day labels, in days, from which the first that gives about five labels or fewer is used. */
const DAY_STEPS = [1, 2, 3, 7, 14, 30, 60, 90, 180]

/** Round kg values for the gridlines: a step of 0.5, 1, 2, 5 or 10 kg that gives about four lines. */
function kgTicks(lo: number, hi: number): number[] {
  const step = [0.5, 1, 2, 5, 10].find((v) => (hi - lo) / v <= 4) ?? 10
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(r1(v))
  return out
}

/**
 * The readings as a line over time (days are spaced as they fall). The kg are labelled down the left with a faint line for each, the days
 * along the bottom, and the dashed goal line is named. Touch or move across it to read any day: the day and its weight, and how it changed
 * from the reading before, are written above. It rests on the latest reading.
 */
function Chart({ points, goal }: { points: WeightPoint[]; goal: number | null }) {
  const gid = useId()
  const svg = useRef<SVGSVGElement>(null)
  const [active, setActive] = useState<number | null>(null)
  const W = 320
  const H = 188
  const padL = 30
  const padR = 10
  const padTop = 12
  const padBottom = 30
  if (points.length < 2) return null
  const t0 = dateOf(points[0].day).getTime()
  const t1 = dateOf(points[points.length - 1].day).getTime()
  const values = points.map((p) => p.kg).concat(goal !== null ? [goal] : [])
  const lo = Math.min(...values) - 0.4
  const hi = Math.max(...values) + 0.4
  const plotW = W - padL - padR
  const x = (key: string) => padL + ((dateOf(key).getTime() - t0) / Math.max(1, t1 - t0)) * plotW
  const y = (v: number) => padTop + (1 - (v - lo) / (hi - lo)) * (H - padTop - padBottom)
  const base = H - padBottom
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)} ${y(p.kg).toFixed(1)}`).join(' ')
  const last = points[points.length - 1]
  const area = `${line} L${x(last.day).toFixed(1)} ${base} L${x(points[0].day).toFixed(1)} ${base} Z`

  // The day labels: every few days, always the first, and the last when it is not crowded against the one before.
  const spanDays = Math.max(1, Math.round((t1 - t0) / DAY_MS))
  const gap = DAY_STEPS.find((g) => spanDays / g <= 5) ?? 365
  const first = dateOf(points[0].day)
  const ticks: Date[] = []
  for (let d = 0; d <= spanDays; d += gap) ticks.push(new Date(first.getFullYear(), first.getMonth(), first.getDate() + d))
  const tickX = (d: Date) => padL + ((d.getTime() - t0) / Math.max(1, t1 - t0)) * plotW
  if (tickX(dateOf(last.day)) - tickX(ticks[ticks.length - 1]) > plotW * 0.2) ticks.push(dateOf(last.day))
  const anchor = (px: number) => (px < padL + 20 ? 'start' : px > W - padR - 20 ? 'end' : 'middle')

  const at = Math.min(active ?? points.length - 1, points.length - 1)
  const cur = points[at]
  const prev = points[at - 1]
  const pick = (clientX: number) => {
    const box = svg.current?.getBoundingClientRect()
    if (!box || !box.width) return
    const px = ((clientX - box.left) / box.width) * W
    let best = 0
    points.forEach((p, i) => {
      if (Math.abs(x(p.day) - px) < Math.abs(x(points[best].day) - px)) best = i
    })
    setActive(best)
  }

  return (
    <div data-no-pager>
      <p className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-caption-1-regular" aria-live="polite">
        <span className="text-caption-1-medium text-text-primary">{long(cur.day)}</span>
        <span className="flex flex-col items-end text-end">
          <b className="text-body-2-semibold tabular-nums text-text-primary">{`${kgText(cur.kg)} kg`}</b>
          {prev && <span className="text-text-secondary">{`${signed(cur.kg - prev.kg)} from ${short(prev.day)}`}</span>}
        </span>
      </p>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Weight from ${kgText(points[0].kg)} kg on ${short(points[0].day)} to ${kgText(last.kg)} kg on ${short(last.day)}. Touch the chart to read a day.`}
        className="h-auto w-full touch-pan-y overflow-visible"
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setActive(null)}
        onPointerCancel={() => setActive(null)}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={TONE} stopOpacity="0.22" />
            <stop offset="1" stopColor={TONE} stopOpacity="0" />
          </linearGradient>
        </defs>
        {kgTicks(lo, hi).map((v) => (
          <g key={v}>
            <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth="1" />
            <text x={padL - 6} y={y(v) + 4} textAnchor="end" fontSize="11.5" fill="var(--ink-2)" className="tabular-nums">{kgText(v).replace(/\.0$/, '')}</text>
          </g>
        ))}
        <line x1={padL} x2={W - padR} y1={base} y2={base} stroke="var(--ink-2)" strokeOpacity="0.4" strokeWidth="1" />
        {ticks.map((d) => {
          const px = tickX(d)
          return (
            <g key={d.getTime()}>
              <line x1={px} x2={px} y1={base} y2={base + 4} stroke="var(--ink-2)" strokeOpacity="0.5" strokeWidth="1" />
              <text x={px} y={H - 10} textAnchor={anchor(px)} fontSize="11.5" fill="var(--ink-2)">{d.toLocaleDateString([], { month: 'short', day: 'numeric' })}</text>
            </g>
          )
        })}
        {goal !== null && (
          <g>
            <line x1={padL} x2={W - padR} y1={y(goal)} y2={y(goal)} stroke="var(--ink)" strokeOpacity="0.6" strokeWidth="1.25" strokeDasharray="5 4" />
            <text x={W - padR} y={y(goal) - 5} textAnchor="end" fontSize="12" fontWeight="600" fill="var(--ink)">{`Goal ${kgText(goal)}`}</text>
          </g>
        )}
        <path d={area} fill={`url(#${gid})`} />
        <line x1={x(cur.day)} x2={x(cur.day)} y1={padTop} y2={base} stroke={TONE} strokeOpacity="0.45" strokeWidth="1.5" />
        <path d={line} fill="none" stroke={TONE} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {points.length <= 45 && points.map((p, i) => (i === at ? null : <circle key={p.day} cx={x(p.day)} cy={y(p.kg)} r="2.6" fill="var(--surface)" stroke={TONE} strokeWidth="1.5" />))}
        <circle cx={x(cur.day)} cy={y(cur.kg)} r="5.5" fill={TONE} stroke="var(--surface)" strokeWidth="2.25" />
      </svg>
    </div>
  )
}

/**
 * Everything about weight, for the Weight screen: the latest reading and goal, a line to see the progress (and the goal, if one is set), a
 * place to log today's weight or fix an earlier day, and the latest readings, each of which swipes away. Readings are kept on this phone;
 * Health Connect's own weights, when there are any, are drawn with them.
 */
export function WeightPanel({ data, view = 'full' }: { data: AppData | null; view?: 'quick' | 'full' }) {
  useVersion() // a reading was logged, changed or removed: draw again
  const [range, setRange] = useState<RangeId>('30')
  const [editDay, setEditDay] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [goalDraft, setGoalDraft] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [goalError, setGoalError] = useState('')
  const [heightDraft, setHeightDraft] = useState<string | null>(null)
  const [heightError, setHeightError] = useState('')
  const [waistDraft, setWaistDraft] = useState<string | null>(null)
  const [waistError, setWaistError] = useState('')
  const heightId = useId()
  const waistId = useId()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const goalId = useId()
  const today = dayKey(new Date())
  const day = editDay ?? today

  const all = weightPoints(data?.insights?.trends.weight)
  const goal = weightGoal()
  const logged = weightEntries()
  const days = RANGES.find((r) => r.id === range)!.days
  const cut = Number.isFinite(days) ? dayKey(new Date(Date.now() - days * 86_400_000)) : ''
  const points = useMemo(() => all.filter((p) => p.day >= cut), [all, cut]) // eslint-disable-line react-hooks/exhaustive-deps
  const now = all[all.length - 1]
  const first = points[0]
  const change = now && first && points.length > 1 ? now.kg - first.kg : null
  const start = all[0]
  // How far from the first reading to the goal has been gone, in either direction.
  const progress = goal !== null && now && start && start.kg !== goal ? Math.max(0, Math.min(1, (start.kg - now.kg) / (start.kg - goal))) : null
  const toGo = goal !== null && now ? now.kg - goal : null
  const reached = progress !== null && toGo !== null && (start.kg > goal! ? now.kg <= goal! : now.kg >= goal!)

  const typed = Number(draft)
  const value = draft.trim() === '' ? (logged.find((e) => e.day === day)?.kg ?? now?.kg ?? 70) : typed
  const step = (by: number) => {
    haptics.select()
    setError('')
    setDraft(kgText(Math.max(20, Math.min(400, (validKg(value) ? value : 70) + by))))
  }
  const save = () => {
    const kg = typed
    if (draft.trim() === '' || !validKg(kg)) {
      setError('Enter a weight between 20 and 400 kg.')
      return
    }
    const before = logged.find((e) => e.day === day)
    logWeight(day, kg)
    haptics.success()
    requestRefresh()
    setDraft('')
    setError('')
    setEditDay(null)
    toast(`${before ? 'Updated' : 'Logged'} ${kgText(kg)} kg${day === today ? '' : ` for ${short(day)}`}`, {
      label: 'Undo',
      run: () => {
        if (before) logWeight(before.day, before.kg)
        else removeWeight(day)
        requestRefresh()
      },
    })
  }
  const saveGoal = () => {
    const kg = Number(goalDraft)
    if (goalDraft !== null && goalDraft.trim() === '') setWeightGoal(null)
    else if (validKg(kg)) setWeightGoal(kg)
    else {
      setGoalError('Enter a goal between 20 and 400 kg.')
      return
    }
    requestRefresh()
    setGoalDraft(null)
    setGoalError('')
  }

  const savedHeight = myHeight()
  let savedWaist: number | null = null
  let waistUnavailable = false
  try {
    savedWaist = myWaist()
  } catch {
    waistUnavailable = true
  }
  const connectedHeight = data?.byId.get('height')?.latest?.value
  const heightCm = savedHeight ?? (connectedHeight != null && Number.isFinite(connectedHeight) && connectedHeight > 0
    ? connectedHeight > 3 ? connectedHeight : connectedHeight * 100
    : null)
  const ratio = waistHeightRatio(savedWaist, heightCm)
  const saveHeight = () => {
    const cm = Number(heightDraft)
    if (heightDraft !== null && heightDraft.trim() === '') setMyHeight(null)
    else if (validHeight(cm)) setMyHeight(cm)
    else {
      setHeightError('Enter a height between 100 and 250 cm.')
      return
    }
    haptics.success()
    requestRefresh()
    setHeightDraft(null)
    setHeightError('')
  }
  const saveWaist = () => {
    const cm = Number(waistDraft)
    if (waistDraft === null) return
    if (waistDraft.trim() !== '' && !validWaist(cm)) {
      setWaistError('Enter a waist measurement between 30 and 300 cm.')
      return
    }
    try {
      setMyWaist(waistDraft.trim() === '' ? null : cm)
    } catch {
      setWaistError('Could not save your waist measurement on this device.')
      return
    }
    haptics.success()
    requestRefresh()
    setWaistDraft(null)
    setWaistError('')
  }
  const recent = [...logged].reverse().slice(0, 5)
  const inputCls = 'h-12 min-w-0 flex-1 rounded-xl border-border-button-default bg-transparent px-3 text-center text-headline-regular tabular-nums text-text-primary shadow-none outline-none select-text focus-visible:ring-2 focus-visible:ring-border-focus-ring'
  const round = 'size-12 shrink-0 rounded-xl border-border-button-default bg-transparent p-0 text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring'

  return (
    <div className={cx('flex flex-col', view === 'full' ? 'gap-6' : 'gap-4')}>
      <section aria-label="Latest weight" className={cx(view === 'full' && PANEL, 'flex flex-col gap-2')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-body-semibold text-text-primary">Latest weight</h2>
          {view === 'full' && goalDraft === null && (
            <Button variant="outline" onClick={() => { setGoalError(''); setGoalDraft(goal === null ? '' : kgText(goal)) }}
              className="min-h-11 rounded-full border-border-button-default bg-transparent px-3 text-caption-1-semibold text-text-primary">
              {goal === null ? 'Set a goal' : `Goal ${kgText(goal)} kg`}
            </Button>
          )}
        </div>
        {now ? (
          <>
            <p className="flex items-baseline gap-2">
              <span className="text-display-3-semibold tabular-nums text-text-primary">{kgText(now.kg)}</span>
              <span className="text-body-regular text-text-secondary">kg</span>
            </p>
            <time dateTime={now.day} className="text-caption-1-regular text-text-secondary">Recorded {long(now.day)}</time>
          </>
        ) : <p className="text-body-2-regular text-text-secondary">No weight yet. Your first reading starts your history.</p>}
      </section>

      {view === 'full' && goalDraft !== null && (
        <form onSubmit={(event) => { event.preventDefault(); saveGoal() }} className={cx(PANEL, 'flex flex-col gap-3')}>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={goalId} className="text-body-semibold text-text-primary">Goal, kg</label>
            <Button variant="ghost" onClick={() => { setGoalDraft(null); setGoalError('') }}
              className="size-11 rounded-xl p-0 text-foreground-icon-secondary" aria-label="Cancel">
              <RiCloseLine aria-hidden="true" className="size-5" />
            </Button>
          </div>
          <Input id={goalId} inputMode="decimal" autoFocus value={goalDraft}
            onChange={(event) => { setGoalDraft(event.target.value.replace(',', '.')); setGoalError('') }}
            placeholder="e.g. 70" className={inputCls}
            aria-invalid={Boolean(goalError)} aria-describedby={`${goalId}-help${goalError ? ` ${goalId}-error` : ''}`} />
          <p id={`${goalId}-help`} className="text-caption-1-regular text-text-secondary">Optional. Leave empty and save to remove the goal.</p>
          {goalError && <p id={`${goalId}-error`} role="alert" className="text-caption-1-regular text-text-error-primary">{goalError}</p>}
          <Button type="submit" className={cx(ACTION, 'text-primary-foreground')}><span className="text-body-2-medium">Save goal</span></Button>
        </form>
      )}

      <form onSubmit={(event) => { event.preventDefault(); save() }} className={cx(view === 'full' && PANEL, 'flex flex-col gap-3')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={inputId} className="text-body-semibold text-text-primary">{editDay ? `Weight on ${long(editDay)}` : 'Today’s weight'}</label>
          {editDay && (
            <Button variant="ghost" onClick={() => { setEditDay(null); setDraft(''); setError('') }}
              className="min-h-11 rounded-xl px-2 text-caption-1-semibold text-text-primary">Back to today</Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" aria-label="0.1 kg less" onClick={() => step(-0.1)} className={round}><RiSubtractLine aria-hidden="true" className="size-5" /></Button>
          <Input ref={inputRef} id={inputId} inputMode="decimal" value={draft} placeholder={`e.g. ${kgText(validKg(value) ? value : 70)}`}
            onChange={(event) => { setDraft(event.target.value.replace(',', '.')); setError('') }}
            aria-invalid={Boolean(error)} aria-describedby={`${inputId}-help${error ? ` ${inputId}-error` : ''}`} className={inputCls} />
          <Button variant="outline" aria-label="0.1 kg more" onClick={() => step(0.1)} className={round}><RiAddLine aria-hidden="true" className="size-5" /></Button>
        </div>
        <p id={`${inputId}-help`} className="text-caption-1-regular text-text-secondary">In kilograms. The buttons adjust by 0.1 kg.</p>
        {error && <p id={`${inputId}-error`} role="alert" className="text-caption-1-regular text-text-error-primary">{error}</p>}
        <Button type="submit" className={cx(ACTION, 'w-full text-primary-foreground')}><span className="text-body-2-medium">{logged.some((entry) => entry.day === day) ? 'Update weight' : 'Log weight'}</span></Button>
      </form>

      <section aria-label="Height" className={cx(PANEL, 'flex flex-col gap-3')}>
        {heightDraft === null ? (
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-body-semibold text-text-primary">Height</h2>
              <p className="text-caption-1-regular text-text-secondary">{savedHeight ? `${savedHeight} cm · used for BMI and your coach` : 'Add it for BMI and better coaching.'}</p>
            </div>
            <Button variant="outline" onClick={() => { setHeightError(''); setHeightDraft(savedHeight ? String(savedHeight) : '') }}
              className="min-h-11 rounded-full border-border-button-default bg-transparent px-4 text-caption-1-semibold text-text-primary">{savedHeight ? 'Change' : 'Add height'}</Button>
          </div>
        ) : (
          <form onSubmit={(event) => { event.preventDefault(); saveHeight() }} className="flex flex-col gap-3">
            <label htmlFor={heightId} className="text-body-semibold text-text-primary">Height, cm</label>
            <Input id={heightId} inputMode="decimal" autoFocus value={heightDraft} placeholder="e.g. 172"
              onChange={(event) => { setHeightDraft(event.target.value.replace(',', '.')); setHeightError('') }} className={inputCls} aria-invalid={Boolean(heightError)} />
            <p className="text-caption-1-regular text-text-secondary">In centimetres (5 ft 8 in is about 173 cm). Leave empty and save to remove it.</p>
            {heightError && <p role="alert" className="text-caption-1-regular text-text-error-primary">{heightError}</p>}
            <div className="flex gap-2">
              <Button type="submit" className={cx(ACTION, 'flex-1 text-primary-foreground')}><span className="text-body-2-medium">Save height</span></Button>
              <Button variant="ghost" onClick={() => { setHeightDraft(null); setHeightError('') }} className={cx(ACTION, 'px-4 text-text-primary')}>Cancel</Button>
            </div>
          </form>
        )}
      </section>

      <section aria-label="Waist" className={cx(PANEL, 'flex flex-col gap-3')}>
        {waistDraft === null ? (
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-body-semibold text-text-primary">Waist</h2>
              <p className="text-caption-1-regular text-text-secondary">
                {waistUnavailable ? 'Could not read the saved waist measurement.' : savedWaist !== null ? `${savedWaist} cm` : 'Add a waist measurement to see your waist-to-height ratio.'}
              </p>
            </div>
            <Button variant="outline" onClick={() => { setWaistError(''); setWaistDraft(savedWaist !== null ? String(savedWaist) : '') }}
              className="min-h-11 rounded-full border-border-button-default bg-transparent px-4 text-caption-1-semibold text-text-primary">{savedWaist !== null ? 'Change waist' : 'Add waist'}</Button>
          </div>
        ) : (
          <form onSubmit={(event) => { event.preventDefault(); saveWaist() }} className="flex flex-col gap-3">
            <label htmlFor={waistId} className="text-body-semibold text-text-primary">Waist, cm</label>
            <Input id={waistId} inputMode="decimal" autoFocus value={waistDraft} placeholder="e.g. 80"
              onChange={(event) => { setWaistDraft(event.target.value.replace(',', '.')); setWaistError('') }} className={inputCls} aria-invalid={Boolean(waistError)} />
            <p className="text-caption-1-regular text-text-secondary">Measure your relaxed waist in centimetres. Leave empty and save to remove it.</p>
            {waistError && <p role="alert" className="text-caption-1-regular text-text-error-primary">{waistError}</p>}
            <div className="flex gap-2">
              <Button type="submit" className={cx(ACTION, 'flex-1 text-primary-foreground')}><span className="text-body-2-medium">Save waist</span></Button>
              <Button variant="ghost" onClick={() => { setWaistDraft(null); setWaistError('') }} className={cx(ACTION, 'px-4 text-text-primary')}>Cancel</Button>
            </div>
          </form>
        )}
        {ratio !== null && (
          <p className="text-caption-1-regular text-text-secondary">
            Waist-to-height ratio: {ratio.toFixed(2)}. For many adults, a suggested reference is under 0.5. This is not a diagnosis.
          </p>
        )}
        {savedWaist !== null && heightCm === null && <p className="text-caption-1-regular text-text-secondary">Add your height to see the ratio.</p>}
      </section>

      {view === 'full' && now && (
        <section aria-label="Weight trend" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-body-semibold text-text-primary">Your trend</h2>
            {change !== null && <span className="text-caption-1-medium text-text-secondary">{signed(change)} {range === 'all' ? 'since first reading' : `in ${RANGES.find((entry) => entry.id === range)!.label}`}</span>}
          </div>
          <div role="group" aria-label="Range" className="flex gap-1 rounded-xl bg-background-secondary-default p-1">
            {RANGES.map((entry) => (
              <Button key={entry.id} variant="ghost" aria-pressed={range === entry.id} onClick={() => setRange(entry.id)}
                className={cx('min-h-11 min-w-0 flex-1 rounded-lg px-2 text-caption-1-semibold focus-visible:ring-2 focus-visible:ring-border-focus-ring', range === entry.id ? 'bg-background-primary-default text-text-primary' : 'text-text-secondary')}>
                {entry.label}
              </Button>
            ))}
          </div>
          {points.length >= 2 ? <Chart points={points} goal={goal} /> : <p className="py-4 text-center text-body-2-regular text-text-secondary">Log another reading in this period to see the line.</p>}
          {progress !== null && toGo !== null && (
            <div className={cx(PANEL, 'flex flex-col gap-2')}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-body-2-medium text-text-primary">{reached ? 'Goal reached' : `${Math.abs(r1(toGo)).toFixed(1)} kg to go`}</span>
                <span className="text-caption-1-regular tabular-nums text-text-secondary">{`${Math.round(progress * 100)}%`}</span>
              </div>
              <div role="progressbar" aria-label="Progress to the weight goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="h-2 overflow-hidden rounded-full bg-background-secondary-default">
                <div className="h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${progress * 100}%`, background: TONE }} />
              </div>
              <p className="text-caption-1-regular text-text-secondary">{`From ${kgText(start.kg)} kg on ${short(start.day)}, to ${kgText(goal!)} kg.`}</p>
            </div>
          )}
        </section>
      )}

      {view === 'full' && recent.length > 0 && (
          <section aria-label="Latest readings" data-no-pager className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="text-body-semibold text-text-primary">Latest readings</h2>
              <p className="text-caption-1-regular text-text-secondary">Tap to edit. Swipe left to delete.</p>
            </div>
            {recent.map((e, i) => {
              const prev = logged[logged.length - 2 - i]
              const diff = prev ? e.kg - prev.kg : null
              return (
                <SwipeRow
                  key={e.day}
                  label={`${kgText(e.kg)} kg on ${long(e.day)}`}
                  height={52}
                  radius={14}
                  rowColor="var(--bg)"
                  textColor="var(--ink)"
                  drawerColor="var(--bg)"
                  actionColor="var(--critical)"
                  commitAt={0.5}
                  resistance={0.8}
                  actionWidth={84}
                  onPress={() => {
                    haptics.tap()
                    setEditDay(e.day)
                    setDraft(kgText(e.kg))
                    setError('')
                    inputRef.current?.focus()
                  }}
                  onCommit={() => {
                    removeWeight(e.day)
                    haptics.success()
                    requestRefresh()
                    if (editDay === e.day) {
                      setEditDay(null)
                      setDraft('')
                      setError('')
                    }
                    toast(`Deleted ${kgText(e.kg)} kg from ${short(e.day)}`, {
                      label: 'Undo',
                      run: () => {
                        logWeight(e.day, e.kg)
                        requestRefresh()
                      },
                    })
                  }}
                >
                  <div className="flex w-full min-w-0 items-center justify-between gap-3">
                    <span className="text-caption-1-medium text-text-primary">{e.day === today ? 'Today' : long(e.day)}</span>
                    <span className="flex shrink-0 flex-col items-end">
                      <b className="text-body-2-semibold tabular-nums text-text-primary">{kgText(e.kg)} kg</b>
                      {diff !== null && <small className="text-caption-2-regular text-text-secondary">{signed(diff)}</small>}
                    </span>
                  </div>
                </SwipeRow>
              )
            })}
          </section>
        )}
      {view === 'full' && <p className="text-caption-2-regular text-text-secondary">Daily weight can fluctuate. Look at your trend rather than one reading.</p>}
    </div>
  )
}
