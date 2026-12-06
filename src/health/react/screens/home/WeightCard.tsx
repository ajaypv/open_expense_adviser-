import { useId, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import SwipeRow from '@/components/SwipeRow'
import { BTN, CARD } from '@/lib/look'
import { requestRefresh } from '../../../core/events'
import { haptics } from '../../../core/haptics'
import { toast } from '../../../core/notify'
import { dayKey } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { logWeight, removeWeight, setWeightGoal, validKg, weightEntries, weightGoal, weightPoints, type WeightPoint } from '../../../data/weight'
import { HealthIcon } from '../../../ui/HealthIcon'
import { useVersion } from '../../kit/useVersion'

const TONE = 'var(--h-body, #0f8f9d)'
const RANGES = [
  { id: '30', label: '30 days', days: 30 },
  { id: '90', label: '90 days', days: 90 },
  { id: 'all', label: 'All', days: Infinity },
] as const
type RangeId = (typeof RANGES)[number]['id']

const r1 = (n: number) => Math.round(n * 10) / 10
const kgText = (n: number) => r1(n).toFixed(1)
const signed = (n: number) => (r1(n) === 0 ? 'No change' : `${n > 0 ? '+' : '−'}${Math.abs(r1(n)).toFixed(1)} kg`)
const dateOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const short = (key: string) => dateOf(key).toLocaleDateString([], { month: 'short', day: 'numeric' })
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

  const at = active ?? points.length - 1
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
      <p className="mb-1 flex items-baseline justify-between gap-3 text-sm" aria-live="polite">
        <span className="font-semibold text-ink">{long(cur.day)}</span>
        <span className="text-right">
          <b className="num font-semibold text-ink">{`${kgText(cur.kg)} kg`}</b>
          {prev && <span className="ml-1.5 text-ink-2">{`${signed(cur.kg - prev.kg)} from ${short(prev.day)}`}</span>}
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
 * Weight over time: the latest reading and how it has moved, a line to see the progress (and the goal, if one is set), a place to log
 * today's weight or fix an earlier day, and the latest readings, each of which swipes away. Readings are kept on this phone; Health
 * Connect's own weights, when there are any, are drawn with them.
 */
export function WeightCard({ data }: { data: AppData | null }) {
  useVersion() // a reading was logged, changed or removed: draw again
  const [range, setRange] = useState<RangeId>('30')
  const [editDay, setEditDay] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [goalDraft, setGoalDraft] = useState<string | null>(null)
  const inputId = useId()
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
    setDraft(kgText(Math.max(20, Math.min(400, (validKg(value) ? value : 70) + by))))
  }
  const save = () => {
    const kg = value
    if (!validKg(kg)) {
      toast('Enter a weight between 20 and 400 kg')
      return
    }
    const before = logged.find((e) => e.day === day)
    logWeight(day, kg)
    haptics.success()
    requestRefresh()
    setDraft('')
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
      toast('Enter a goal between 20 and 400 kg')
      return
    }
    requestRefresh()
    setGoalDraft(null)
  }

  const recent = [...logged].reverse().slice(0, 5)
  const inputCls = 'h-11 min-w-0 flex-1 rounded-xl border-0 bg-surface-2 px-3 text-center text-lg font-semibold tabular-nums text-ink outline-none select-text focus-visible:ring-2 focus-visible:ring-[var(--ring)]'
  const round = 'grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-xl font-semibold text-ink outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--ring)]'

  return (
    <section aria-label="Weight" className="mt-8">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-[1.375rem] font-medium leading-tight text-ink">Weight</h2>
        {goalDraft === null && (
          <button type="button" onClick={() => setGoalDraft(goal === null ? '' : kgText(goal))} className="min-h-9 rounded-full bg-surface-2 px-3.5 text-sm font-semibold text-ink active:opacity-80">
            {goal === null ? 'Set a goal' : `Goal ${kgText(goal)} kg`}
          </button>
        )}
      </div>

      <Card className={`${CARD} gap-0`}>
        <CardContent className="px-4">
          {goalDraft !== null && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl bg-surface-2 p-2">
              <label htmlFor={goalId} className="pl-2 text-sm font-medium text-ink-2">
                Goal, kg
              </label>
              <input
                id={goalId}
                inputMode="decimal"
                autoFocus
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value.replace(',', '.'))}
                onKeyDown={(e) => e.key === 'Enter' && saveGoal()}
                placeholder="e.g. 70"
                className="h-10 min-w-0 flex-1 rounded-xl border-0 bg-surface px-3 text-base font-semibold tabular-nums text-ink outline-none select-text"
              />
              <Button className="h-10 rounded-full px-4 text-sm font-semibold" onClick={saveGoal}>
                Save
              </Button>
              <button type="button" onClick={() => setGoalDraft(null)} className="grid size-10 place-items-center rounded-full text-ink-2" aria-label="Cancel">
                <HealthIcon name="close" size={16} />
              </button>
            </div>
          )}

          {now ? (
            <>
              <div className="flex items-end justify-between gap-3">
                <p className="flex items-baseline gap-1.5">
                  <span className="num text-[2.25rem] font-semibold leading-none text-ink">{kgText(now.kg)}</span>
                  <span className="text-ink-2">kg</span>
                </p>
                <p className="pb-1 text-right text-sm text-ink-2">
                  {change !== null && <b className="block text-base font-semibold text-ink">{signed(change)}</b>}
                  <span>{change !== null ? (range === 'all' ? 'since the first' : `in ${RANGES.find((r) => r.id === range)!.label}`) : `on ${short(now.day)}`}</span>
                </p>
              </div>

              <div role="group" aria-label="Range" className="mt-3 flex gap-1 rounded-full bg-surface-2 p-1">
                {RANGES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    aria-pressed={range === r.id}
                    onClick={() => setRange(r.id)}
                    className={`h-8 flex-1 rounded-full text-sm font-semibold outline-none transition-colors ${range === r.id ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]' : 'text-ink-2'}`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <div className="mt-3">{points.length >= 2 ? <Chart points={points} goal={goal} /> : <p className="py-4 text-center text-sm text-ink-2">Log a second weight to see the line.</p>}</div>

              {progress !== null && toGo !== null && (
                <div className="mt-2">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-ink">{reached ? 'Goal reached' : `${Math.abs(r1(toGo)).toFixed(1)} kg to go`}</span>
                    <span className="num text-ink-2">{`${Math.round(progress * 100)}%`}</span>
                  </div>
                  <div role="progressbar" aria-label="Progress to the weight goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${progress * 100}%`, background: TONE }} />
                  </div>
                  <p className="mt-1 text-xs text-ink-2">{`From ${kgText(start.kg)} kg on ${short(start.day)}, to ${kgText(goal!)} kg.`}</p>
                </div>
              )}
            </>
          ) : (
            <p className="text-ink-2">No weight yet. Log today’s below and the line will start here.</p>
          )}

          <div className="mt-4 border-t border-line pt-4">
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor={inputId} className="text-sm font-medium text-ink-2">
                {editDay ? `Weight on ${long(editDay)}` : 'Today’s weight'}
              </label>
              {editDay && (
                <button
                  type="button"
                  onClick={() => {
                    setEditDay(null)
                    setDraft('')
                  }}
                  className="text-sm font-semibold text-ink underline underline-offset-2"
                >
                  Back to today
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="0.1 kg less" onClick={() => step(-0.1)} className={round}>
                −
              </button>
              <input id={inputId} inputMode="decimal" value={draft} placeholder={kgText(validKg(value) ? value : 70)} onChange={(e) => setDraft(e.target.value.replace(',', '.'))} onKeyDown={(e) => e.key === 'Enter' && save()} className={inputCls} />
              <button type="button" aria-label="0.1 kg more" onClick={() => step(0.1)} className={round}>
                +
              </button>
              <Button className={`${BTN} shrink-0`} onClick={save}>
                {logged.some((e) => e.day === day) ? 'Update' : 'Log'}
              </Button>
            </div>
          </div>

          {recent.length > 0 && (
            <div data-no-pager className="mt-4">
              <p className="mb-2 text-sm font-medium text-ink-2">Latest readings. Tap one to change it, swipe it left to delete.</p>
              {recent.map((e, i) => {
                const prev = logged[logged.length - 2 - i]
                const diff = prev ? e.kg - prev.kg : null
                return (
                  <SwipeRow
                    key={e.day}
                    label={`${kgText(e.kg)} kg on ${long(e.day)}`}
                    height={52}
                    radius={14}
                    rowColor="var(--surface-2)"
                    textColor="var(--ink)"
                    drawerColor="var(--surface-2)"
                    actionColor="var(--critical)"
                    commitAt={0.5}
                    resistance={0.8}
                    actionWidth={84}
                    style={{ marginBottom: 6 }}
                    onPress={() => {
                      haptics.tap()
                      setEditDay(e.day)
                      setDraft(kgText(e.kg))
                    }}
                    onCommit={() => {
                      removeWeight(e.day)
                      haptics.success()
                      requestRefresh()
                      if (editDay === e.day) setEditDay(null)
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
                      <span className="text-[0.9375rem] text-ink">{e.day === today ? 'Today' : long(e.day)}</span>
                      <span className="flex items-baseline gap-2">
                        {diff !== null && <small className="text-xs text-ink-2">{signed(diff)}</small>}
                        <b className="num text-ink">{kgText(e.kg)} kg</b>
                      </span>
                    </div>
                  </SwipeRow>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
