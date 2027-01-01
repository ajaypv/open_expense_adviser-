import { useId, useLayoutEffect, useRef, useState } from 'react'
import { MotionConfig, motion, useReducedMotion } from 'motion/react'
import { RiArrowLeftSLine, RiArrowRightLine, RiArrowRightSLine, RiCheckLine, RiHeartPulseLine, RiInformationLine, RiLungsLine, RiMoonLine, RiPulseLine, RiShieldCheckLine, RiTempHotLine, RiWindyLine } from '@remixicon/react'
import { BarChart, BarChartPlot, BarChartTooltip } from '@/components/charts/bar-chart'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'
import { Button } from '@/components/motion/button/base'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/ui/Dialog'
import { useBackClose } from '@/ui/backStack'
import { dayKey, startOfDay, time } from '../../../core/util'
import type { AppData } from '../../../data/health'
import { LEVELS, levelOf, type StressHour } from '../../../data/stress'
import { fmtVital, STATUS_TEXT, vitals, type Vital, type VitalId } from '../../../data/vitals'
import { useHealthUi } from '../../HealthUi'
import { VitalRangeBar } from '../../kit/HealthMonitorCard'
import { ReferenceGauge } from '../../kit/ReferenceGauge'
import { HSheet } from '../../ui'
import { HeartRateMonitor } from './HeartRateMonitor'
import { StepsMonitor } from './StepsMonitor'
import { StressTimelineChart } from './StressTimelineChart'

export type MonitorKind = 'stress' | 'health' | 'heart' | 'steps'
type Explanation = { title: string; description: string; history?: boolean }
const CARD = 'health-reference-card gap-3 rounded-3xl border border-border-button-default p-4'
const stressColors = ['var(--health-strain)', 'var(--health-recovery)', 'var(--health-sleep)', 'var(--danger)']
const integer = (value: number) => String(Math.round(value))
const metrics: { id: VitalId; title: string; Icon: typeof RiPulseLine }[] = [
  { id: 'resting', title: 'Resting heart rate', Icon: RiHeartPulseLine },
  { id: 'hrv', title: 'Heart rate variability', Icon: RiPulseLine },
  { id: 'breathing', title: 'Breathing rate', Icon: RiLungsLine },
  { id: 'spo2', title: 'Blood oxygen', Icon: RiShieldCheckLine },
]
const usualRange = (vital: Vital) => vital.range
  ? `Usual ${fmtVital(vital.range.lo, vital.digits)} - ${fmtVital(vital.range.hi, vital.digits)} ${vital.unit}`
  : `${vital.left} more ${vital.left === 1 ? 'day' : 'days'} of readings to learn your range`
const vitalColor = (vital: Vital) => vital.status === null ? 'var(--ink-2)' : vital.status === 'within' ? 'var(--health-recovery)' : 'var(--health-sleep)'

function VitalHistory({ vital, data }: { vital: Vital; data: AppData }) {
  const days = data.insights?.trends.days.slice(-vital.series.length) ?? []
  const latestDay = days.reduce((last, day, index) => vital.series[index] !== null ? day : last, '')
  return (
    <>
      <Card className={CARD}>
        <p className="text-caption-1-medium text-text-secondary">Latest recorded daily value{latestDay ? ` / ${latestDay}` : ''}</p>
        <p className="text-display-2-bold text-text-primary">{fmtVital(vital.value, vital.digits)} <span className="text-headline-medium text-text-secondary">{vital.unit}</span></p>
        <p className="text-body-2-medium" style={{ color: vitalColor(vital) }}>{vital.status ? STATUS_TEXT[vital.status] : 'Calibrating'}</p>
        <VitalRangeBar v={vital} color={vitalColor(vital)} />
        <p className="text-caption-1-regular text-text-secondary">{usualRange(vital)}</p>
      </Card>
      <Card className={CARD}>
        <h2 className="text-body-semibold text-text-primary">Recorded history</h2>
        <LineChart categories={days} series={[{ id: vital.id, name: `${vital.label} (${vital.unit})`, color: vitalColor(vital), values: vital.series }]} curve="linear" formatValue={(value) => `${fmtVital(value, vital.digits)} ${vital.unit}`} label={`${vital.label}, recorded daily history`}>
          <LineChartPlot height={210} showGrid={false} fadeEdges={false} /><LineChartTooltip />
        </LineChart>
        <p className="text-caption-1-regular text-text-secondary">Missing days remain gaps. Each point is a daily value, not a continuous sensor reading.</p>
      </Card>
      <Card className={CARD}>
        <h2 className="text-body-semibold text-text-primary">Your personal range</h2>
        <p className="text-body-2-regular text-text-secondary">The shaded band shows your usual range from earlier recorded days. The dot shows your latest daily value. A value outside this band is a change from your own history, not a diagnosis.</p>
        <p className="text-caption-1-regular text-text-secondary">Daily readings can differ from the latest individual sensor sample. This app does not reproduce WHOOP&apos;s baseline or scoring algorithm.</p>
      </Card>
    </>
  )
}

function VitalsOverview({ signals, onSelect, onExplain }: { signals: Vital[]; onSelect: (id: VitalId) => void; onExplain: (explanation: Explanation) => void }) {
  const reduce = useReducedMotion()
  const compared = signals.filter((vital) => vital.range)
  const within = compared.filter((vital) => vital.status === 'within').length
  const outside = compared.length - within
  const remaining = signals.length - compared.length
  const headline = !signals.length ? 'No readings yet' : !compared.length ? 'Calibrating' : outside ? `${outside} outside your range` : 'Within your range'
  const StatusIcon = outside ? RiInformationLine : RiShieldCheckLine
  return (
    <>
      <section aria-label="Health monitor status" className="flex flex-col items-center gap-3 py-5 text-center">
        <motion.span initial={reduce ? false : { opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: reduce ? 0 : 0.55 }} className="grid size-24 place-items-center rounded-full bg-background-secondary-default" style={{ color: outside ? 'var(--health-sleep)' : compared.length ? 'var(--health-recovery)' : 'var(--ink-2)' }}><StatusIcon aria-hidden="true" className="size-12" /></motion.span>
        <h2 className="text-title-2-semibold text-text-primary">{headline}</h2>
        <p className="max-w-sm text-body-2-regular text-text-secondary">{compared.length ? `${within} of ${compared.length} compared metrics in your usual range.${remaining ? ` ${remaining} still calibrating.` : ''}` : signals.length ? 'Learning your usual values from your recorded days.' : 'Connect a health source to see your key daily vitals.'}</p>
      </section>
      <section aria-label="Key health metrics" className="flex flex-col gap-3">
        {metrics.map(({ id, title, Icon }) => {
          const vital = signals.find((item) => item.id === id)
          return <Card key={id} className={CARD}>
            <Button data-monitor-focus={id} variant="ghost" disabled={!vital} onClick={() => onSelect(id)} className="h-auto min-h-16 w-full justify-start gap-3 whitespace-normal rounded-xl px-0 py-0 text-start hover:bg-background-secondary-default">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-background-secondary-default"><Icon aria-hidden="true" className="size-5" /></span>
              <span className="flex min-w-0 flex-1 flex-col gap-1"><span className="text-body-2-medium text-text-primary">{title}</span><span className="text-caption-1-regular" style={{ color: vital ? vitalColor(vital) : 'var(--ink-2)' }}>{vital?.status ? STATUS_TEXT[vital.status] : vital ? 'Calibrating' : 'Not recorded'}</span></span>
              <span className="shrink-0 text-end"><span className="block text-title-3-semibold text-text-primary">{vital ? fmtVital(vital.value, vital.digits) : '--'}</span><span className="text-caption-1-regular text-text-secondary">{vital?.unit}</span></span>
              {vital && <RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />}
            </Button>
            {vital && <><VitalRangeBar v={vital} color={vitalColor(vital)} /><p className="text-caption-1-regular text-text-secondary">{usualRange(vital)}</p></>}
          </Card>
        })}
        <Button variant="secondary" onClick={() => onExplain({ title: 'Skin temperature', description: 'Skin temperature trends are not available in this monitor. Body temperature and basal body temperature are different measurements and are not substituted for skin temperature.' })} className="health-reference-card h-auto min-h-20 justify-start gap-3 whitespace-normal rounded-3xl border-border-button-default p-4 text-start">
          <RiTempHotLine aria-hidden="true" className="size-5 shrink-0" /><span className="min-w-0 flex-1"><span className="block text-body-2-medium text-text-primary">Skin temperature</span><span className="text-caption-1-regular text-text-secondary">Not available in this monitor</span></span><RiInformationLine aria-hidden="true" className="size-4 shrink-0" />
        </Button>
      </section>
      <Card className={CARD}>
        <h2 className="flex items-center gap-2 text-body-semibold text-text-primary"><RiCheckLine aria-hidden="true" className="size-5" />Know your usual</h2>
        <p className="text-body-2-regular text-text-secondary">These are your latest recorded daily values, compared with your own previous readings. No reading is replaced by a sample value. A personal range needs about a week of recorded days.</p>
      </Card>
    </>
  )
}

function StressMonitor({ data, onExplain, onBreathe }: { data: AppData; onExplain: (explanation: Explanation) => void; onBreathe: () => void }) {
  const [day, setDay] = useState(() => dayKey(data.now))
  const [education, setEducation] = useState(true)
  const stress = data.stress
  const availableDays = [...new Set([dayKey(data.now), ...(stress?.hours.map((hour) => dayKey(hour.start)) ?? [])])].sort()
  const selected = availableDays.indexOf(day)
  const from = startOfDay(new Date(`${day}T12:00:00`))
  const to = new Date(from)
  to.setDate(to.getDate() + 1)
  const end = to.getTime()
  const hours = (stress?.hours ?? []).filter((hour) => dayKey(hour.start) === day && new Date(hour.start).getTime() <= data.now.getTime()).sort((a, b) => a.start.localeCompare(b.start))
  const baseline = stress?.baseline ?? 60
  // Estimate 0-100 stress for every logged HR hour so active/early days still show full curves instead of 1 lonely dot
  const estScoreOf = (hour: StressHour): number => {
    if (hour.score !== null) return hour.score
    const ratio = (hour.hr - baseline) / Math.max(30, baseline)
    return Math.round(Math.max(0, Math.min(100, ratio * 110 + 18)))
  }
  const scored = hours.filter((hour): hour is StressHour & { score: number } => hour.score !== null)
  const chartHours = hours.map((hour) => ({ hour, value: estScoreOf(hour), derived: hour.score === null }))
  const latestEntry = chartHours[chartHours.length - 1]
  const latest = scored[scored.length - 1]
  const displayScore = latest?.score ?? latestEntry?.value ?? null
  const displayTime = latest?.start ?? latestEntry?.hour.start
  const average = chartHours.length ? Math.round(chartHours.reduce((sum, item) => sum + item.value, 0) / chartHours.length) : null
  const peak = chartHours.length ? chartHours.reduce((best, item) => (item.value > best.value ? item : best)) : null
  const lowest = chartHours.length ? chartHours.reduce((best, item) => (item.value < best.value ? item : best)) : null
  const counts = LEVELS.map((_, level) => chartHours.filter((item) => levelOf(item.value) === level).length)
  const date = from.toLocaleDateString([], { weekday: 'short', month: 'long', day: 'numeric' })
  return (
    <>
      <div role="group" aria-label="Stress day" className="flex items-center justify-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Previous stress day" disabled={selected <= 0} onClick={() => setDay(availableDays[selected - 1])} className="size-11"><RiArrowLeftSLine aria-hidden="true" className="size-5 rtl:rotate-180" /></Button>
        <span aria-live="polite" className="text-caption-1-medium text-text-secondary">{date}</span>
        <Button variant="ghost" size="icon" aria-label="Next stress day" disabled={selected < 0 || selected >= availableDays.length - 1} onClick={() => setDay(availableDays[selected + 1])} className="size-11"><RiArrowRightSLine aria-hidden="true" className="size-5 rtl:rotate-180" /></Button>
      </div>
      <section aria-label="Latest stress estimate" className="flex flex-col items-center gap-2">
        <ReferenceGauge value={displayScore ?? 0} max={100} color="var(--health-recovery)" label={displayScore !== null ? LEVELS[levelOf(displayScore)] : 'No reading'} stress missing={displayScore === null} formatValue={integer} />
        <p className="text-caption-1-regular text-text-secondary">
          Local estimate / 100{displayTime ? ` · as of ${time(displayTime)}` : ''} · {chartHours.length} logged {chartHours.length === 1 ? 'hr' : 'hrs'}
        </p>
      </section>
      {chartHours.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          <Card className="health-reference-card gap-0.5 rounded-2xl border border-border-button-default px-3 py-2.5 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">Max</span>
            <span className="tabular-nums text-title-3-semibold text-text-primary">{peak ? peak.value : '--'}</span>
            <span className="text-[10px] text-text-secondary">{peak ? time(peak.hour.start) : ''}</span>
          </Card>
          <Card className="health-reference-card gap-0.5 rounded-2xl border border-border-button-default px-3 py-2.5 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">Avg</span>
            <span className="tabular-nums text-title-3-semibold text-text-primary">{average ?? '--'}</span>
            <span className="text-[10px] text-text-secondary">{average !== null ? LEVELS[levelOf(average)] : ''}</span>
          </Card>
          <Card className="health-reference-card gap-0.5 rounded-2xl border border-border-button-default px-3 py-2.5 text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">Min</span>
            <span className="tabular-nums text-title-3-semibold text-text-primary">{lowest ? lowest.value : '--'}</span>
            <span className="text-[10px] text-text-secondary">{lowest ? time(lowest.hour.start) : ''}</span>
          </Card>
        </div>
      )}
      <section aria-label="Stress timeline" className="relative flex flex-col gap-2">
        <h2 className="sr-only">Hourly stress</h2>
        <Card className={CARD}>
          <StressTimelineChart data={data} endMs={day === dayKey(data.now) ? data.now.getTime() : end} />
        </Card>
        <p className="text-caption-2-regular text-text-secondary">Rolling 24-hour curve on a 0.0–3.0 scale ({chartHours.length} logged hrs today; {scored.length} resting scored). Teal band marks sleep; icons mark workouts.</p>
      </section>
      <Card className={CARD}>
        <p className="text-body-2-medium text-text-primary">{average !== null ? `Your average across ${chartHours.length} logged hours is ${average}/100 (${LEVELS[levelOf(average)].toLowerCase()}).` : 'More logged heart-rate readings are needed before a daily insight is available.'}</p>
        <Button variant="ghost" onClick={() => onExplain({ title: 'Stress insights', description: stress ? `This app compares hourly heart rate with your ${stress.baselineFrom === 'resting' ? 'resting heart rate' : 'lowest recorded hours'} baseline of ${stress.baseline} bpm. Awake resting hours use the direct score; active or skipped hours show an HR-based estimate so you can inspect every logged reading.` : 'No resting heart-rate baseline is available yet. Connect a health source and record a few awake, calm hours.' })} className="h-auto min-h-11 justify-start gap-2 whitespace-normal px-0"><span className="text-caption-1-semibold">Explore insights</span><RiArrowRightLine aria-hidden="true" className="size-4 rtl:rotate-180" /></Button>
      </Card>
      {chartHours.length > 0 && (
        <Card className={CARD}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-body-semibold text-text-primary">Logged hourly readings</h2>
            <span className="tabular-nums text-caption-2-medium text-text-secondary">{chartHours.length} hrs</span>
          </div>
          <div className="flex flex-col divide-y divide-line">
            {[...chartHours].reverse().map(({ hour, value, derived }) => (
              <div key={hour.start} className="flex items-center justify-between gap-3 py-2 text-caption-1-regular">
                <div className="flex min-w-0 flex-col">
                  <span className="tabular-nums font-semibold text-text-primary">{time(hour.start)}</span>
                  <span className="text-[10.5px] text-text-secondary">
                    {hour.hr} bpm · {derived ? (hour.asleep ? 'Sleep est.' : 'Active est.') : 'Resting'}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[10.5px] font-medium text-text-secondary">{LEVELS[levelOf(value)]}</span>
                  <span className="tabular-nums min-w-8 text-end text-body-2-semibold font-bold" style={{ color: stressColors[levelOf(value)] }}>
                    {value}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card className={CARD}>
        <h2 className="flex items-center gap-2 text-body-semibold text-text-primary"><RiWindyLine aria-hidden="true" className="size-5" />Non-activity stress</h2>
        <p className="text-caption-1-regular text-text-secondary">Hourly buckets by the app&apos;s four stress levels</p>
        {chartHours.length > 0 && <BarChart categories={['Logged hours']} series={LEVELS.map((name, index) => ({ id: name, name, color: stressColors[index], values: [counts[index]] }))} orientation="horizontal" layout="stacked" formatValue={(value) => `${integer(value)} hourly buckets`} label="Stress level distribution">
          <BarChartPlot height={32} labelWidth={0} barSize={8} showGrid={false} showValueAxis={false} /><BarChartTooltip />
        </BarChart>}
        <dl className="grid grid-cols-2 gap-3">{LEVELS.map((name, index) => <div key={name}><dd className="text-headline-semibold text-text-primary">{scored.length ? counts[index] : '--'}</dd><dt className="flex items-center gap-2 text-caption-1-regular text-text-secondary"><i aria-hidden="true" className="size-2 rounded-sm" style={{ background: stressColors[index] }} />{name}</dt></div>)}</dl>
        <p className="text-caption-2-regular text-text-secondary">Counts of scored hourly buckets, not measured minutes in each zone. No previous-day comparison is invented.</p>
        <Button variant="ghost" onClick={() => onExplain({ title: 'Daily stress history', description: 'Recorded daily averages need at least three scored resting hours. Missing days have no estimate.', history: true })} className="min-h-11 justify-start gap-2 px-0"><span className="text-caption-1-semibold">See trends</span><RiArrowRightLine aria-hidden="true" className="size-4 rtl:rotate-180" /></Button>
      </Card>
      <Card className={CARD}>
        <h2 className="flex items-center gap-2 text-body-semibold text-text-primary"><RiMoonLine aria-hidden="true" className="size-5" />Sleep stress</h2>
        <p className="text-headline-semibold text-text-primary">Not available</p>
        <p className="text-body-2-regular text-text-secondary">This estimate intentionally excludes sleeping hours. Your connected source does not supply WHOOP&apos;s sleep-stress score.</p>
      </Card>
      <section aria-label="Sessions" className="flex flex-col gap-3">
        <h2 className="text-body-semibold text-text-primary">Sessions</h2>
        <Button data-monitor-focus="breathing" variant="secondary" onClick={onBreathe} className="health-monitor-breathing relative h-44 flex-col items-start justify-end gap-2 overflow-hidden rounded-3xl border-border-button-default p-5 text-start">
          <RiWindyLine aria-hidden="true" className="relative size-7" /><span className="relative text-headline-semibold text-text-primary">Take a breathing break</span><span className="relative text-caption-1-regular text-text-secondary">Open guided breathing</span>
        </Button>
      </section>
      <section aria-label="How stress works" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3"><h2 className="text-body-semibold text-text-primary">How it works</h2><Button variant="ghost" aria-expanded={education} onClick={() => setEducation((shown) => !shown)} className="min-h-11"><span className="text-caption-1-medium">{education ? 'Hide' : 'Show'}</span></Button></div>
        {education && <Card className={CARD}><h3 className="text-headline-semibold text-text-primary">Body stress, not a feeling</h3><p className="text-body-2-regular text-text-secondary">This is the app&apos;s own 0-100 estimate from heart rate above a personal baseline while awake and still. It is not a diagnosis, a measure of how you feel, or the proprietary 0-3 WHOOP score.</p></Card>}
      </section>
    </>
  )
}

export function MonitorPages({ kind, data, onClose }: { kind: MonitorKind; data: AppData; onClose: () => void }) {
  const { openSheet, sheet, setTab } = useHealthUi()
  const [selected, setSelected] = useState<VitalId | null>(null)
  const [explanation, setExplanation] = useState<Explanation | null>(null)
  const pane = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const position = useRef(0)
  const origin = useRef<VitalId | null>(null)
  const breathingOrigin = useRef(false)
  const titleId = useId()
  const fade = useScrollFade()
  const signals = vitals(data)
  const vital = signals.find((item) => item.id === selected)
  const rootTitle = kind === 'heart' ? 'Heart rate' : kind === 'stress' ? 'Stress monitor' : kind === 'steps' ? 'Steps' : 'Health monitor'
  const title = vital?.label ?? rootTitle
  const closeMetric = () => setSelected(null)
  useBackClose(selected !== null, closeMetric)
  useLayoutEffect(() => {
    if (!pane.current) return
    pane.current.scrollTop = selected ? 0 : position.current
    fade.reset()
    const target = !selected && origin.current ? pane.current.querySelector<HTMLElement>(`[data-monitor-focus="${origin.current}"]`) : null
    ;(target ?? heading.current)?.focus({ preventScroll: true })
  }, [selected, fade.reset])
  useLayoutEffect(() => {
    if (sheet || !breathingOrigin.current) return
    breathingOrigin.current = false
    pane.current?.querySelector<HTMLElement>('[data-monitor-focus="breathing"]')?.focus({ preventScroll: true })
  }, [sheet])
  const selectMetric = (id: VitalId) => {
    position.current = pane.current?.scrollTop ?? 0
    origin.current = id
    setSelected(id)
  }
  const about = () => setExplanation({ title: `About ${rootTitle}`, description: kind === 'steps'
    ? 'Daily step totals and today’s hourly buckets shared by your connected health source. The outline compares the selected day with your current saved step goal; past goals are not stored. Missing days and future hours stay empty. A daily total may use a higher single-source total, so hourly buckets need not add up to it. No distance, calories or walking time is inferred from steps.'
    : kind === 'heart'
    ? 'The latest recorded heart-rate sample, today’s supplied hourly averages and a separate resting-heart-rate history. These are connected Health readings, not a live stream or a WHOOP score. Missing values are never filled with mock measurements.'
    : kind === 'stress'
    ? 'A local, hourly resting-heart-rate estimate on a 0-100 scale. Gaps are not scored as zero. WHOOP-inspired layout only; no WHOOP readings, algorithms or account are used.'
    : 'Your latest available daily vitals against personal ranges learned from prior recorded days. No skin-temperature trend or missing reading is fabricated. This is not a medical assessment.' })
  const historyDays = data.stress?.days ?? []
  const historyByDay = new Map(historyDays.map((day) => [day.date, day.score]))
  const historyDates = Array.from({ length: data.days }, (_, index) => {
    const date = new Date(data.now)
    date.setDate(date.getDate() - (data.days - 1 - index))
    return dayKey(date)
  })
  return (
    <DirectionProvider locale="en-US">
      <MotionConfig reducedMotion="user">
        <Dialog open onClose={onClose} labelledBy={titleId} variant="page" className="health-overview health-pillar health-monitor-page ai-scope">
          <div dir="ltr" className="mx-auto flex h-full w-full max-w-xl flex-col" onKeyDown={(event) => { if (event.key === 'Escape' && selected && !explanation) { event.preventDefault(); closeMetric() } }}>
            <header className="health-pillar-header flex shrink-0 items-center justify-between gap-2 px-4 pb-2">
              <Button variant="ghost" size="icon" aria-label={selected ? `Back to ${rootTitle}` : 'Back to Health Home'} onClick={selected ? closeMetric : onClose} className="size-11 shrink-0"><RiArrowLeftSLine aria-hidden="true" className="size-5 rtl:rotate-180" /></Button>
              <div className="min-w-0 text-center"><h1 id={titleId} ref={heading} tabIndex={-1} className="text-body-semibold text-text-primary outline-none">{title}</h1>{kind === 'health' || selected ? <p className="text-caption-2-regular text-text-secondary">Latest recorded daily readings</p> : kind === 'heart' ? <p className="text-caption-2-regular text-text-secondary">{data.now.toLocaleDateString([], { weekday: 'short', month: 'long', day: 'numeric' })}</p> : null}</div>
              <Button variant="ghost" size="icon" aria-label={`About ${rootTitle}`} onClick={about} className="size-11 shrink-0"><RiInformationLine aria-hidden="true" className="size-5" /></Button>
            </header>
            <div className="relative min-h-0 flex-1">
              <div ref={pane} onScroll={fade.onScroll} tabIndex={0} aria-label={`${title} content`} className="health-pillar-scroll flex h-full flex-col gap-5 overflow-y-auto overscroll-contain px-4 pt-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring">
                <div key={selected ?? kind} data-overview-reveal="true" className="flex flex-col gap-5">
                  {selected ? vital ? <VitalHistory vital={vital} data={data} /> : <p className="text-body-2-regular text-text-secondary">This metric is no longer available. Go back to see the current readings.</p> : kind === 'health'
                    ? <VitalsOverview signals={signals} onSelect={selectMetric} onExplain={setExplanation} />
                    : kind === 'heart' ? <HeartRateMonitor data={data} resting={signals.find((item) => item.id === 'resting')} onResting={() => selectMetric('resting')} onExplain={setExplanation} onOpenHeart={() => { onClose(); setTab('heart') }} />
                    : kind === 'steps' ? <StepsMonitor data={data} />
                    : <StressMonitor data={data} onExplain={setExplanation} onBreathe={() => { breathingOrigin.current = true; openSheet('breathing') }} />}
                </div>
                <p className="text-caption-2-regular text-text-secondary">{kind === 'heart' || kind === 'steps' ? 'Connected Health readings, not a continuous live stream or medical advice.' : 'From your available Health data. Reference-inspired design, not WHOOP device measurements or medical advice.'}</p>
              </div>
              <ScrollFade progress={fade.progress} surfaceClassName="from-background-secondary-default" />
            </div>
          </div>
          <HSheet open={explanation !== null} onClose={() => setExplanation(null)} title={explanation?.title ?? 'About this monitor'}>
            {explanation && <div className="flex flex-col gap-4">
              <p className="text-body-2-regular text-text-secondary">{explanation.description}</p>
              {explanation.history && (historyDays.length ? <LineChart categories={historyDates} series={[{ id: 'stress-days', name: 'Daily resting stress / 100', color: 'var(--health-recovery)', values: historyDates.map((day) => historyByDay.get(day) ?? null) }]} domain={[0, 100]} curve="linear" formatValue={integer} label="Recorded daily stress averages"><LineChartPlot height={200} showGrid={false} fadeEdges={false} /><LineChartTooltip /></LineChart> : <p className="text-body-2-medium text-text-primary">No daily stress estimates are recorded yet.</p>)}
            </div>}
          </HSheet>
        </Dialog>
      </MotionConfig>
    </DirectionProvider>
  )
}
