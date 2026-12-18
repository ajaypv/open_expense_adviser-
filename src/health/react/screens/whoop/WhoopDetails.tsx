import { useId, useLayoutEffect, useRef, useState, ViewTransition, type CSSProperties } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { RiArrowLeftSLine, RiArrowRightLine, RiArrowRightSLine, RiCheckLine, RiHeartLine, RiInformationLine, RiLungsLine, RiMoonLine, RiRidingLine, RiRunLine, RiSettings3Line, RiShieldCheckLine, RiWindyLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { BarChart, BarChartPlot, BarChartTooltip } from '@/components/charts/bar-chart'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { useBackClose } from '@/ui/backStack'
import { HCard, HSheet } from '../../ui'
import type { WhoopMockDay } from './mockData'
import { ReferenceGauge } from '../../kit/ReferenceGauge'
import { clockDuration, referenceStress, referenceWeek, stressZones, type DetailView } from './videoData'
import { whoopScrollContainer } from './SleepFlow'

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const card = 'rounded-3xl border border-border-button-default bg-background-primary-default'
type ContributorRow = { title: string; value: string; comparison: string; Icon: typeof RiHeartLine; values?: number[]; unit?: string }

export default function WhoopDetails({ view, day, days, today, dayLabel, style, onBack, onDayChange, hasPrevious, hasNext, replay }: {
  view: DetailView; day: WhoopMockDay; days: readonly WhoopMockDay[]; today: Date; dayLabel: string; style: CSSProperties
  onBack: () => void; onDayChange: (offset: number) => void; hasPrevious: boolean; hasNext: boolean; replay: boolean
}) {
  const root = useRef<HTMLDivElement>(null)
  const [sheet, setSheet] = useState<{ title: string; description: string; values?: number[]; unit?: string } | null>(null)
  const [showEducation, setShowEducation] = useState(true)
  const reduce = useReducedMotion()
  const spectrum = useId()
  useBackClose(true, onBack)
  useLayoutEffect(() => {
    if (!root.current) return
    whoopScrollContainer(root.current).scrollTop = 0
    root.current.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }, [])
  const week = referenceWeek(day, days, today)
  const stress = referenceStress(day)
  const mainSleepWindow = stress.sleepWindows.reduce((longest, window) => window.end - window.start > longest.end - longest.start ? window : longest)
  const timelineEnd = (stress.samples.length - 1) * 15
  const isStress = view === 'stress'
  const title = isStress ? 'Stress monitor' : dayLabel
  const value = isStress ? day.stress.value : day.scores[view]
  const color = isStress || view === 'recovery' ? 'var(--h-activity)' : 'var(--h-water)'
  const previous = days.find((item) => item.daysAgo === day.daysAgo + 1)
  const stepRow: ContributorRow = { title: 'Steps', value: number.format(day.metrics.steps), comparison: previous ? number.format(previous.metrics.steps) : '8,000 sample goal', Icon: RiRunLine }
  const rows: ContributorRow[] = view === 'strain' ? [
    stepRow,
    { title: 'Total energy', value: `${day.metrics.calories} kcal`, comparison: previous ? `${previous.metrics.calories} kcal` : 'No previous sample', Icon: RiHeartLine, values: undefined },
  ] : [
    stepRow,
    { title: 'Heart rate variability', value: `${day.metrics.hrv}`, comparison: previous ? `${previous.metrics.hrv} ms` : 'Previous sample unavailable', Icon: RiHeartLine, values: week.map((item) => item.hrv), unit: 'ms' },
    { title: 'Respiratory rate', value: `${day.metrics.respiratoryRate}`, comparison: previous ? `${previous.metrics.respiratoryRate} br/min` : 'Previous sample unavailable', Icon: RiLungsLine, values: week.map((item) => item.respiratory), unit: 'br/min' },
    { title: 'Resting heart rate', value: `${day.metrics.restingHeartRate}`, comparison: previous ? `${previous.metrics.restingHeartRate} bpm` : 'Previous sample unavailable', Icon: RiHeartLine, values: undefined },
    { title: 'Sleep duration', value: clockDuration(day.sleep.session.asleepMinutes), comparison: previous ? clockDuration(previous.sleep.session.asleepMinutes) : 'No previous sample', Icon: RiShieldCheckLine },
  ]

  function showInfo(title: string, description: string) { setSheet({ title, description }) }

  return (
    <ViewTransition default="none" enter={{ 'whoop-forward': 'whoop-reveal', 'whoop-lateral': 'whoop-reveal', default: 'none' }}
      exit={{ 'whoop-back': 'whoop-back', 'whoop-lateral': 'whoop-still', default: 'none' }}>
      <div ref={root} style={style} className="whoop-detail ai-scope flex flex-col gap-5 pb-28">
        <header className="flex items-center justify-between gap-2">
          <Button size="icon" variant="ghost" aria-label="Back to WHOOP Home" onClick={onBack} className="size-11 text-text-primary"><RiArrowLeftSLine className="size-5 rtl:rotate-180" /></Button>
          <h1 tabIndex={-1} className="text-body-semibold text-text-primary outline-none">{title}</h1>
          <Button size="icon" variant="ghost" aria-label={isStress ? 'Mock stress settings' : 'About this mock score'} onClick={() => showInfo(isStress ? 'Stress monitor settings' : 'About this mock score', 'This offline preview uses fictional fixtures only. Scores and comparison ranges are not medical assessments. No WHOOP account, sensor or notification settings are changed.')} className="size-11 text-text-primary">
            {isStress ? <RiSettings3Line className="size-5" /> : <RiInformationLine className="size-5" />}
          </Button>
        </header>
        {isStress && <div className="flex items-center justify-center gap-1" role="group" aria-label="Detail sample day">
          <Button size="icon" variant="ghost" aria-label="Previous detail day" disabled={!hasPrevious} onClick={() => onDayChange(1)} className="size-11 text-text-secondary"><RiArrowLeftSLine className="size-4 rtl:rotate-180" /></Button>
          <span className="text-caption-1-medium text-text-secondary">{dayLabel} / mock</span>
          <Button size="icon" variant="ghost" aria-label="Next detail day" disabled={!hasNext} onClick={() => onDayChange(-1)} className="size-11 text-text-secondary"><RiArrowRightSLine className="size-4 rtl:rotate-180" /></Button>
        </div>}
        <div className="py-2">
          <ReferenceGauge value={value} max={isStress ? 3 : view === 'strain' ? 21 : 100} color={color} label={isStress ? day.stress.label : view === 'recovery' ? 'Recovery' : 'Strain'} stress={isStress} replay={replay} />
        </div>
        {isStress ? <>
          <div className="whoop-stress-chart relative">
            <svg aria-hidden="true" className="absolute size-0"><defs><linearGradient id={spectrum} x1="0" x2="0" y1="1" y2="0"><stop stopColor="var(--whoop-medium)" /><stop offset="0.5" stopColor="var(--h-activity)" /><stop offset="1" stopColor="var(--h-sleep)" /></linearGradient></defs></svg>
            <div aria-hidden="true" className="whoop-stress-events pointer-events-none text-text-primary">
              <RiMoonLine className="size-5" style={{ left: `${(mainSleepWindow.start + mainSleepWindow.end) / 2 / timelineEnd * 100}%` }} />
              {stress.activityWindows.map((activity) => {
                const Icon = activity.title === 'Cycling' ? RiRidingLine : RiRunLine
                const midpoint = (activity.startMinute + (activity.endMinute < activity.startMinute ? activity.endMinute + 1440 : activity.endMinute)) / 2 % 1440
                return <Icon key={activity.id} className="size-5" style={{ left: `${Math.min(midpoint, timelineEnd) / timelineEnd * 100}%` }} />
              })}
            </div>
            <div aria-hidden="true" className="whoop-stress-bands pointer-events-none absolute">{stress.sleepWindows.map((window) => <span key={window.start} className="absolute inset-y-0" style={{ left: `${Math.min(window.start, timelineEnd) / timelineEnd * 100}%`, width: `${(Math.min(window.end, timelineEnd) - Math.min(window.start, timelineEnd)) / timelineEnd * 100}%` }} />)}</div>
            <LineChart categories={stress.samples.map((sample) => sample.label)} series={[{ id: 'stress', name: 'Fictional stress', color: `url(#${spectrum})`, values: stress.samples.map((sample) => sample.value) }]} domain={[0, 3]} curve="linear" formatValue={(n) => n.toFixed(1)} label="Illustrative full-day stress, 15-minute samples">
              <LineChartPlot height={192} strokeWidth={1.5} showGrid={false} fadeEdges={false} /><LineChartTooltip />
            </LineChart>
          </div>
          <HCard className="whoop-insight rounded-3xl border border-border-button-default bg-background-primary-default">
            <p className="text-body-2-regular text-text-primary">{Math.round(stress.groups[0].minutes[0] / 1440 * 100)}% of this fictional day is in the low stress zone. Explore how the sample varies during sleep and activities.</p>
            <Button variant="ghost" onClick={() => showInfo('Mock stress insights', 'These illustrative 15-minute samples are generated locally. Low is below 1, Medium is 1 to below 2, and High is 2 to 3 in this prototype. The chart and time totals share the same samples; they are not WHOOP measurements or scoring rules.')} className="mt-2 min-h-11 gap-2 px-0 text-text-primary"><span className="text-caption-1-semibold">Explore insights</span><RiArrowRightLine className="size-4 rtl:rotate-180" /></Button>
          </HCard>
          {stress.groups.map((group) => <HCard key={group.id} className={card}>
            <div className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 text-body-2-semibold text-text-primary">{group.id === 'sleep' ? <RiMoonLine className="size-4" /> : <RiWindyLine className="size-4" />}{group.title}</h2>
              <p className="text-caption-1-regular text-text-secondary">{dayLabel} vs. fictional comparison day</p>
              <BarChart categories={['Sample', 'Comparison']} series={stressZones.map((zone, index) => ({ id: zone.id, name: zone.label, color: zone.color, values: [group.minutes[index], group.typical[index]] }))} orientation="horizontal" layout="stacked" formatValue={clockDuration} formatTick={() => ''} label={`Mock ${group.title} stress comparison`}>
                <BarChartPlot height={30} labelWidth={0} barSize={7} showGrid={false} showValueAxis={false} /><BarChartTooltip />
              </BarChart>
              <dl className="grid grid-cols-3 gap-3">
                {stressZones.map((zone, index) => <div key={zone.id} className="flex flex-col gap-1"><dd className="text-headline-semibold tabular-nums text-text-primary">{clockDuration(group.minutes[index])}</dd><dt className="flex items-center gap-1 text-caption-1-regular text-text-secondary"><span aria-hidden="true" className="size-2 rounded-sm" style={{ background: zone.color }} />{zone.label}</dt></div>)}
              </dl>
              <p className="text-body-2-regular text-text-secondary">{group.description}</p>
              <Button variant="ghost" onClick={() => setSheet({ title: `${group.title} sample trend`, description: 'Illustrative stress readings; sample times are distributed across the day.', values: group.samples.map((sample) => sample.value), unit: '/ 3' })} className="min-h-11 justify-start gap-2 px-0 text-text-primary"><span className="text-caption-1-semibold">See trends</span><RiArrowRightLine className="size-4 rtl:rotate-180" /></Button>
            </div>
          </HCard>)}
          <section aria-label="Sessions" className="flex flex-col gap-3">
            <h2 className="text-body-semibold text-text-primary">Sessions</h2>
            <div className="grid grid-cols-2 gap-3">
              {['Increase relaxation', 'Increase alertness'].map((session, index) => <Button key={session} variant="secondary" onClick={() => showInfo(session, 'Guided breathing session preview. The reference video only shows the session card; guided audio and session playback are not included in this offline prototype.')} className="whoop-session-art relative h-52 flex-col items-start justify-end overflow-hidden rounded-3xl border-border-button-default p-4 text-start text-text-primary" data-scene={index}>
                <RiWindyLine aria-hidden="true" className="relative size-6" /><span className="relative whitespace-normal text-headline-semibold">{session}</span><span className="relative text-caption-1-regular text-text-secondary">Guided breathing</span>
              </Button>)}
            </div>
          </section>
          <section aria-label="How it works" className="flex flex-col gap-3">
            <div className="flex items-center justify-between"><h2 className="text-body-semibold text-text-primary">How it works</h2><Button variant="ghost" onClick={() => setShowEducation((shown) => !shown)} aria-expanded={showEducation} className="min-h-11 px-2 text-text-secondary"><span className="text-caption-1-medium">{showEducation ? 'Hide' : 'Show'}</span></Button></div>
            {showEducation && <HCard className={card}><h3 className="mb-2 text-headline-semibold text-text-primary">What is stress?</h3><p className="text-body-2-regular text-text-secondary">This screen demonstrates how fictional stress readings change across a day. It does not infer emotions, diagnose conditions or recommend treatment.</p></HCard>}
          </section>
        </> : <>
          <motion.section aria-label="Sample score contributors" className="flex flex-col gap-2" initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.4, delay: reduce ? 0 : 0.35 }}>
            {rows.map(({ title, value, comparison, Icon, values, unit }) => <Button key={title} variant="secondary" onClick={() => setSheet({ title, description: 'Fictional reading with the previous sample beneath it. The comparison is not a personal baseline or a clinical range.', values, unit })} className="h-auto min-h-16 w-full justify-start gap-3 rounded-3xl border-border-button-default bg-background-primary-default p-3 text-start text-text-primary">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-background-secondary-default"><Icon className="size-5" /></span><span className="flex flex-1 flex-col"><span className="text-headline-semibold tabular-nums">{value}</span><span className="text-caption-1-regular text-text-secondary">{comparison}</span></span><span className="sr-only">{title}</span><RiArrowRightSLine className="size-5 shrink-0 rtl:rotate-180" />
            </Button>)}
          </motion.section>
          <section aria-label="Weekly trends" className="mt-3 flex flex-col gap-4">
            <h2 className="text-body-semibold text-text-primary">Weekly trends</h2>
            <HCard className={card}>
              <Button variant="ghost" aria-label={`Open ${view} weekly trend`} onClick={() => setSheet({ title: view === 'recovery' ? 'Recovery' : 'Strain', description: 'Seven fictional daily scores. These values are not personal measurements.', values: week.map((item) => view === 'recovery' ? item.recovery : item.strain), unit: view === 'recovery' ? '%' : '/ 21' })} className="mb-4 min-h-11 w-full justify-between px-0 text-text-primary"><h3 className="text-body-2-medium">{view === 'recovery' ? 'Recovery' : 'Strain'}</h3><RiArrowRightSLine className="size-4 rtl:rotate-180" /></Button>
              <BarChart categories={week.map((item) => item.label.replace(' ', '\n'))} series={view === 'recovery' ? [
                { id: 'lower', name: 'Below 67%', color: 'var(--h-sleep)', values: week.map((item) => item.recovery < 67 ? item.recovery : null) },
                { id: 'higher', name: '67% and above', color: 'var(--h-activity)', values: week.map((item) => item.recovery >= 67 ? item.recovery : null) },
              ] : [{ id: 'strain', name: 'Day strain', color, values: week.map((item) => item.strain) }]} layout="stacked" max={view === 'recovery' ? 100 : 21} formatValue={(n) => `${number.format(n)}${view === 'recovery' ? '%' : ''}`} label={`Mock weekly ${view}`}>
                <BarChartPlot height={190} showGrid={false} showValueAxis={false} showValues barSize={5} /><BarChartTooltip />
              </BarChart>
            </HCard>
            {(view === 'recovery' ? [
              { title: 'Heart rate variability', values: week.map((item) => item.hrv), unit: 'ms' },
              { title: 'Respiratory rate', values: week.map((item) => item.respiratory), unit: 'br/min' },
              { title: 'Sleep performance', values: week.map((item) => item.sleep), unit: '%' },
            ] : [{ title: 'Day strain', values: week.map((item) => item.strain), unit: '/ 21' }]).map((trend) => <HCard key={trend.title} className={card}>
              <Button variant="ghost" aria-label={`Open ${trend.title} trend`} onClick={() => setSheet({ title: trend.title, description: 'Seven fictional daily readings, not a personal baseline or clinical range.', values: trend.values, unit: trend.unit })} className="mb-4 min-h-11 w-full justify-between gap-2 px-0 text-text-primary"><h3 className="text-start text-body-2-medium">{trend.title} <span className="text-caption-1-regular text-text-secondary">({trend.unit})</span></h3><RiArrowRightSLine className="size-4 shrink-0 rtl:rotate-180" /></Button>
              {trend.unit === '%' ? <BarChart categories={week.map((item) => item.label.replace(' ', '\n'))} series={[{ id: 'sleep', name: trend.title, color: 'var(--h-sleep)', values: trend.values }]} max={100} formatValue={(n) => `${number.format(n)}%`} label="Mock weekly Sleep performance"><BarChartPlot height={190} showGrid={false} showValueAxis={false} showValues barSize={5} /><BarChartTooltip /></BarChart> :
              <LineChart categories={week.map((item) => item.label.replace(' ', '\n'))} series={[{ id: 'trend', name: `${trend.title} (${trend.unit})`, color: 'var(--h-activity)', values: trend.values }]} variant="area" curve="linear" domain={[Math.max(0, Math.min(...trend.values) * 0.85), Math.max(...trend.values) * 1.1]} formatValue={(n) => number.format(n)} label={`Mock weekly ${trend.title} (${trend.unit})`}>
                <LineChartPlot height={170} showGrid={false} showValueAxis={false} showPointValues fadeEdges={false} /><LineChartTooltip />
              </LineChart>}
            </HCard>)}
          </section>
        </>}
        <p className="text-caption-1-regular text-text-secondary"><RiCheckLine aria-hidden="true" className="me-1 inline size-3" />Offline mock / video-inspired prototype. All values and comparison history are fictional.</p>
        <HSheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet?.title ?? 'Mock detail'}>
          {sheet && <div className="flex flex-col gap-4"><p className="text-body-2-regular text-text-secondary">{sheet.description}</p>{sheet.values && <LineChart categories={sheet.values.map((_, index) => `${index + 1}`)} series={[{ id: 'detail', name: sheet.title, color: 'var(--h-activity)', values: sheet.values }]} formatValue={(n) => `${number.format(n)} ${sheet.unit ?? ''}`} label={`Mock ${sheet.title}`}><LineChartPlot height={192} /><LineChartTooltip /></LineChart>}</div>}
        </HSheet>
      </div>
    </ViewTransition>
  )
}
