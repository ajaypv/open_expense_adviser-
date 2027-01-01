import { RiArrowRightSLine, RiFootprintLine, RiHeartPulseLine, RiLungsLine } from '@remixicon/react'
import { useState } from 'react'
import { BarChart, BarChartPlot, BarChartTooltip } from '@/components/charts/bar-chart'
import { Button } from '@/components/motion/button/base'
import { Card } from '@/components/ui/card'
import { haptics } from '../../../core/haptics'
import type { AppData } from '../../../data/health'
import { stepGoal } from '../../../data/walking'
import { useHealthUi } from '../../HealthUi'
import { useVersion } from '../../kit/useVersion'
import { stepsOn } from './homeData'
import { MonitorPages } from './MonitorPages'

const sum = (values: (number | null)[]) => values.reduce<number>((total, value) => total + (value ?? 0), 0)
const count = (values: (number | null)[]) => values.filter((value) => value !== null).length
const dateLabel = (date: Date) => `${date.toLocaleDateString([], { weekday: 'short' })}\n${date.getDate()}`
const TOOLTIP_CLS = 'ai-scope rounded-xl border border-line bg-surface px-3 py-2 text-ink shadow-lg'

export function OverviewWeek({ data }: { data: AppData }) {
  useVersion()
  const { setTab } = useHealthUi()
  const [picked, setPicked] = useState<number | null>(null)
  const [stepsOpen, setStepsOpen] = useState(false)
  const goal = stepGoal()
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(data.now)
    date.setDate(date.getDate() - (13 - index))
    return date
  })
  const all = days.map((date) => stepsOn(data, date, data.now))
  const week = all.slice(7)
  const before = all.slice(0, 7)
  const avg = count(week) ? Math.round(sum(week) / count(week)) : null
  const prev = count(before) ? sum(before) / count(before) : null
  const change = prev !== null && prev > 0 && avg !== null ? Math.round(((avg - prev) / prev) * 100) : null
  const categories = days.slice(7).map(dateLabel)
  const selected = picked ?? week.length - 1
  const selectedSteps = week[selected]
  const selectedDay = days[7 + selected].toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })
  const trends = data.insights?.trends
  const histories = [
    { id: 'hrv', title: 'Heart rate variability', unit: 'ms', color: 'var(--health-recovery)', icon: RiHeartPulseLine, values: trends?.hrv.slice(-7) ?? [] },
    { id: 'breathing', title: 'Respiratory rate', unit: 'br/min', color: 'var(--health-strain)', icon: RiLungsLine, values: trends?.breathing.slice(-7) ?? [] },
  ].filter((trend) => trend.values.some((value) => value !== null))

  if (avg === null && histories.length === 0) return <p className="px-3 text-body-2-regular text-text-secondary">No steps or heart and breathing history this week.</p>

  return (
    <section aria-label="This week" className="flex flex-col gap-3">
      {avg !== null && (
        <Card className="health-reference-card gap-0 rounded-3xl border border-border-button-default p-4">
          <Button variant="ghost" onClick={() => setStepsOpen(true)} className="mb-3 min-h-11 w-full justify-between px-0 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            <span className="flex items-center gap-2 text-body-2-semibold text-text-primary"><RiFootprintLine aria-hidden="true" className="size-4" />Steps</span>
            <RiArrowRightSLine aria-hidden="true" className="size-4 rtl:rotate-180" />
          </Button>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-1">
              <p className="text-caption-1-regular text-text-secondary">This week · Daily average</p>
              <p className="text-title-2-semibold text-text-primary tabular-nums">{avg.toLocaleString()} <span className="text-caption-1-regular text-text-secondary">steps</span></p>
            </div>
            {change !== null && (
              <span
                className="tabular-nums rounded-full px-3 py-1.5 text-caption-2-medium font-bold"
                style={{
                  color: change >= 0 ? 'var(--health-recovery, #2E947F)' : 'var(--h-nutrition, #E07A2E)',
                  backgroundColor:
                    change >= 0
                      ? 'color-mix(in srgb, var(--health-recovery, #2E947F) 15%, transparent)'
                      : 'color-mix(in srgb, var(--h-nutrition, #E07A2E) 15%, transparent)',
                }}
              >
                {change > 0 ? '+' : ''}{change}% vs last week
              </span>
            )}
          </div>
          <div data-no-pager className="touch-pan-y">
            <BarChart categories={categories} series={[
              { id: 'below', name: 'Below step goal', color: 'var(--h-nutrition, #E07A2E)', values: week.map((value) => value !== null && value < goal ? value : null) },
              { id: 'reached', name: 'Goal reached', color: 'var(--health-recovery, #2E947F)', values: week.map((value) => value !== null && value >= goal ? value : null) },
            ]} layout="stacked" max={Math.max(goal, ...week.map((value) => value ?? 0)) * 1.15} activeId={categories[selected]} onActiveChange={(category) => {
              const index = categories.findIndex((value) => value === category)
              if (index < 0) return
              if (index !== selected) haptics.select()
              setPicked(index)
            }} formatValue={(value) => Math.round(value).toLocaleString()} label="Steps for the last seven days">
              <BarChartPlot height={184} showGrid showValueAxis={false} showValues barSize={20} referenceValue={goal} />
              <BarChartTooltip className={TOOLTIP_CLS} />
            </BarChart>
          </div>
          <p aria-live="polite" className="mt-3 text-caption-2-regular text-text-secondary">{selectedDay}: {selectedSteps === null ? 'no reading' : `${selectedSteps.toLocaleString()} steps`}</p>
          <p className="mt-1 text-caption-2-regular text-text-secondary">Dashed line: goal {goal.toLocaleString()} steps. Gaps mean no reading.</p>
        </Card>
      )}
      {histories.map((trend) => {
        const valid = trend.values.filter((v): v is number => v !== null)
        const trendAvg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null
        const fmt = (value: number) => trend.id === 'breathing' ? value.toFixed(1) : String(Math.round(value))
        return (
          <Card key={trend.id} className="health-reference-card gap-0 rounded-3xl border border-border-button-default p-4">
            <Button variant="ghost" onClick={() => setTab('heart')} className="mb-3 min-h-11 w-full justify-between gap-2 px-0 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
              <span className="flex items-center gap-2 text-start text-body-2-semibold text-text-primary"><trend.icon aria-hidden="true" className="size-4 shrink-0" /><span>{trend.title} <span className="text-caption-1-regular text-text-secondary">({trend.unit})</span></span></span>
              <span className="flex items-center gap-1.5">
                {trendAvg !== null && (
                  <span className="tabular-nums rounded-full bg-background-secondary-default px-2.5 py-0.5 text-[10.5px] font-bold text-text-primary">
                    {fmt(trendAvg)} {trend.unit} avg
                  </span>
                )}
                <RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />
              </span>
            </Button>
            <div data-no-pager className="touch-pan-y">
              <BarChart
                categories={(trends?.days.slice(-7) ?? []).map((day) => dateLabel(new Date(`${day}T12:00:00`)))}
                series={[{ id: trend.id, name: `${trend.title} (${trend.unit})`, color: trend.color, values: trend.values }]}
                formatValue={fmt}
                label={`Last seven days: ${trend.title} (${trend.unit})`}
              >
                <BarChartPlot height={172} showGrid showValueAxis={false} showValues barSize={20} />
                <BarChartTooltip className={TOOLTIP_CLS} />
              </BarChart>
            </div>
            <p className="mt-3 text-caption-2-regular text-text-secondary">Daily readings from your health history. Gaps mean no reading.</p>
          </Card>
        )
      })}
      {stepsOpen && <MonitorPages kind="steps" data={data} onClose={() => setStepsOpen(false)} />}
    </section>
  )
}
