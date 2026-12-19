import { useState } from 'react'
import { RiArrowLeftSLine, RiArrowRightSLine, RiFlagLine, RiFootprintLine } from '@remixicon/react'
import { BarChart, BarChartPlot, BarChartTooltip } from '@/components/charts/bar-chart'
import { Button } from '@/components/motion/button/base'
import { Card } from '@/components/ui/card'
import { requestRefresh } from '../../../core/events'
import { dayKey, time } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { currentWalking, setStepGoal, stepGoal } from '../../../data/walking'
import { ReferenceGauge } from '../../kit/ReferenceGauge'
import { GoalSheet } from '../../kit/Ring'
import { useVersion } from '../../kit/useVersion'
import { stepsOn } from './homeData'

const CARD = 'health-reference-card gap-3 rounded-3xl border border-border-button-default p-4'
const integer = (value: number) => Math.round(value).toLocaleString()

export function StepsMonitor({ data }: { data: AppData }) {
  useVersion()
  const [day, setDay] = useState(() => dayKey(data.now))
  const [editingGoal, setEditingGoal] = useState(false)
  const [goalError, setGoalError] = useState('')
  const goal = stepGoal()
  const walking = currentWalking()
  const today = dayKey(data.now)
  // Keep six context days so the oldest selectable date still has a seven-day chart.
  const days = Array.from({ length: 36 }, (_, index) => {
    const date = new Date(data.now)
    date.setDate(date.getDate() - (35 - index))
    return { date, key: dayKey(date), steps: stepsOn(data, date, data.now) }
  })
  const available = days.slice(-30).filter((item) => item.steps !== null || item.key === today)
  const selected = available.find((item) => item.key === day) ?? available[available.length - 1]
  const index = available.indexOf(selected)
  const isToday = selected.key === today
  const value = selected.steps
  const end = days.indexOf(selected)
  const week = days.slice(Math.max(0, end - 6), end + 1)
  const recorded = week.filter((item): item is typeof item & { steps: number } => item.steps !== null)
  const average = recorded.length ? Math.round(recorded.reduce((sum, item) => sum + item.steps, 0) / recorded.length) : null
  const onGoal = recorded.filter((item) => item.steps >= goal).length
  const date = selected.date.toLocaleDateString([], { weekday: 'short', month: 'long', day: 'numeric' })
  const hourly = Array.from({ length: 24 }, (_, hour) => isToday && hour <= data.now.getHours() && walking && dayKey(new Date(walking.loadedAt)) === today ? walking.hourly[hour] ?? null : null)
  const hasHourly = hourly.some((steps) => steps !== null && steps > 0)
  const problems = data.problems.filter((problem) => problem.startsWith('Steps:'))
  const categories = week.map((item) => `${item.date.toLocaleDateString([], { weekday: 'short' })}\n${item.date.getDate()}`)
  const saveGoal = (next: number) => {
    setStepGoal(next)
    if (stepGoal() !== Math.round(next)) {
      setGoalError('Your step goal could not be saved. Check that app storage is available and try again.')
      return
    }
    setGoalError('')
    requestRefresh()
  }

  return (
    <>
      <div role="group" aria-label="Steps day" className="flex items-center justify-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Previous steps day" disabled={index <= 0} onClick={() => setDay(available[index - 1].key)} className="size-11 shrink-0"><RiArrowLeftSLine aria-hidden="true" className="size-5 rtl:rotate-180" /></Button>
        <span aria-live="polite" className="text-center text-caption-1-medium text-text-secondary">{date}{isToday ? ' · Today' : ''}</span>
        <Button variant="ghost" size="icon" aria-label="Next steps day" disabled={index >= available.length - 1} onClick={() => setDay(available[index + 1].key)} className="size-11 shrink-0"><RiArrowRightSLine aria-hidden="true" className="size-5 rtl:rotate-180" /></Button>
      </div>
      <section aria-label="Daily step total" className="flex flex-col items-center gap-2 text-center">
        <ReferenceGauge value={value ?? 0} max={goal} color="var(--health-strain)" label="steps" missing={value === null} formatValue={integer} />
        <p aria-live="polite" className="text-body-2-medium text-text-primary">{value === null ? 'No recorded total for this day' : value >= goal ? 'Daily goal reached' : `${integer(goal - value)} steps to your goal`}</p>
        <p className="text-caption-1-regular text-text-secondary">{isToday ? `Today so far · updated ${time(data.now.toISOString())}` : 'Recorded daily total'}</p>
        <Button variant="ghost" onClick={() => setEditingGoal(true)} className="min-h-11 gap-2"><RiFlagLine aria-hidden="true" className="size-4" /><span className="text-caption-1-semibold">Goal {integer(goal)} · Change</span></Button>
        {goalError && <p role="alert" className="text-caption-1-regular" style={{ color: 'var(--danger)' }}>{goalError}</p>}
      </section>
      {problems.length > 0 && <Card className={CARD}><h2 className="text-body-semibold text-text-primary">Steps could not be fully loaded</h2>{problems.map((problem) => <p key={problem} className="text-body-2-regular text-text-secondary">{problem}</p>)}</Card>}
      <Card className={CARD}>
        <h2 className="flex items-center gap-2 text-body-semibold text-text-primary"><RiFootprintLine aria-hidden="true" className="size-5" />Steps through the day</h2>
        {hasHourly ? <>
          <BarChart categories={hourly.map((_, hour) => `${String(hour).padStart(2, '0')}:00`)} series={[{ id: 'hourly-steps', name: 'Steps in this hour', color: 'var(--health-strain)', values: hourly }]} formatValue={(steps) => `${integer(steps)} steps`} label={`Hourly steps, ${selected.key}`}>
            <BarChartPlot height={190} showGrid={false} showValueAxis={false} barSize={5} /><BarChartTooltip />
          </BarChart>
          <p className="text-caption-2-regular text-text-secondary">Hourly buckets for today. Future hours stay empty. Your daily total may come from a different source and need not equal these bars.</p>
        </> : <p className="text-body-2-regular text-text-secondary">{!isToday ? 'Hourly history is only available for today. Your recorded daily total is shown above.' : value === null ? 'No step readings shared yet. Connect a step source and refresh after it syncs.' : 'No hourly breakdown has been shared yet. Your daily total is still shown above.'}</p>}
      </Card>
      <section aria-label="Seven-day step summary" className="grid grid-cols-2 gap-3">
        <Card className={CARD}><p className="text-caption-1-medium text-text-secondary">Daily average</p><p className="text-title-2-semibold text-text-primary tabular-nums">{average === null ? '--' : integer(average)}</p><p className="text-caption-2-regular text-text-secondary">{recorded.length} recorded {recorded.length === 1 ? 'day' : 'days'} in this period</p></Card>
        <Card className={CARD}><p className="text-caption-1-medium text-text-secondary">Days on goal</p><p className="text-title-2-semibold text-text-primary tabular-nums">{recorded.length ? `${onGoal} of ${recorded.length}` : '--'}</p><p className="text-caption-2-regular text-text-secondary">Against your current goal</p></Card>
      </section>
      <Card className={CARD}>
        <h2 className="text-body-semibold text-text-primary">Daily history</h2>
        <p className="text-caption-1-regular text-text-secondary">Seven days ending {selected.date.toLocaleDateString([], { month: 'short', day: 'numeric' })}</p>
        {recorded.length ? <BarChart categories={categories} series={[
          { id: 'below', name: 'Below current goal', color: 'var(--health-strain)', values: week.map((item) => item.steps !== null && item.steps < goal ? item.steps : null) },
          { id: 'reached', name: 'Current goal reached', color: 'var(--health-recovery)', values: week.map((item) => item.steps !== null && item.steps >= goal ? item.steps : null) },
        ]} layout="stacked" max={Math.max(goal, ...week.map((item) => item.steps ?? 0)) * 1.15} formatValue={(steps) => `${integer(steps)} steps`} label={`Daily steps, seven days ending ${selected.key}`}>
          <BarChartPlot height={190} showGrid={false} showValueAxis={false} barSize={8} referenceValue={goal} /><BarChartTooltip />
        </BarChart> : <p className="text-body-2-regular text-text-secondary">No recorded daily totals in this period.</p>}
        <p className="text-caption-2-regular text-text-secondary">Dashed line: your current {integer(goal)}-step goal. Missing days stay empty. Use the day arrows to explore recorded totals.</p>
      </Card>
      {editingGoal && <GoalSheet title="Daily step goal" label="Steps a day" value={goal} min={1000} max={50000} step={500} rangeText="Pick a goal between 1,000 and 50,000 steps." hint="Choose a daily target that works for you. This also updates Home and your other step views." onSave={saveGoal} onClose={() => setEditingGoal(false)} />}
    </>
  )
}
