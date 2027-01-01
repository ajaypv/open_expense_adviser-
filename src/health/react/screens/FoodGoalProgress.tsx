/**
 * Food Goal Progress sub-view matching the reference screenshots:
 * 1. Top 2-col row: My Weight card (+ Log weight) & Day Streak card (M-S dots)
 * 2. Goal Progress Weight trend LineChart (90D / 6M / 1Y / All time)
 * 3. Nutritions stacked macro BarChart (This wk / Last wk / 2 wk ago / 3 wk ago)
 */
import { useMemo, useState } from 'react'
import { RiArrowRightLine, RiFireLine } from '@remixicon/react'
import { BarChart, BarChartPlot, BarChartTooltip } from '@/components/charts/bar-chart'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { Button } from '@/components/motion/button/base'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { dayKey, r0, startOfDay } from '../../core/util'
import { inRange, totalsOf } from '../../data/food'
import { calorieGoal, macroTargets } from '../../data/goals'
import { connectedHeightCm, myHeight } from '../../data/profile'
import { weightGoal, weightPoints } from '../../data/weight'
import { useHealth } from '../HealthProvider'
import { useHealthUi } from '../HealthUi'
import { useVersion } from '../kit/useVersion'
import { mealsOf, streak } from './home/homeData'
import { kgText, r1, short } from './home/WeightPanel'

const WEIGHT_RANGES = [
  { id: '90', label: '90 Days', days: 90 },
  { id: '180', label: '6 Months', days: 180 },
  { id: '365', label: '1 Year', days: 365 },
  { id: 'all', label: 'All time', days: Infinity },
] as const
type WeightRangeId = (typeof WEIGHT_RANGES)[number]['id']

const WEEKS = [
  { id: 0, label: 'This wk' },
  { id: 1, label: 'Last wk' },
  { id: 2, label: '2 wk ago' },
  { id: 3, label: '3 wk ago' },
] as const

const dayShort2 = (d: Date) =>
  d.toLocaleDateString([], { weekday: 'short' }).slice(0, 2)

function weekTotals(today: Date, weeksAgo: number) {
  const todayKey = dayKey(today)
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today)
    d.setDate(d.getDate() - weeksAgo * 7 - (6 - i))
    return startOfDay(d)
  })
  const rows = days.map((d) => {
    const isToday = dayKey(d) === todayKey
    const list = isToday ? inRange(d.getTime()) : mealsOf(d)
    const t = totalsOf(list)
    return {
      day: d,
      isToday,
      label: dayShort2(d),
      kcal: Math.round(t.kcal),
      proteinKcal: Math.round(t.protein * 4),
      carbsKcal: Math.round(t.carbs * 4),
      fatKcal: Math.round(t.fat * 9),
    }
  })
  const total = rows.reduce((s, r) => s + r.kcal, 0)
  // Exclude unfinished current day from daily average when completed logged days exist
  const completedLogged = rows.filter((r) => !r.isToday && r.kcal > 0)
  const allLogged = rows.filter((r) => r.kcal > 0)
  const avgRows = completedLogged.length > 0 ? completedLogged : allLogged
  const avg = avgRows.length ? Math.round(avgRows.reduce((s, r) => s + r.kcal, 0) / avgRows.length) : 0
  return {
    rows,
    total,
    avg,
    avgExcludesToday: completedLogged.length > 0 && rows.some((r) => r.isToday && r.kcal > 0),
    avgDayCount: avgRows.length,
  }
}

export function FoodGoalProgress({ today }: { today: Date }) {
  useVersion()
  const { data } = useHealth()
  const { openSheet } = useHealthUi()
  const [weightRange, setWeightRange] = useState<WeightRangeId>('90')
  const [weekAgo, setWeekAgo] = useState<number>(0)

  const goal = calorieGoal()
  const targets = macroTargets(goal)
  const run = streak()

  // Weight data
  const allWeight = useMemo(() => weightPoints(data?.insights?.trends.weight), [data])
  const latest = allWeight[allWeight.length - 1]
  const firstEver = allWeight[0]
  const heightCm = myHeight() ?? connectedHeightCm(data?.byId.get('height')?.latest?.value)
  const heightM = heightCm ? heightCm / 100 : null
  const targetKg = weightGoal() ?? (heightM ? r1(21.8 * heightM * heightM) : null)

  const weightProgress = (() => {
    if (!latest || !firstEver || targetKg === null) return 0
    const span = Math.abs(firstEver.kg - targetKg)
    if (span < 0.2) return 100
    const done = Math.abs(firstEver.kg - latest.kg)
    return Math.min(100, Math.max(0, Math.round((done / span) * 100)))
  })()

  const rangeDays = WEIGHT_RANGES.find((r) => r.id === weightRange)!.days
  const cutoff = useMemo(() => {
    if (!Number.isFinite(rangeDays)) return ''
    const d = new Date(today)
    d.setDate(d.getDate() - (rangeDays - 1))
    return dayKey(d)
  }, [today, rangeDays])

  const shownWeight = useMemo(() => {
    if (!cutoff) return allWeight
    const filtered = allWeight.filter((p) => p.day >= cutoff)
    return filtered.length ? filtered : allWeight
  }, [allWeight, cutoff])

  const weightDomain: [number, number] | undefined = useMemo(() => {
    if (shownWeight.length < 2) return undefined
    const vals = shownWeight.map((p) => p.kg)
    if (targetKg !== null) vals.push(targetKg)
    const min = Math.floor((Math.min(...vals) - 1.5) * 2) / 2
    const max = Math.ceil((Math.max(...vals) + 1.5) * 2) / 2
    return [Math.max(20, min), max]
  }, [shownWeight, targetKg])

  // Weekly nutrition stacked data
  const curWeek = useMemo(() => weekTotals(today, weekAgo), [today, weekAgo])
  const prevWeek = useMemo(() => weekTotals(today, weekAgo + 1), [today, weekAgo])
  const pctChange = prevWeek.total > 0 ? Math.round(((curWeek.total - prevWeek.total) / prevWeek.total) * 100) : null

  // Last 7 days dots for Meal logging streak card (unique 2-letter labels matching bar chart)
  const streakDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today)
      d.setDate(d.getDate() - (6 - i))
      const dayStart = startOfDay(d)
      const list = dayKey(dayStart) === dayKey(today) ? inRange(dayStart.getTime()) : mealsOf(dayStart)
      return { key: dayKey(dayStart), label: dayShort2(dayStart), done: list.length > 0 }
    })
  }, [today])

  const maxStack = Math.max(goal * 1.15, ...curWeek.rows.map((r) => r.proteinKcal + r.carbsKcal + r.fatKcal), 100)
  const targetKcalTotal = Math.max(1, targets.protein * 4 + targets.carbs * 4 + targets.fat * 9)

  return (
    <div className="flex flex-col gap-3">
      {/* Top 2-column Bento row: My Weight + Day Streak */}
      <div className="grid grid-cols-2 gap-2.5">
        <Card className="health-reference-card gap-3 rounded-3xl border-border-button-default py-4">
          <CardContent className="flex h-full flex-col justify-between gap-3 px-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-caption-1-medium text-text-secondary">My Weight</span>
              <span className="tabular-nums text-title-2-bold leading-none text-text-primary">
                {latest ? `${kgText(latest.kg)} kg` : '–'}
              </span>
              <Progress
                value={weightProgress}
                aria-label="Weight goal progress"
                className="mt-1 h-1.5 bg-ink/15 [&>[data-slot=progress-indicator]]:bg-current"
                style={{ color: '#10B981' }}
              />
              {targetKg !== null && (
                <div className="tabular-nums flex items-center justify-between gap-1 text-[10px] text-text-secondary">
                  <span>{firstEver ? `Start ${kgText(firstEver.kg)}` : ''}</span>
                  <span>Goal <strong className="text-text-primary">{kgText(targetKg)} kg</strong></span>
                </div>
              )}
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openSheet('weight', { full: true })}
              className="h-9 w-full rounded-full border border-line"
            >
              Log weight
              <RiArrowRightLine data-icon="inline-end" aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>

        <Card className="health-reference-card gap-3 rounded-3xl border-border-button-default py-4">
          <CardContent className="flex h-full flex-col items-center justify-between gap-3 px-3 text-center">
            <div className="flex flex-col items-center gap-1 pt-1">
              <div className="relative flex size-12 items-center justify-center rounded-full bg-background-secondary-default">
                <RiFireLine aria-hidden="true" className="size-7" style={{ color: '#F59E0B' }} />
                <span className="tabular-nums absolute -bottom-1 rounded-full bg-surface px-1.5 text-[11px] font-bold text-text-primary shadow-sm">
                  {run}
                </span>
              </div>
              <span className="mt-1.5 text-[11px] font-semibold" style={{ color: '#F59E0B' }}>
                Meal logging streak
              </span>
            </div>

            <div className="grid w-full grid-cols-7 gap-0.5">
              {streakDays.map((d) => (
                <div key={d.key} className="flex flex-col items-center gap-1">
                  <span className="text-[9.5px] font-medium text-text-secondary">{d.label}</span>
                  <span
                    aria-hidden="true"
                    className="size-3 rounded-full"
                    style={{
                      backgroundColor: d.done ? '#F59E0B' : 'color-mix(in srgb, var(--ink) 14%, transparent)',
                    }}
                  />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Goal Progress Weight Line Chart */}
      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
        <CardHeader className="px-4 pb-3">
          <CardTitle className="text-body-semibold font-bold text-text-primary">Goal Progress</CardTitle>
          {targetKg !== null && (
            <CardAction>
              <span className="tabular-nums text-caption-1-medium text-text-secondary">
                <strong style={{ color: 'var(--health-recovery)' }}>{weightProgress}%</strong> Goal achieved
              </span>
            </CardAction>
          )}
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-4">
          <div role="group" aria-label="Goal progress range" className="grid grid-cols-4 gap-1 rounded-xl bg-background-secondary-default p-1">
            {WEIGHT_RANGES.map((r) => (
              <Button
                key={r.id}
                variant={weightRange === r.id ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={weightRange === r.id}
                onClick={() => setWeightRange(r.id)}
                className="h-8 rounded-lg px-1 text-[11px] font-semibold"
              >
                {r.label}
              </Button>
            ))}
          </div>

          {shownWeight.length >= 2 ? (
            <div data-no-pager className="touch-pan-y">
              <LineChart
                categories={shownWeight.map((p) => short(p.day))}
                series={[
                  {
                    id: 'weight',
                    name: 'Weight (kg)',
                    color: '#10B981',
                    values: shownWeight.map((p) => p.kg),
                    formatValue: (v) => kgText(v),
                  },
                ]}
                domain={weightDomain}
                variant="area"
                curve="linear"
                formatValue={(v) => `${kgText(v)} kg`}
                formatTick={(v) => v.toFixed(1)}
                label="Weight goal progress over time"
              >
                <LineChartPlot
                  height={168}
                  showGrid
                  showValueAxis
                  fadeEdges={false}
                  referenceLine={
                    targetKg !== null
                      ? { value: targetKg, label: `Goal ${kgText(targetKg)}`, color: '#818CF8' }
                      : undefined
                  }
                />
                <LineChartTooltip className="ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg">
                  {({ category, index }) => {
                    const pt = shownWeight[index]
                    return (
                      <div className="flex min-w-28 flex-col gap-1 whitespace-nowrap">
                        <span className="text-[11px] font-semibold text-ink-2">{category}</span>
                        <div className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
                            <span
                              aria-hidden="true"
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: 'var(--health-recovery)' }}
                            />
                            Weight
                          </span>
                          <span className="tabular-nums text-xs font-bold text-ink">
                            {pt ? `${kgText(pt.kg)} kg` : '–'}
                          </span>
                        </div>
                      </div>
                    )
                  }}
                </LineChartTooltip>
              </LineChart>
            </div>
          ) : (
            <p className="rounded-xl bg-background-secondary-default px-3 py-5 text-center text-caption-1-regular text-text-secondary">
              Log another weigh-in to see your goal progress chart.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Weekly Nutrition Stacked Macro Bars */}
      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
        <CardHeader className="px-4 pb-3">
          <CardTitle className="text-body-semibold font-bold text-text-primary">Weekly Nutrition</CardTitle>
          {pctChange !== null && (
            <CardAction>
              <Badge
                variant="secondary"
                className="tabular-nums font-semibold"
                style={{ color: pctChange >= 0 ? '#10B981' : '#F59E0B' }}
              >
                {pctChange > 0 ? '+' : ''}{pctChange}% vs prev wk
              </Badge>
            </CardAction>
          )}
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-4">
          <div role="group" aria-label="Nutrition week" className="grid grid-cols-4 gap-1 rounded-xl bg-background-secondary-default p-1">
            {WEEKS.map((w) => (
              <Button
                key={w.id}
                variant={weekAgo === w.id ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={weekAgo === w.id}
                onClick={() => setWeekAgo(w.id)}
                className="h-8 rounded-lg px-1 text-[11px] font-semibold"
              >
                {w.label}
              </Button>
            ))}
          </div>

          <div className="flex items-end justify-between gap-2 pt-1">
            <div className="flex flex-col leading-tight">
              <span className="tabular-nums text-title-2-bold text-text-primary">
                {curWeek.total.toLocaleString()}
              </span>
              <span className="text-caption-2-regular text-text-secondary">Total calories</span>
            </div>
            <div className="flex flex-col items-end text-end leading-tight">
              <span className="tabular-nums text-title-2-bold text-text-primary">
                {curWeek.avg.toLocaleString()}
              </span>
              <span className="text-caption-2-regular text-text-secondary">
                {curWeek.avgExcludesToday
                  ? `Daily avg (${curWeek.avgDayCount}d · excl. today)`
                  : 'Daily avg (logged days)'}
              </span>
            </div>
          </div>

          <div data-no-pager className="touch-pan-y">
            <BarChart
              categories={curWeek.rows.map((r) => r.label)}
              series={[
                { id: 'protein', name: 'Protein', color: '#F43F5E', values: curWeek.rows.map((r) => r.proteinKcal || null) },
                { id: 'carbs', name: 'Carbs', color: '#3B82F6', values: curWeek.rows.map((r) => r.carbsKcal || null) },
                { id: 'fats', name: 'Fats', color: '#F59E0B', values: curWeek.rows.map((r) => r.fatKcal || null) },
              ]}
              layout="stacked"
              max={maxStack}
              formatValue={(v) => `${r0(v)} kcal`}
              label="Weekly nutrition stacked by macronutrient"
            >
              <BarChartPlot height={176} showGrid showValueAxis={false} barSize={18} referenceValue={goal} />
              <BarChartTooltip className="ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg" />
            </BarChart>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-caption-2-medium text-text-secondary">
            <div className="flex items-center gap-3.5">
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ backgroundColor: '#F43F5E' }} />
                Protein
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ backgroundColor: '#3B82F6' }} />
                Carbs
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ backgroundColor: '#F59E0B' }} />
                Fats
              </span>
            </div>
            <span className="tabular-nums text-[10.5px] text-text-secondary">
              -- Goal {r0(goal)} kcal
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Daily targets footer */}
      <Card className="health-reference-card gap-0 rounded-3xl border-border-button-default py-4">
        <CardHeader className="px-4 pb-2">
          <CardTitle className="text-xs font-bold uppercase tracking-widest text-text-primary">
            Daily targets
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 px-4">
          <div className="flex items-center justify-between text-body-2-medium">
            <span className="font-semibold text-text-primary">Daily calories</span>
            <span className="tabular-nums text-text-secondary">
              <strong className="text-text-primary">{r0(goal)}</strong> kcal / day
            </span>
          </div>
          {[
            { label: 'Protein', val: targets.protein, pct: Math.round((targets.protein * 4 / targetKcalTotal) * 100), color: '#F43F5E' },
            { label: 'Carbs', val: targets.carbs, pct: Math.round((targets.carbs * 4 / targetKcalTotal) * 100), color: '#3B82F6' },
            { label: 'Fats', val: targets.fat, pct: Math.round((targets.fat * 9 / targetKcalTotal) * 100), color: '#F59E0B' },
          ].map((m) => (
            <div key={m.label}>
              <Separator className="mb-3" />
              <div className="flex items-center justify-between text-body-2-medium">
                <span className="inline-flex items-center gap-2 text-text-primary">
                  <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                  {m.label}
                  <span className="tabular-nums text-[11px] text-text-secondary">{m.pct}%</span>
                </span>
                <span className="tabular-nums text-text-secondary">
                  <strong className="text-text-primary">{r0(m.val)}g</strong> / day
                </span>
              </div>
            </div>
          ))}
          <Separator />
          <Button variant="secondary" onClick={() => openSheet('goals')} className="min-h-11 w-full rounded-xl">
            Edit nutrition goals
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
