import { addTransitionType, startTransition, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, ViewTransition } from 'react'
import { MotionConfig, motion, useReducedMotion } from 'motion/react'
import { RiArrowLeftSLine, RiArrowRightLine, RiArrowRightSLine, RiCheckLine, RiFootprintLine, RiHeartPulseLine, RiInformationLine, RiLungsLine, RiMoonLine, RiTimeLine } from '@remixicon/react'
import { BarChart, BarChartPlot, BarChartTooltip } from '@/components/charts/bar-chart'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'
import { Button } from '@/components/motion/button/base'
import { BouncyAccordion } from '@/components/motion/bouncy-accordion'
import { Card } from '@/components/ui/card'
import { pushBackEntry } from '@/ui/backStack'
import { Dialog } from '@/ui/Dialog'
import { dayKey, time } from '../../../core/util'
import type { TabId } from '../../../core/store'
import type { AppData } from '../../../data/health'
import { SLEEP_TARGET, recoveryAdvice, recoveryLabel, sleepLabel } from '../../../data/insights'
import { fmtMinutes } from '../../../data/metrics'
import { STRAIN_WORDS, TYPICAL_REGULARITY, type HrvTrend } from '../../../data/performance'
import { vitals } from '../../../data/vitals'
import { stepGoal } from '../../../data/walking'
import { useHealthUi } from '../../HealthUi'
import { ReferenceGauge } from '../../kit/ReferenceGauge'
import { recoveryScoreColor, sleepScoreColor, strainScoreColor, SLEEP_SCORE_COLORS } from '../../kit/tones'
import { HMeter, HSheet } from '../../ui'
import { Hypnogram } from '../sleep/Hypnogram'
import { SleepHeart } from '../sleep/SleepHeart'
import { stepsOn } from './homeData'

export type DeepKind = 'sleep' | 'recovery' | 'activity'

interface History {
  id: string
  title: string
  unit: string
  days: string[]
  values: (number | null)[]
  color: string
  format: (value: number) => string
  bars?: boolean
  max?: number
  currentOnly?: boolean
}

interface ReadingRow {
  title: string
  value: string
  comparison: string
  description: string
  Icon: typeof RiMoonLine
  history?: History
}

type Panel = { kind: 'overview' } | { kind: 'session' } | { kind: 'trend'; history: History }
const CARD = 'health-reference-card gap-0 rounded-3xl border border-border-button-default p-4'
const integer = (value: number) => Math.round(value).toLocaleString()
const decimal = (value: number) => value.toFixed(1)
const sleepDuration = (value: number) => {
  const minutes = Math.round(value)
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}
const qualities = ['Poor', 'Fair', 'Good'] as const
const qualityColors = [SLEEP_SCORE_COLORS.poor, SLEEP_SCORE_COLORS.fair, SLEEP_SCORE_COLORS.good]
const dateLabel = (day: string) => {
  const date = new Date(`${day}T12:00:00`)
  return `${date.toLocaleDateString([], { weekday: 'short' })}\n${date.getDate()}`
}

/** Seven nights of heart-rate variability: the dot is the week's average, the shaded stretch the person's usual range. */
function HrvBand({ trend: t }: { trend: HrvTrend }) {
  const lo = Math.min(t.low * 0.75, t.average * 0.95)
  const hi = Math.max(t.high * 1.25, t.average * 1.05)
  const at = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`
  return (
    <div className="relative h-2 rounded-full bg-separator-border" aria-hidden="true">
      <span className="absolute inset-y-0 rounded-full bg-text-secondary/30" style={{ left: at(t.low), width: `${((t.high - t.low) / (hi - lo)) * 100}%` }} />
      <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-text-primary" style={{ left: at(t.average) }} />
    </div>
  )
}

function HistoryCard({ history: source, onOpen }: { history: History; onOpen?: () => void }) {
  const history = onOpen ? { ...source, days: source.days.slice(-7), values: source.values.slice(-7) } : source
  const categories = history.days.map((day) => history.days.length <= 7 ? dateLabel(day) : new Date(`${day}T12:00:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }))
  const available = history.values.some((value) => value !== null)
  const readouts = history.values.length <= 7
  const sleepBars = history.id === 'sleep-duration'
  const heading = <span className="text-start text-body-2-medium text-text-primary">{history.title} <span className="text-caption-1-regular text-text-secondary">({history.unit})</span></span>
  return (
    <Card className={CARD}>
      {onOpen ? (
        <Button data-pillar-focus={history.id} variant="ghost" onClick={onOpen} className="mb-4 min-h-11 w-full justify-between gap-2 px-0 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
          {heading}<RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />
        </Button>
      ) : <h2 className="mb-4">{heading}</h2>}
      {!available ? <p className="text-body-2-regular text-text-secondary">No readings available for this period.</p> : history.bars ? (
        <BarChart categories={categories} series={[{ id: history.id, name: `${history.title} (${history.unit})`, color: history.color, values: history.values }]} max={sleepBars ? Math.max(SLEEP_TARGET, ...history.values.map((value) => value ?? 0)) : history.max} formatValue={history.format} label={`${history.title} (${history.unit}), recorded history`}>
          <BarChartPlot height={180} showGrid={false} showValueAxis={false} showValues={readouts} barSize={sleepBars ? 12 : 5} referenceValue={sleepBars ? SLEEP_TARGET : undefined} /><BarChartTooltip />
        </BarChart>
      ) : (
        <LineChart categories={categories} series={[{ id: history.id, name: `${history.title} (${history.unit})`, color: history.color, values: history.values }]} variant="area" curve="linear" formatValue={history.format} label={`${history.title} (${history.unit}), recorded history`}>
          <LineChartPlot height={170} showGrid={false} showValueAxis={false} showPointValues={readouts} fadeEdges={false} /><LineChartTooltip />
        </LineChart>
      )}
      <p className="mt-3 text-caption-2-regular text-text-secondary">{history.currentOnly ? 'Only the current estimate is available. Earlier scores are not stored and are left empty.' : 'Gaps mean no recorded reading.'}</p>
      {sleepBars && available && <p className="mt-1 text-caption-2-regular text-text-secondary">Hours:minutes asleep. Dashed line: 7h 30m reference, not a historical personal sleep need.</p>}
    </Card>
  )
}

/** Full-screen pillar pages share the demo's visual language, never its fixtures. */
export function DeepDive({ kind, data, onClose }: { kind: DeepKind; data: AppData; onClose: () => void }) {
  const { setTab } = useHealthUi()
  const [pages, setPages] = useState<Panel[]>([{ kind: 'overview' }])
  const [info, setInfo] = useState<ReadingRow | null>(null)
  const [selectedSleep, setSelectedSleep] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const positions = useRef<number[]>([])
  const focusIds = useRef<(string | null)[]>([])
  const leftOverview = useRef(false)
  const fade = useScrollFade()
  const titleId = useId()
  const reduce = useReducedMotion()
  const pop = useCallback(() => startTransition(() => {
    addTransitionType('health-pillar-back')
    setPages((current) => current.length > 1 ? current.slice(0, -1) : current)
  }), [])
  const panel = pages[pages.length - 1]
  const depth = pages.length
  const nightIndex = Math.max(0, data.sleep.findIndex((session) => session.start === selectedSleep))
  const night = data.sleep[nightIndex]
  const sleep = nightIndex === 0 ? data.insights?.sleep : null
  const need = sleep?.need
  const sleepTarget = need?.total ?? SLEEP_TARGET
  const sleepDifference = night ? Math.round(night.asleepMinutes - sleepTarget) : 0
  const recovery = data.insights?.recovery
  const strain = data.insights?.strain
  const trends = data.insights?.trends
  const steps = data.byId.get('steps')?.today ?? null
  const goal = stepGoal()
  const title = kind === 'sleep' ? 'Sleep' : kind === 'recovery' ? 'Recovery' : strain ? 'Strain' : 'Activity'
  const color = {
    sleep: sleep ? sleepScoreColor(sleep.score) : 'var(--ink-2)',
    recovery: recovery ? recoveryScoreColor(recovery.score) : 'var(--ink-2)',
    activity: strain ? strainScoreColor(strain.strain) : steps !== null ? 'var(--health-strain, var(--h-water))' : 'var(--ink-2)',
  }[kind]
  const value = kind === 'sleep' ? sleep?.score ?? night?.asleepMinutes ?? null : kind === 'recovery' ? recovery?.score ?? null : strain?.strain ?? steps
  const max = kind === 'sleep' ? sleep ? 100 : SLEEP_TARGET : kind === 'recovery' ? 100 : strain ? 21 : goal
  const format = kind === 'sleep' && !sleep ? fmtMinutes : kind === 'activity' && !strain ? integer : kind === 'activity' ? decimal : (n: number) => `${Math.round(n)}%`
  const label = kind === 'sleep' ? sleep ? sleepLabel(sleep.score) : night ? nightIndex > 0 ? 'Recorded time asleep' : 'Asleep last night' : 'No sleep yet' : kind === 'recovery' ? recovery ? recoveryLabel(recovery.score) : 'Calibrating' : strain ? `${STRAIN_WORDS[strain.zone]} strain, out of 21` : steps !== null ? `${Math.round(steps / goal * 100)}% of your step goal` : 'No steps yet today'
  const note = kind === 'sleep' ? 'An estimate from your sleep sessions, not a score supplied by your watch.' : kind === 'recovery' ? 'An estimate from your sleep, heart rate variability, resting heart rate and breathing, against your own usual. Not a medical assessment: if you feel worse than the number says, or have symptoms, go by that.' : strain ? `A local estimate from ${strain.source === 'heart' ? 'heart-rate load' : 'steps and active calories'}, not a WHOOP device score. Steps are shown separately.` : 'Steps from your watch or phone through Health Connect.'
  const sectionTab: TabId = kind === 'sleep' ? 'sleep' : kind === 'recovery' ? 'heart' : 'activity'
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(data.now)
    date.setDate(date.getDate() - (13 - index))
    return dayKey(date)
  })
  const history = (id: string, name: string, unit: string, values: (number | null)[], formatValue = integer): History => ({
    id, title: name, unit, days: trends?.days.slice(-values.length) ?? [], values, color, format: formatValue,
  })
  const recordedSleepHistory = history('sleep-duration', 'Time asleep', 'h:mm', trends?.sleep ?? [], sleepDuration)
  const sleepHistoryIndexes = recordedSleepHistory.days.flatMap((day, index) => !night || kind !== 'sleep' || day <= dayKey(night.end) ? [index] : [])
  const sleepHistory: History = { ...recordedSleepHistory, days: sleepHistoryIndexes.map((index) => recordedSleepHistory.days[index]), values: sleepHistoryIndexes.map((index) => recordedSleepHistory.values[index]), bars: true }
  const stepHistory: History = { id: 'steps', title: 'Steps', unit: 'steps', days, values: days.map((day) => stepsOn(data, new Date(`${day}T12:00:00`), data.now)), color, format: integer, bars: true }
  const scoreDay = kind === 'sleep' && night ? dayKey(night.end) : dayKey(data.now)
  const scoreHistory: History = { id: 'score', title: kind === 'sleep' ? sleep ? 'Sleep performance' : 'Time asleep' : title, unit: kind === 'sleep' ? sleep ? '%' : 'h / min' : kind === 'recovery' ? '%' : strain ? '/ 21' : 'steps', days, values: days.map((day) => day === scoreDay ? value : null), color, format, max: kind === 'recovery' || (kind === 'sleep' && sleep) || (kind === 'activity' && strain) ? max : undefined, bars: true, currentOnly: true }
  const vitalRows: ReadingRow[] = vitals(data).filter((vital) => vital.id !== 'spo2').map((vital) => ({
    title: vital.label,
    value: `${vital.digits ? vital.value.toFixed(vital.digits) : integer(vital.value)} ${vital.unit}`,
    comparison: vital.range ? `Usual ${vital.range.lo.toFixed(vital.digits)} - ${vital.range.hi.toFixed(vital.digits)} ${vital.unit}` : 'Learning your usual range',
    description: 'Latest available daily reading, compared with your personal range when enough earlier readings exist. It can differ from an individual sensor sample.',
    Icon: vital.id === 'breathing' ? RiLungsLine : RiHeartPulseLine,
    history: history(vital.id, vital.label, vital.unit, vital.series, vital.digits ? decimal : integer),
  }))
  const previousDay = days[days.length - 2]
  const previousSteps = data.byId.get('steps')?.daily?.find((day) => day.date === previousDay)?.value
  const stepRow: ReadingRow = { title: 'Steps', value: steps !== null ? integer(steps) : '--', comparison: previousSteps !== undefined ? `${integer(previousSteps)} yesterday` : `${integer(goal)} step goal`, description: 'Today’s recorded steps, separate from the local Strain estimate.', Icon: RiFootprintLine, history: stepHistory }
  const energy = data.byId.get('totalCalories')?.today ?? data.byId.get('calories')?.today
  const energyRow: ReadingRow = { title: data.byId.get('totalCalories')?.today !== undefined ? 'Total energy' : 'Active energy', value: energy !== undefined ? `${integer(energy)} kcal` : '--', comparison: 'Today', description: 'Energy supplied by your connected health source, not a proprietary Strain measurement.', Icon: RiHeartPulseLine }
  const sleepRow: ReadingRow = { title: 'Sleep duration', value: night ? fmtMinutes(night.asleepMinutes) : '--', comparison: night ? `Ended ${new Date(night.end).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : 'No sleep record yet', description: 'Recorded time asleep. Sleep duration is not the same measure as Sleep Performance.', Icon: RiMoonLine, history: sleepHistory }
  const rows = kind === 'recovery' ? [stepRow, ...vitalRows, sleepRow] : [stepRow, energyRow]
  const histories = kind === 'sleep' ? sleep ? [scoreHistory, sleepHistory] : [sleepHistory] : kind === 'recovery' ? [scoreHistory, ...vitalRows.flatMap((row) => row.history ? [row.history] : []), sleepHistory] : strain ? [scoreHistory, stepHistory] : [stepHistory]
  const pageTitle = panel.kind === 'trend' ? panel.history.title : panel.kind === 'session' ? 'Sleep details' : title

  const navigate = (next: Panel) => {
    positions.current[depth - 1] = scroller.current?.scrollTop ?? 0
    focusIds.current[depth - 1] = document.activeElement?.getAttribute('data-pillar-focus') ?? null
    positions.current[depth] = 0
    focusIds.current[depth] = null
    leftOverview.current = true
    startTransition(() => {
      addTransitionType('health-pillar-forward')
      setPages((current) => [...current, next])
    })
  }
  const back = () => depth > 1 ? pop() : onClose()

  useEffect(() => depth > 1 ? pushBackEntry(pop) : undefined, [depth, pop])
  useLayoutEffect(() => {
    if (!scroller.current) return
    scroller.current.scrollTop = positions.current[depth - 1] ?? 0
    fade.reset()
    const focusId = focusIds.current[depth - 1]
    const target = focusId ? scroller.current.querySelector<HTMLElement>(`[data-pillar-focus="${CSS.escape(focusId)}"]`) : null
    ;(target ?? heading.current)?.focus({ preventScroll: true })
  }, [depth, selectedSleep, fade.reset])

  const selectSleep = (index: number) => {
    positions.current[depth - 1] = 0
    focusIds.current[depth - 1] = null
    leftOverview.current = true
    setSelectedSleep(index === 0 ? null : data.sleep[index].start)
  }

  const openSection = () => { onClose(); setTab(sectionTab) }
  const showAbout = () => setInfo({
    title: `About ${title}`,
    value: value !== null ? format(value) : 'Not available',
    comparison: label,
    description: `${note} ${kind === 'recovery' ? recovery?.parts.map((part) => `${part.name}: ${part.text}.`).join(' ') ?? 'A few days of sleep and heart readings are needed.' : kind === 'sleep' ? 'High sleep stress is not supplied by Health Connect and is not included in this app’s Sleep score.' : 'The scale and calculations belong to this app, not WHOOP.'}`,
    Icon: RiInformationLine,
  })

  return (
    <DirectionProvider locale="en-US">
      <MotionConfig reducedMotion="user">
        <Dialog open onClose={onClose} labelledBy={titleId} variant="page" className="health-overview health-pillar ai-scope">
          <div dir="ltr" className="mx-auto flex h-full w-full max-w-xl flex-col" onKeyDown={(event) => {
            if (event.key === 'Escape' && depth > 1 && !info) { event.preventDefault(); pop() }
          }}>
            <header style={{ viewTransitionName: 'health-pillar-header' }} className="health-pillar-header flex shrink-0 items-center justify-between gap-2 px-4 pb-2">
              <Button variant="ghost" size="icon" aria-label={depth > 1 ? `Back to ${title}` : 'Back to Health Home'} onClick={back} className="size-11 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"><RiArrowLeftSLine aria-hidden="true" className="size-5 rtl:rotate-180" /></Button>
              <div className="min-w-0 text-center">
                <h1 id={titleId} ref={heading} tabIndex={-1} className="text-body-semibold text-text-primary outline-none">{pageTitle}</h1>
                <p className="text-caption-2-regular text-text-secondary">{new Date(kind === 'sleep' && night ? night.end : data.now).toLocaleDateString([], { weekday: 'short', month: 'long', day: 'numeric' })}</p>
              </div>
              <Button variant="ghost" size="icon" aria-label={`About ${title}`} onClick={showAbout} className="size-11 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"><RiInformationLine aria-hidden="true" className="size-5" /></Button>
            </header>
            {kind === 'sleep' && data.sleep.length > 1 && panel.kind !== 'trend' && (
              <div role="group" aria-label="Choose a recorded sleep" className="flex shrink-0 items-center justify-between gap-2 px-4 pb-2">
                <Button variant="ghost" aria-label="Previous recorded sleep" disabled={nightIndex >= data.sleep.length - 1} onClick={() => selectSleep(nightIndex + 1)} className="min-h-11 gap-1 px-2 text-text-primary">
                  <RiArrowLeftSLine aria-hidden="true" className="size-4 rtl:rotate-180" /><span className="text-caption-1-medium">Previous</span>
                </Button>
                <Button variant="ghost" disabled={nightIndex === 0} onClick={() => selectSleep(0)} className="min-h-11 px-2 text-text-primary"><span className="text-caption-1-medium">Latest</span></Button>
                <Button variant="ghost" aria-label="Next recorded sleep" disabled={nightIndex === 0} onClick={() => selectSleep(nightIndex - 1)} className="min-h-11 gap-1 px-2 text-text-primary">
                  <span className="text-caption-1-medium">Next</span><RiArrowRightSLine aria-hidden="true" className="size-4 rtl:rotate-180" />
                </Button>
              </div>
            )}
            <div className="relative min-h-0 flex-1">
              <ViewTransition key={depth} default="none"
                enter={{ 'health-pillar-forward': 'health-pillar-forward', 'health-pillar-back': 'health-pillar-back', default: 'none' }}
                exit={{ 'health-pillar-forward': 'health-pillar-forward', 'health-pillar-back': 'health-pillar-back', default: 'none' }}>
              <div ref={scroller} onScroll={fade.onScroll} tabIndex={0} aria-label={`${pageTitle} content`} className="health-pillar-scroll flex h-full flex-col gap-5 overflow-y-auto overscroll-contain px-4 pt-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring">
                {panel.kind === 'trend' ? <HistoryCard history={panel.history} /> : panel.kind === 'session' && night ? (
                  <>
                    <Card className={CARD}>
                      <h2 className="text-title-2-semibold text-text-primary">{fmtMinutes(night.asleepMinutes)} asleep</h2>
                      <p className="mt-2 text-body-regular text-text-primary">{time(night.start)} - {time(night.end)}</p>
                      <p className="mt-1 text-body-2-regular text-text-secondary">{fmtMinutes(night.totalMinutes)} in bed{night.source ? ` · ${night.source}` : ''}</p>
                    </Card>
                    <Card className={CARD}><h2 className="text-body-semibold text-text-primary">Sleep stages</h2><Hypnogram session={night} /></Card>
                    <Card className={CARD}>
                      <h2 className="mb-3 text-body-semibold text-text-primary">Time in each stage</h2>
                      <dl className="flex flex-col gap-3">{[['deep', 'Deep'], ['rem', 'REM'], ['light', 'Light'], ['awake', 'Awake']].map(([stage, name]) => <div key={stage} className="flex justify-between gap-3 text-body-2-regular"><dt className="text-text-secondary">{name}</dt><dd className="text-text-primary">{night.stages[stage] !== undefined ? fmtMinutes(night.stages[stage]) : 'Not recorded'}</dd></div>)}</dl>
                    </Card>
                    <Card className={CARD}><SleepHeart session={night} /></Card>
                    <Button data-pillar-focus="session-history" variant="secondary" onClick={() => navigate({ kind: 'trend', history: sleepHistory })} className="min-h-11"><span className="text-body-2-medium">See sleep history</span><RiArrowRightLine aria-hidden="true" className="size-4 rtl:rotate-180" /></Button>
                  </>
                ) : (
                  <>
                    <section aria-label={`${title} score`} className="flex flex-col items-center gap-3 py-2">
                      <ReferenceGauge value={value ?? 0} max={max} color={color} label={kind === 'sleep' && sleep ? 'Sleep performance' : title} missing={value === null} formatValue={format} replay={!leftOverview.current} />
                      {kind === 'sleep' && sleep && <span aria-hidden="true" className="flex gap-1">{qualities.map((quality, index) => <i key={quality} className="h-1 w-3 rounded-sm" style={{ background: quality === label ? qualityColors[index] : 'var(--line)' }} />)}</span>}
                      <p className="text-center text-body-2-medium text-text-primary">{label}</p>
                      {kind === 'recovery' && recovery && <p className="max-w-sm text-center text-caption-1-regular text-text-secondary">{recoveryAdvice(recovery.score)}</p>}
                    </section>
                    {kind === 'recovery' && recovery?.capped && (
                      <Card className={CARD}>
                        <section aria-label="Why the score is held down" className="flex flex-col gap-1.5">
                          <h2 className="text-body-semibold text-text-primary">Held down</h2>
                          <p className="text-body-2-regular text-text-secondary">{recovery.capped.reason}</p>
                        </section>
                      </Card>
                    )}
                    {kind === 'recovery' && recovery?.hrvTrend && (
                      <Card className={CARD}>
                        <section aria-label="Heart rate variability, last seven nights" className="flex flex-col gap-3">
                          <h2 className="text-body-semibold text-text-primary">Your last 7 nights</h2>
                          <p className="text-body-2-regular text-text-secondary">
                            {`Heart rate variability averaged ${Math.round(recovery.hrvTrend.average)} ms. Your normal band (the middle of your recent nights) is ${Math.round(recovery.hrvTrend.low)} to ${Math.round(recovery.hrvTrend.high)} ms: ${recovery.hrvTrend.position === 'within' ? 'inside it, so nothing has changed' : recovery.hrvTrend.position === 'above' ? 'above it, which usually means you are well rested' : 'below it, which usually means a body under strain'}.`}
                          </p>
                          <HrvBand trend={recovery.hrvTrend} />
                        </section>
                      </Card>
                    )}
                    {kind === 'sleep' ? (
                      <>
                        {night && <Card className={CARD}>
                          <section aria-label="Time asleep" className="flex flex-col gap-3">
                            <h2 className="text-body-semibold text-text-primary">Time asleep</h2>
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="text-title-1-semibold text-text-primary tabular-nums">{fmtMinutes(night.asleepMinutes)}</span>
                              <span className="text-caption-1-regular text-text-secondary">{fmtMinutes(sleepTarget)} {need ? 'needed' : 'reference'}</span>
                            </div>
                            <HMeter label={`Time asleep against ${need ? 'estimated sleep need' : 'the reference target'}`} fraction={night.asleepMinutes / sleepTarget} tone={color} />
                            <p className="text-caption-1-regular text-text-secondary">{sleepDifference === 0 ? 'Target matched.' : sleepDifference < 0 ? `${fmtMinutes(-sleepDifference)} below ${need ? 'estimated need' : 'the reference'}.` : `${fmtMinutes(sleepDifference)} above ${need ? 'estimated need' : 'the reference'}.`}</p>
                            {!need && <p className="text-caption-2-regular text-text-secondary">A personal sleep-need estimate is not stored for this night. The bar uses a 7h 30m reference, not a calculated requirement.</p>}
                            {need && <>
                              <dl className="flex flex-col gap-2 border-t border-separator-border pt-3 text-body-2-regular">
                                <div className="flex justify-between gap-3"><dt className="text-text-secondary">Baseline</dt><dd className="text-text-primary tabular-nums">{fmtMinutes(need.baseline)}</dd></div>
                                <div className="flex justify-between gap-3"><dt className="text-text-secondary">Activity adjustment</dt><dd className="text-text-primary tabular-nums">+{fmtMinutes(need.strainAdd)}</dd></div>
                                <div className="flex justify-between gap-3"><dt className="text-text-secondary">Catch-up</dt><dd className="text-text-primary tabular-nums">+{fmtMinutes(need.debt)}</dd></div>
                                <div className="flex justify-between gap-3 border-t border-separator-border pt-2"><dt className="text-body-2-semibold text-text-primary">Estimated sleep need</dt><dd className="text-body-2-semibold text-text-primary tabular-nums">{fmtMinutes(need.total)}</dd></div>
                              </dl>
                              <BouncyAccordion classNames={{ item: 'border border-border-button-default bg-transparent', trigger: 'min-h-11 gap-2 px-3 text-start focus-visible:ring-2 focus-visible:ring-border-focus-ring', title: 'text-caption-1-medium text-text-primary', description: 'px-0 pb-0 text-caption-1-regular text-text-secondary' }} items={[{
                                id: 'sleep-need',
                                title: 'How sleep need works',
                                description: <div className="flex flex-col gap-3">
                                  <p>Baseline starts at 7h 30m. With at least 10 sleeps of 5 hours or more, the app blends their average with 7h 30m, using up to 28 records. It stays between 7h and 8h 30m.</p>
                                  <p>For the latest estimate, activity adds up to 45 minutes: yesterday&apos;s heart-rate-based strain divided by 21, multiplied by 45 minutes. Without that strain reading, no activity adjustment is applied. Today&apos;s live strain is not used for last night&apos;s estimate.</p>
                                  <p>Catch-up adds 25% of the baseline shortfall across up to 7 earlier sleep records, capped at 1 hour. Missing nights are not counted as zero sleep. Each adjustment is rounded to 5 minutes.</p>
                                  <p>This app-defined estimate is baseline + activity + catch-up, not a medical assessment or a score from your watch.</p>
                                </div>,
                              }]} />
                            </>}
                          </section>
                        </Card>}
                        {nightIndex === 0 && sleep?.regularity && <Card className={CARD}>
                          <section aria-label="Sleep regularity" className="flex flex-col gap-3">
                            <h2 className="text-body-semibold text-text-primary">Sleep regularity</h2>
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="text-title-1-semibold text-text-primary tabular-nums">{sleep.regularity.index}</span>
                              <span className="text-caption-1-regular text-text-secondary">adults typically score {TYPICAL_REGULARITY}</span>
                            </div>
                            <HMeter label="Sleep regularity against the typical adult" fraction={Math.max(0, sleep.regularity.index) / 100} tone={color} />
                            <p className="text-caption-1-regular text-text-secondary">
                              {sleep.regularity.index >= TYPICAL_REGULARITY
                                ? 'You sleep and wake at steady times. That matters for your health about as much as how long you sleep.'
                                : 'Your sleep and wake times move around from day to day. Keeping them steady helps about as much as sleeping longer.'}
                            </p>
                            <p className="text-caption-2-regular text-text-secondary">{`The last ${sleep.regularity.pairs + 1} nights compared day to day. 100 is the same minute every day, 0 is no pattern.`}</p>
                          </section>
                        </Card>}
                        {nightIndex === 0 && <Card className={CARD}>
                          <section aria-label="Sleep contributors">
                            <h2 className="sr-only">Sleep contributors</h2>
                            <div className="divide-y divide-separator-border">
                              {(sleep?.parts ?? []).map((part) => {
                                const percent = part.of > 0 ? Math.round(part.points / part.of * 100) : null
                                const name = part.name === 'Sufficiency' ? 'Hours vs. needed' : part.name === 'Consistency' ? 'Sleep consistency' : part.name === 'Efficiency' ? 'Sleep efficiency' : part.name
                                const Icon = part.name.toLowerCase().includes('consisten') ? RiTimeLine : part.name.toLowerCase().includes('efficien') ? RiCheckLine : RiMoonLine
                                return <Button key={part.name} variant="ghost" onClick={() => setInfo({ title: name, value: percent !== null ? `${percent}%` : '--', comparison: part.text, description: 'A contributor to this app’s local Sleep Performance estimate, not a score imported from WHOOP.', Icon })} className="h-auto min-h-20 w-full justify-start gap-3 rounded-xl px-0 py-3 text-start">
                                  <Icon aria-hidden="true" className="size-5 shrink-0" /><span className="min-w-0 flex-1"><span className="block text-body-2-medium text-text-primary">{name}</span><span className="block text-caption-2-regular text-text-secondary">{part.text}</span></span><span className="text-headline-semibold text-text-primary">{percent !== null ? `${percent}%` : '--'}</span><RiArrowRightSLine aria-hidden="true" className="size-4 shrink-0 rtl:rotate-180" />
                                </Button>
                              })}
                              {!sleep && <p className="py-3 text-body-2-regular text-text-secondary">No Sleep Performance breakdown available yet.</p>}
                              <Button variant="ghost" onClick={showAbout} className="h-auto min-h-16 w-full justify-between gap-3 rounded-xl px-0 py-3 text-start"><span className="text-body-2-medium text-text-primary">High sleep stress</span><span className="text-caption-1-regular text-text-secondary">Unavailable</span><RiInformationLine aria-hidden="true" className="size-4 shrink-0" /></Button>
                            </div>
                            <div className="mt-2 flex flex-wrap justify-center gap-4 rounded-xl bg-background-secondary-default px-3 py-3">{qualities.map((quality, index) => <span key={quality} className="flex items-center gap-2 text-caption-1-medium text-text-secondary"><i aria-hidden="true" className="h-1 w-3 rounded-sm" style={{ background: qualityColors[index] }} />{quality}</span>)}</div>
                          </section>
                        </Card>}
                        <Card className={CARD}>
                          <p className="text-body-2-medium text-text-primary">{sleep ? `Your latest Sleep Performance is ${sleepLabel(sleep.score).toLowerCase()}. Explore the recording and the contributors behind this estimate.` : night ? 'Explore this recorded sleep, including its stages and available heart-rate readings.' : 'Connect a source that records sleep to see your night and its contributors.'}</p>
                          {nightIndex > 0 && <p className="mt-2 text-caption-1-regular text-text-secondary">A historical Sleep Performance score is not stored for this record.</p>}
                          {sleep && <p className="mt-2 text-caption-1-regular text-text-secondary">{sleep.avg7 !== null ? `7-night average ${fmtMinutes(sleep.avg7)}. ` : ''}{sleep.debt7 > 0 ? `${fmtMinutes(sleep.debt7)} short in total of ${fmtMinutes(SLEEP_TARGET)} a night.` : 'No sleep debt this week.'}{sleep.bedtime ? ` Usual bedtime ${sleep.bedtime.avg}.` : ''}</p>}
                          {night && <Button data-pillar-focus="sleep-insight" variant="ghost" onClick={() => navigate({ kind: 'session' })} className="mt-3 h-auto min-h-11 justify-start gap-2 whitespace-normal px-0"><span className="text-caption-1-semibold uppercase">Dive into my sleep</span><RiArrowRightLine aria-hidden="true" className="size-5 shrink-0 rtl:rotate-180" /></Button>}
                        </Card>
                        <section aria-label={nightIndex > 0 ? "Selected night's sleep" : "Last night's sleep"} className="flex flex-col gap-3">
                          <h2 className="text-headline-semibold text-text-primary">{nightIndex > 0 ? "Selected night's sleep" : "Last night's sleep"}</h2>
                          {night ? <Button data-pillar-focus="sleep-session" variant="secondary" onClick={() => navigate({ kind: 'session' })} className="health-reference-card h-auto min-h-24 justify-between gap-3 whitespace-normal rounded-3xl border-border-button-default p-4 text-start">
                            <RiMoonLine aria-hidden="true" className="size-6 shrink-0" /><span className="flex min-w-0 flex-1 flex-col gap-1"><span className="text-title-2-semibold text-text-primary">{fmtMinutes(night.asleepMinutes)}</span><span className="text-caption-1-regular text-text-secondary">{time(night.start)} - {time(night.end)}</span><span className="text-caption-1-regular text-text-secondary">{need ? `${fmtMinutes(need.total)} needed` : 'Personal sleep need unavailable'}</span></span><RiArrowRightSLine aria-hidden="true" className="size-5 shrink-0 rtl:rotate-180" />
                          </Button> : <p className="text-body-2-regular text-text-secondary">No sleep record yet.</p>}
                        </section>
                      </>
                    ) : (
                      <motion.section aria-label={`${title} readings`} className="flex flex-col gap-2" initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.4, delay: reduce ? 0 : 0.35 }}>
                        {rows.map((row) => <Button key={row.title} variant="secondary" onClick={() => setInfo(row)} className="health-reference-card h-auto min-h-20 w-full justify-start gap-3 rounded-3xl border-border-button-default p-3 text-start">
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-background-secondary-default"><row.Icon aria-hidden="true" className="size-5" /></span><span className="flex min-w-0 flex-1 flex-col"><span className="text-caption-1-regular text-text-secondary">{row.title}</span><span className="text-headline-semibold text-text-primary tabular-nums">{row.value}</span><span className="text-caption-2-regular text-text-secondary">{row.comparison}</span></span><RiArrowRightSLine aria-hidden="true" className="size-5 shrink-0 rtl:rotate-180" />
                        </Button>)}
                      </motion.section>
                    )}
                    <section aria-label="Weekly trends" className="flex flex-col gap-4">
                      <h2 className="text-body-semibold text-text-primary">Weekly trends</h2>
                      {histories.map((item) => <HistoryCard key={`${item.id}-${kind === 'sleep' ? night?.start : ''}`} history={item} onOpen={() => navigate({ kind: 'trend', history: item })} />)}
                    </section>
                    <p className="text-caption-1-regular text-text-secondary">{note}</p>
                    <Button variant="secondary" onClick={openSection} className="min-h-11"><span className="text-body-2-medium">Open {kind === 'activity' ? 'Activity' : title}</span><RiArrowRightLine aria-hidden="true" className="size-4 rtl:rotate-180" /></Button>
                  </>
                )}
              </div>
              </ViewTransition>
              <ScrollFade progress={fade.progress} surfaceClassName="from-background-secondary-default" />
            </div>
          </div>
          <HSheet open={info !== null} onClose={() => setInfo(null)} title={info?.title ?? 'Metric details'}>
            {info && <div className="flex flex-col gap-4">
              <p className="text-title-2-semibold text-text-primary">{info.value}</p>
              <p className="text-body-2-medium text-text-primary">{info.comparison}</p>
              <p className="text-body-2-regular text-text-secondary">{info.description}</p>
              {info.history && <Button variant="secondary" onClick={() => { const selected = info.history; setInfo(null); if (selected) navigate({ kind: 'trend', history: selected }) }} className="min-h-11"><span className="text-body-2-medium">See trends</span><RiArrowRightLine aria-hidden="true" className="size-4 rtl:rotate-180" /></Button>}
            </div>}
          </HSheet>
        </Dialog>
      </MotionConfig>
    </DirectionProvider>
  )
}
