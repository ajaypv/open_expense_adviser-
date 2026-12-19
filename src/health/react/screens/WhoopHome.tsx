import { addTransitionType, startTransition, useLayoutEffect, useRef, useState, ViewTransition, type CSSProperties, type ReactNode } from 'react'
import { RiAddLine, RiArrowLeftSLine, RiArrowRightSLine, RiCheckLine, RiExpandDiagonalLine, RiFireLine, RiFootprintLine, RiHeartLine, RiHeartPulseLine, RiHome5Line, RiInformationLine, RiMenuLine, RiMoonLine, RiPencilLine, RiPulseLine, RiRidingLine, RiRunLine, RiTimerLine, RiUserLine, RiGroupLine } from '@remixicon/react'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { Button } from '@/components/motion/button/base'
import { useHealthUi } from '../HealthUi'
import { HCard, HSheet } from '../ui'
import { DASHBOARD_METRICS, SCORE_INFO, WHOOP_MOCK_DAYS, type MetricId, type MockSleepWindow, type ScoreId, type WhoopMockDay } from './whoop/mockData'
import SleepFlow, { whoopScrollContainer, type SleepEntry } from './whoop/SleepFlow'
import { formatSleepClock } from './whoop/sleepData'
import { ReferenceGauge } from '../kit/ReferenceGauge'
import WhoopDetails from './whoop/WhoopDetails'
import { clockDuration, type DetailView } from './whoop/videoData'

const colors: CSSProperties & Record<`--${string}`, string> = {
  '--chart-1': 'var(--h-sleep)',
  '--chart-2': 'var(--h-activity)',
  '--chart-3': 'var(--h-water)',
  '--chart-4': 'var(--h-nutrition)',
}
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
const signed = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1, signDisplay: 'always' })
const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
const shortDateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const scoreIds: ScoreId[] = ['sleep', 'recovery', 'strain']
const metricIds = DASHBOARD_METRICS.map((metric) => metric.id)
const sheetTitles = {
  monitor: 'Mock health monitor', review: 'Your sample day', menu: 'Demo sections',
  activities: "Today's activities", activity: 'Sample activity', add: 'Add Activity', start: 'Start Activity',
}

function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 data-whoop-section={title} tabIndex={-1} className="text-headline-semibold text-text-primary outline-none">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export default function WhoopHome({ days = WHOOP_MOCK_DAYS, onExit }: { days?: readonly WhoopMockDay[]; onExit?: () => void } = {}) {
  const { setTab } = useHealthUi()
  const [today] = useState(() => new Date())
  const [dayIndex, setDayIndex] = useState(0)
  const [sleepEntry, setSleepEntry] = useState<SleepEntry | null>(null)
  const [detail, setDetail] = useState<DetailView | null>(null)
  const [sheet, setSheet] = useState<keyof typeof sheetTitles | null>(null)
  const [selectedActivity, setSelectedActivity] = useState<WhoopMockDay['activities'][number] | null>(null)
  const [sleepWindows, setSleepWindows] = useState<Record<string, MockSleepWindow | null>>({})
  const root = useRef<HTMLDivElement>(null)
  const homePosition = useRef({ scroll: 0, focus: 'pillar' })
  const returningHome = useRef(false)
  const hasLeftHome = useRef(false)
  const pendingSection = useRef<string | null>(null)
  const [selectedMetric, setSelectedMetric] = useState<MetricId | null>(null)
  const [customizing, setCustomizing] = useState(false)
  const [showAbout, setShowAbout] = useState(false)
  const [visibleMetrics, setVisibleMetrics] = useState<MetricId[]>(metricIds)
  const [completed, setCompleted] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(days.map((day) => [day.id, day.plan.filter((item) => item.done).map((item) => item.id)])),
  )
  const day = days[dayIndex]
  useLayoutEffect(() => {
    if (sleepEntry !== null || detail !== null || !returningHome.current || !root.current) return
    const heading = pendingSection.current ? root.current.querySelector<HTMLElement>(`[data-whoop-section="${pendingSection.current}"]`) : null
    whoopScrollContainer(root.current).scrollTop = homePosition.current.scroll
    const target = heading ?? root.current.querySelector<HTMLElement>(`[data-whoop-open="${homePosition.current.focus}"]`) ?? root.current.querySelector<HTMLElement>('[data-whoop-open="pillar"]')
    heading?.scrollIntoView({ block: 'start' })
    target?.focus({ preventScroll: true })
    pendingSection.current = null
    returningHome.current = false
  }, [sleepEntry, detail])
  if (!day) throw new Error('WHOOP preview requires a mock day at the selected index.')
  const previousDay = days.find((item) => item.daysAgo === day.daysAgo + 1)
  const sleepOverride = sleepWindows[day.id]
  const sleepWindow = sleepOverride === undefined ? day.sleep.session : sleepOverride
  const visibleActivities = day.activities.filter((activity) => activity.kind !== 'sleep' || sleepWindow !== null)
  const date = new Date(today.getTime())
  date.setDate(today.getDate() - day.daysAgo)
  const done = completed[day.id]
  const selectedMetricInfo = DASHBOARD_METRICS.find((metric) => metric.id === selectedMetric)
  const dayLabel = day.daysAgo === 0 ? 'Today' : day.daysAgo === 1 ? 'Yesterday' : shortDateFormat.format(date)
  const scoreSub: Record<ScoreId, string> = {
    sleep: sleepWindow ? day.sleep.duration : 'No sleep recorded',
    recovery: day.recovery.label,
    strain: day.strain.label,
  }
  const metricValue = (id: MetricId) => id === 'skinTemperature' ? signed.format(day.metrics[id]) : number.format(day.metrics[id])

  function openSleep(entry: SleepEntry) {
    if (root.current) homePosition.current = { scroll: whoopScrollContainer(root.current).scrollTop, focus: entry }
    hasLeftHome.current = true
    startTransition(() => {
      addTransitionType('whoop-forward')
      setSleepEntry(entry)
    })
  }

  function closeDetail() {
    returningHome.current = true
    startTransition(() => {
      addTransitionType('whoop-back')
      setSleepEntry(null)
      setDetail(null)
    })
  }

  function openDetail(view: DetailView) {
    if (root.current) homePosition.current = { scroll: whoopScrollContainer(root.current).scrollTop, focus: view }
    hasLeftHome.current = true
    startTransition(() => {
      addTransitionType(detail || sleepEntry ? 'whoop-lateral' : 'whoop-forward')
      setSleepEntry(null)
      setDetail(view)
    })
  }

  function changeDay(offset: number) {
    startTransition(() => {
      addTransitionType('whoop-lateral')
      setDayIndex((index) => Math.min(days.length - 1, Math.max(0, index + offset)))
    })
  }

  function togglePlan(id: string) {
    setCompleted((previous) => {
      const current = previous[day.id]
      return { ...previous, [day.id]: current.includes(id) ? current.filter((key) => key !== id) : [...current, id] }
    })
  }

  function toggleMetric(id: MetricId) {
    setVisibleMetrics((previous) => previous.includes(id) ? previous.filter((key) => key !== id) : [...previous, id])
    if (selectedMetric === id) setSelectedMetric(null)
  }

  function openActivity(activity: WhoopMockDay['activities'][number]) {
    if (activity.kind === 'sleep') {
      setSheet(null)
      openSleep('session')
      return
    }
    setSelectedActivity(activity)
    setSheet('activity')
  }

  function jumpToSection(title: 'Overview' | 'My plan' | 'Healthspan' | 'My dashboard') {
    setSheet(null)
    if (detail || sleepEntry) {
      pendingSection.current = title
      closeDetail()
      return
    }
    const heading = root.current?.querySelector<HTMLElement>(`[data-whoop-section="${title}"]`)
    heading?.scrollIntoView({ block: 'start' })
    heading?.focus({ preventScroll: true })
  }

  return (
    <DirectionProvider locale="en-US">
    <div data-palette="obsidian" className="whoop-design mx-auto min-h-dvh w-full max-w-md px-4 pt-3 sm:px-5">
    {detail ? (
      <WhoopDetails key={`${detail}-${day.id}`} view={detail} day={day} days={days} today={today} dayLabel={dayLabel} style={colors}
        onBack={closeDetail} onDayChange={changeDay} hasPrevious={dayIndex < days.length - 1} hasNext={dayIndex > 0} replay />
    ) : sleepEntry ? (
      <SleepFlow key={day.id} day={day} days={days} style={colors} today={today} dayLabel={`${dayLabel}, ${dateFormat.format(date)}`} entry={sleepEntry} sessionWindow={sleepWindow}
        onExit={closeDetail} hasPrevious={dayIndex < days.length - 1} hasNext={dayIndex > 0}
        onDayChange={changeDay}
        onSave={(window) => setSleepWindows((previous) => ({ ...previous, [day.id]: window }))}
        onDelete={() => setSleepWindows((previous) => ({ ...previous, [day.id]: null }))}
        onRestore={() => setSleepWindows((previous) => ({ ...previous, [day.id]: day.sleep.session }))}
      />
    ) : (
    <ViewTransition default="none"
      enter={{ 'whoop-back': 'whoop-back', default: 'none' }}
      exit={{ 'whoop-forward': 'whoop-still', 'whoop-lateral': 'whoop-still', default: 'none' }}>
    <div ref={root} className="whoop-home ai-scope flex flex-col gap-6 bg-background-secondary-default pb-6" style={colors}>
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-1">
          <Button size="icon" variant="ghost" aria-label="Leave demo for Alifebook" onClick={() => onExit ? onExit() : setTab('profile')} className="size-11 shrink-0 text-text-primary">
            <span className="grid size-8 place-items-center rounded-full border border-border-button-default bg-background-primary-default"><RiUserLine aria-hidden="true" className="size-4" /></span>
          </Button>
          <span className="flex items-center gap-1 text-caption-1-semibold text-text-secondary"><RiFireLine aria-hidden="true" className="size-4" />18<span className="sr-only">fictional streak</span></span>
        <div className="mx-auto flex min-w-0 items-center rounded-full bg-background-primary-default" role="group" aria-label="Sample day">
          <Button size="icon" variant="ghost" aria-label="Previous sample day" disabled={dayIndex === days.length - 1} onClick={() => changeDay(1)} className="size-11 shrink-0 text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            <RiArrowLeftSLine aria-hidden="true" className="size-5 rtl:rotate-180" />
          </Button>
          <div className="min-w-0 text-center" aria-live="polite">
            <p className="text-caption-1-medium text-text-primary">{dayLabel}</p>
          </div>
          <Button size="icon" variant="ghost" aria-label="Next sample day" disabled={dayIndex === 0} onClick={() => changeDay(-1)} className="size-11 shrink-0 text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            <RiArrowRightSLine aria-hidden="true" className="size-5 rtl:rotate-180" />
          </Button>
        </div>
          <Button size="icon" variant="ghost" aria-label="About this offline mock demo" aria-expanded={showAbout} aria-controls={showAbout ? 'whoop-about' : undefined} onClick={() => setShowAbout((value) => !value)} className="size-11 shrink-0 text-text-secondary"><RiInformationLine aria-hidden="true" className="size-5" /></Button>
        </div>
        <h1 data-whoop-section="Overview" tabIndex={-1} className="sr-only">Alifebook mock overview</h1>
        <p className="text-center text-caption-2-medium uppercase text-text-secondary">Offline mock / {dateFormat.format(date)}</p>
        {showAbout && <p id="whoop-about" className="rounded-xl border border-border-button-default bg-background-primary-default p-4 text-body-2-regular text-text-secondary">Video-inspired Alifebook design with fictional readings, activities and plans. No WHOOP account or Health Connect data is accessed. Actions only change this local demo.</p>}
      </header>

      <section aria-label="Sample sleep, recovery and strain" className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-1">
          {scoreIds.map((id) => {
            const score = SCORE_INFO[id]
            const missingSleep = id === 'sleep' && !sleepWindow
            const value = missingSleep ? 0 : day.scores[id]
            const display = missingSleep ? '--' : `${number.format(value)}${id === 'strain' ? '' : '%'}`
            return (
              <Button key={id} data-whoop-open={id === 'sleep' ? 'pillar' : id} variant="ghost" aria-label={`${score.title}: ${display}. ${scoreSub[id]}. Open ${score.title}.`} onClick={() => id === 'sleep' ? openSleep('pillar') : openDetail(id)} className="whoop-score h-auto min-w-0 w-full flex-col gap-3 rounded-3xl p-2 text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <ReferenceGauge key={day.id} value={value} max={score.max} color={score.color} label={score.title} compact missing={missingSleep} replay={!hasLeftHome.current} />
                <span aria-hidden="true" className="flex items-center gap-0.5 text-caption-1-semibold">{score.title}<RiArrowRightSLine className="size-3 rtl:rotate-180" /></span>
              </Button>
            )
          })}
        </div>
      </section>

      <section aria-label="Daily snapshot" className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setSheet('monitor')} className="h-auto min-h-36 flex-col items-start justify-between gap-4 rounded-3xl border-border-button-default bg-background-primary-default p-4 text-start text-text-primary">
          <span className="flex w-full items-start justify-between gap-1"><span className="flex min-w-0 flex-col"><span className="whitespace-normal text-headline-semibold">Within range</span><span className="text-caption-1-regular text-text-secondary">5/5 metrics</span></span><RiArrowRightSLine className="mt-1 size-4 shrink-0 rtl:rotate-180" /></span>
          <span className="flex items-center gap-2 whitespace-normal text-caption-1-medium"><span className="whoop-snapshot-icon"><RiCheckLine className="size-5" /></span>Health monitor</span>
        </Button>
        <Button data-whoop-open="stress" variant="secondary" onClick={() => openDetail('stress')} className="h-auto min-h-36 flex-col items-start justify-between gap-4 rounded-3xl border-border-button-default bg-background-primary-default p-4 text-start text-text-primary">
          <span className="flex w-full items-start justify-between"><span className="flex flex-col"><span className="text-headline-semibold">{day.stress.label}</span><span className="text-caption-1-regular text-text-secondary">{day.stress.hours.at(-1)}</span></span><RiArrowRightSLine className="mt-1 size-4 shrink-0 rtl:rotate-180" /></span>
          <span className="flex items-center gap-2 whitespace-normal text-caption-1-medium"><span className="whoop-snapshot-icon tabular-nums">{day.stress.value}</span>Stress monitor</span>
        </Button>
        {([{ id: 'steps', Icon: RiFootprintLine }, { id: 'restingHeartRate', Icon: RiHeartPulseLine }] as const).map(({ id, Icon }) => <Button key={id} variant="secondary" onClick={() => { setSelectedMetric(id); jumpToSection('My dashboard') }} className="h-auto min-h-36 flex-col items-start justify-between gap-4 rounded-3xl border-border-button-default bg-background-primary-default p-4 text-start text-text-primary">
          <span className="flex w-full items-start justify-between"><span className="flex flex-col"><span className="text-headline-semibold tabular-nums">{metricValue(id)}</span>{previousDay && <span className="text-caption-1-regular tabular-nums text-text-secondary"><span className="sr-only">Previous sample: </span>{number.format(previousDay.metrics[id])}</span>}</span><RiArrowRightSLine className="mt-1 size-4 rtl:rotate-180" /></span><span className="flex items-center gap-2 whitespace-normal text-caption-1-medium"><span className="whoop-snapshot-icon"><Icon className="size-5" /></span>{id === 'steps' ? 'Steps' : <><span className="sr-only">Resting </span>Heart rate</>}</span>
        </Button>)}
      </section>

      <section aria-label="My day" className="flex flex-col gap-3">
        <Button variant="secondary" onClick={() => setSheet('review')} className="h-auto min-h-14 justify-between rounded-3xl border-border-button-default bg-background-primary-default px-4 text-text-primary"><span className="flex items-center gap-2 text-body-2-medium"><RiMoonLine className="size-5" />Your day in review</span><RiArrowRightSLine className="size-4 rtl:rotate-180" /></Button>
        <HCard className="whoop-activities rounded-3xl border border-border-button-default bg-background-primary-default">
          <div className="mb-2 flex items-center justify-between ps-1"><h3 className="text-caption-1-semibold text-text-primary">Today's activities</h3><Button size="icon" variant="ghost" aria-label="Expand today's activities" onClick={() => setSheet('activities')} className="size-11 text-text-primary"><RiExpandDiagonalLine className="size-4" /></Button></div>
          <ol className="flex flex-col gap-2">
            {visibleActivities.map((activity) => {
              const Icon = activity.kind === 'sleep' ? RiMoonLine : activity.title === 'Cycling' ? RiRidingLine : RiRunLine
              const times = activity.kind === 'sleep' && sleepWindow ? [formatSleepClock(sleepWindow.bedtime), formatSleepClock(sleepWindow.wakeTime)] : activity.time.split(' - ')
              const content = <>
                <span data-activity-kind={activity.kind} className="whoop-activity-icon flex min-h-14 w-20 shrink-0 items-center justify-center gap-1 rounded-xl text-caption-1-semibold"><Icon aria-hidden="true" className="size-4" /><span>{activity.kind === 'sleep' ? clockDuration(day.sleep.session.asleepMinutes) : activity.strain ?? activity.duration.split(' ')[0]}</span></span>
                <span className="flex min-w-0 flex-1 flex-col gap-1 break-words">
                  <span className="text-body-2-semibold text-text-primary">{activity.title}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1 break-words text-end">
                  {times.map((time, index) => <span key={index} className="text-caption-2-regular text-text-primary">{time}</span>)}
                </span>
              </>
              return (
                <li key={activity.id} className="rounded-3xl bg-background-secondary-default p-1">
                  {activity.kind === 'sleep' ? (
                    <Button data-whoop-open="session" variant="ghost" onClick={() => openSleep('session')} className="h-auto w-full items-center justify-start gap-2 whitespace-normal rounded-3xl pe-2 ps-0 py-0 text-start focus-visible:ring-2 focus-visible:ring-border-focus-ring">{content}</Button>
                  ) : <Button variant="ghost" onClick={() => openActivity(activity)} className="h-auto w-full items-center justify-start gap-2 whitespace-normal rounded-3xl pe-2 ps-0 py-0 text-start text-text-primary">{content}</Button>}
                </li>
              )
            })}
          </ol>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setSheet('add')} className="min-h-12 gap-2 rounded-2xl text-text-primary"><RiAddLine className="size-4" /><span className="text-caption-1-semibold">Add Activity</span></Button>
            <Button variant="secondary" onClick={() => setSheet('start')} className="min-h-12 gap-2 rounded-2xl text-text-primary"><RiTimerLine className="size-4" /><span className="text-caption-1-semibold">Start Activity</span></Button>
          </div>
        </HCard>
      </section>

      <Panel title="My dashboard" action={
        <Button variant="ghost" aria-expanded={customizing} aria-controls={customizing ? 'whoop-customize' : undefined} onClick={() => setCustomizing((current) => !current)} className="min-h-11 text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
          <RiPencilLine aria-hidden="true" className="size-4" /><span className="text-caption-1-medium">{customizing ? 'Done' : 'Customize'}</span>
        </Button>
      }>
        {customizing && (
          <HCard className="rounded-3xl border border-border-button-default bg-background-primary-default">
            <div id="whoop-customize" className="flex flex-col gap-2">
              <h3 className="text-body-semibold text-text-primary">Choose demo metrics</h3>
              {DASHBOARD_METRICS.map((metric) => (
                <Button key={metric.id} variant="ghost" aria-pressed={visibleMetrics.includes(metric.id)} onClick={() => toggleMetric(metric.id)} className="min-h-11 justify-between rounded-xl px-2 text-start text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                  <span className="text-body-2-medium">{metric.title}</span>
                  <span className="text-caption-1-regular text-text-secondary">{visibleMetrics.includes(metric.id) ? 'Shown' : 'Hidden'}</span>
                </Button>
              ))}
              <Button variant="outline" onClick={() => setVisibleMetrics(metricIds)} className="min-h-11 text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"><span className="text-body-2-medium">Reset dashboard</span></Button>
            </div>
          </HCard>
        )}
        <div className="flex flex-col gap-2">
          {DASHBOARD_METRICS.filter((metric) => visibleMetrics.includes(metric.id)).map((metric) => (
            <Button key={metric.id} variant="secondary" aria-expanded={selectedMetric === metric.id} aria-controls={selectedMetric === metric.id ? 'whoop-metric-detail' : undefined} onClick={() => setSelectedMetric((current) => current === metric.id ? null : metric.id)} className="h-auto min-h-16 min-w-0 justify-start gap-3 rounded-3xl border-border-button-default bg-background-primary-default p-3 text-start text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-background-secondary-default"><RiPulseLine className="size-5" /></span>
              <span className="flex min-w-0 flex-1 flex-col gap-1"><span className="text-headline-semibold tabular-nums">{metricValue(metric.id)} <span className="text-caption-1-regular text-text-secondary">{metric.unit}</span></span><span className="whitespace-normal text-caption-1-regular text-text-secondary">{metric.title}</span></span>
              <RiArrowRightSLine className="size-4 shrink-0 rtl:rotate-180" />
            </Button>
          ))}
        </div>
        {visibleMetrics.length === 0 && <p className="text-body-2-regular text-text-secondary">All demo metrics are hidden. Use Customize to bring them back.</p>}
        {selectedMetricInfo && (
          <HCard className="rounded-3xl border border-border-button-default bg-background-primary-default">
            <div id="whoop-metric-detail" className="flex flex-col gap-2">
              <h3 className="text-headline-semibold text-text-primary">{selectedMetricInfo.title}</h3>
              <p className="text-body-2-regular text-text-secondary">{selectedMetricInfo.description}</p>
              <p className="text-caption-1-medium text-text-secondary">Sample usual range / goal: {selectedMetricInfo.usual}</p>
            </div>
          </HCard>
        )}
      </Panel>

      <Panel title="My plan" action={<span role="status" className="text-caption-1-medium text-text-secondary">{done.length} of {day.plan.length} complete</span>}>
        <HCard className="rounded-3xl border border-border-button-default bg-background-primary-default">
          <div className="flex flex-col gap-2">
            {day.plan.map((item) => (
              <Button key={item.id} variant="ghost" aria-pressed={done.includes(item.id)} onClick={() => togglePlan(item.id)} className="h-auto min-h-14 w-full justify-start gap-3 rounded-xl p-3 text-start text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <span className="grid size-8 shrink-0 place-items-center rounded-full border border-border-button-default bg-background-secondary-default" aria-hidden="true">{done.includes(item.id) && <RiCheckLine className="size-5" />}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-1"><span className="text-body-2-semibold">{item.title}</span><span className="whitespace-normal text-caption-1-regular text-text-secondary">{item.detail}</span></span>
                <span className="sr-only">{done.includes(item.id) ? 'Complete' : 'Not complete'}</span>
              </Button>
            ))}
          </div>
        </HCard>
      </Panel>

      <Panel title="Healthspan">
        <HCard className="whoop-healthspan rounded-3xl border border-border-button-default bg-background-primary-default">
          <div className="flex flex-col gap-4">
            <dl className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <dt className="text-body-2-medium text-text-secondary">WHOOP Age</dt>
                <dd className="text-display-2-semibold text-text-primary tabular-nums">{number.format(day.healthspan.age)} <span className="text-caption-1-regular">years</span></dd>
              </div>
              <div className="flex flex-col gap-2">
                <dt className="text-body-2-medium text-text-secondary">Pace of aging</dt>
                <dd className="text-display-2-semibold text-text-primary tabular-nums">{number.format(day.healthspan.pace)}<span className="text-caption-1-regular">x</span></dd>
              </div>
            </dl>
            <p className="text-caption-1-regular text-text-secondary">Fictional display values, not calculated ages or longevity estimates. WHOOP's proprietary algorithms are not implemented.</p>
          </div>
        </HCard>
      </Panel>

      <Panel title="Daily outlook">
        <HCard className="rounded-3xl border border-border-button-default bg-background-primary-default">
          <p className="text-body-regular text-text-primary">{day.coach}</p>
        </HCard>
      </Panel>
      <p className="text-caption-1-regular text-text-secondary">Reference-inspired preview, not an official WHOOP app or an exact verified reproduction. Mock data is bundled locally and is never saved as personal readings. No account, device connection or network request is needed.</p>
    </div>
    </ViewTransition>
    )}
    {onExit && <nav aria-label="Demo navigation" className="whoop-section-nav fixed inset-x-4 bottom-3 z-30 mx-auto grid max-w-sm grid-cols-5 gap-1 rounded-3xl border border-border-button-default px-2 py-2">
      <Button size="icon" variant="ghost" aria-label="Overview" onClick={() => jumpToSection('Overview')} className="size-11 w-full text-text-primary"><RiHome5Line aria-hidden="true" className="size-5" /></Button>
      <Button size="icon" variant="ghost" aria-label="Recovery" aria-current={detail === 'recovery' ? 'page' : undefined} onClick={() => { if (detail !== 'recovery') openDetail('recovery') }} className="size-11 w-full text-text-primary"><RiHeartLine aria-hidden="true" className="size-5" /></Button>
      <Button size="icon" variant="ghost" aria-label="Healthspan" onClick={() => jumpToSection('Healthspan')} className="size-11 w-full text-text-primary"><RiGroupLine aria-hidden="true" className="size-5" /></Button>
      <Button size="icon" variant="ghost" aria-label="Demo sections" onClick={() => setSheet('menu')} className="size-11 w-full text-text-primary"><RiMenuLine aria-hidden="true" className="size-5" /></Button>
      <Button size="icon" variant="ghost" aria-label="Leave demo for Alifebook" onClick={onExit} className="size-11 w-full text-text-primary"><span className="grid size-7 place-items-center rounded-full border border-border-button-default text-caption-1-semibold">A</span></Button>
    </nav>}
    <HSheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet ? sheetTitles[sheet] : 'Demo detail'}>
      {sheet === 'monitor' && <div className="flex flex-col gap-4"><dl className="grid grid-cols-2 gap-4">{DASHBOARD_METRICS.slice(0, 5).map((metric) => <div key={metric.id}><dt className="text-caption-1-regular text-text-secondary">{metric.title}</dt><dd className="text-headline-semibold text-text-primary">{metricValue(metric.id)} <span className="text-caption-1-regular">{metric.unit}</span></dd></div>)}</dl><p className="text-body-2-regular text-text-secondary">Fictional readings and ranges, not a medical assessment.</p></div>}
      {sheet === 'review' && <p className="text-body-2-regular text-text-secondary">{day.recovery.description} {day.coach}</p>}
      {(sheet === 'activities' || sheet === 'add' || sheet === 'start') && <div className="flex flex-col gap-3">
        <p className="text-body-2-regular text-text-secondary">{sheet === 'activities' ? 'Explore the fictional sessions for this sample day.' : 'Activity-control preview only. Choose a sample to view its details. This demo does not record, start or save workouts.'}</p>
        {visibleActivities.filter((activity) => sheet === 'activities' || activity.kind === 'workout').map((activity) => <Button key={activity.id} variant="secondary" onClick={() => openActivity(activity)} className="min-h-12 justify-between rounded-xl text-text-primary"><span className="text-body-2-medium">{activity.title}</span><RiArrowRightSLine className="size-4 rtl:rotate-180" /></Button>)}
      </div>}
      {sheet === 'activity' && selectedActivity && <div className="flex flex-col gap-3"><h3 className="text-headline-semibold text-text-primary">{selectedActivity.title}</h3><p className="text-body-2-regular text-text-secondary">{selectedActivity.time} / {selectedActivity.duration}</p><p className="text-body-2-medium text-text-primary">{selectedActivity.summary}</p><p className="text-caption-1-regular text-text-secondary">Fictional session. No device recording or saved workout is used.</p></div>}
      {sheet === 'menu' && <div className="flex flex-col gap-2">{(['My dashboard', 'My plan', 'Healthspan'] as const).map((title) => <Button key={title} variant="ghost" onClick={() => jumpToSection(title)} className="min-h-11 justify-between text-text-primary"><span className="text-body-2-medium">{title}</span><RiArrowRightSLine className="size-4" /></Button>)}</div>}
    </HSheet>
    </div>
    </DirectionProvider>
  )
}
