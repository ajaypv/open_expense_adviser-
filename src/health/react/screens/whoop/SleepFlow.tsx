import { addTransitionType, startTransition, useCallback, useLayoutEffect, useRef, useState, ViewTransition, type CSSProperties, type ReactNode } from 'react'
import { RiArrowLeftLine, RiArrowLeftSLine, RiArrowRightLine, RiArrowRightSLine, RiHotelBedLine, RiInformationLine, RiMoonLine, RiPencilLine, RiPulseLine, RiTimeLine } from '@remixicon/react'
import { Button } from '@/components/motion/button/base'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/motion/tabs'
import { WheelPicker } from '@/components/motion/wheel-picker'
import { DonutChart, DonutChartPlot } from '@/components/charts/donut-chart'
import { LineChart, LineChartPlot, LineChartTooltip } from '@/components/charts/line-chart'
import { useBackClose } from '@/ui/backStack'
import { HCard, HSheet } from '../../ui'
import type { MockSleepWindow, WhoopMockDay } from './mockData'
import { ReferenceGauge } from '../../kit/ReferenceGauge'
import { formatSleepClock, formatSleepMinutes, sleepMetricValue, sleepQuality, sleepTrend, sleepWindowMinutes, SLEEP_METRICS, STAGE_NAMES, type SleepContributorId, type SleepMetricId, type SleepQuality, type SleepRange } from './sleepData'
import './whoop.css'

export type SleepEntry = 'pillar' | 'session'
type Page = { kind: 'pillar' } | { kind: 'session' } | { kind: 'trend'; metric: SleepMetricId }
type Overlay = { kind: 'info'; metric: SleepMetricId } | { kind: 'edit' } | { kind: 'delete' } | null
const formatNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const minutes = Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, '0'))
const cardClass = 'rounded-3xl border border-border-button-default bg-background-primary-default'
const contributors = [
  { id: 'hours', Icon: RiMoonLine },
  { id: 'consistency', Icon: RiTimeLine },
  { id: 'efficiency', Icon: RiHotelBedLine },
  { id: 'stress', Icon: RiPulseLine },
] satisfies { id: SleepContributorId; Icon: typeof RiMoonLine }[]
const qualities: SleepQuality[] = ['poor', 'sufficient', 'optimal']

export function whoopScrollContainer(element: HTMLElement): HTMLElement {
  const main = element.closest('main')
  return main && getComputedStyle(main).overflowY === 'auto' ? main : document.documentElement
}

function SleepPage({ title, backLabel, onBack, onEnter, headerAction, style, children }: {
  title: string; backLabel: string; onBack: () => void; onEnter: (element: HTMLDivElement) => void; headerAction?: ReactNode; style: CSSProperties; children: ReactNode
}) {
  const root = useRef<HTMLDivElement>(null)
  useBackClose(true, onBack)
  useLayoutEffect(() => {
    if (root.current) onEnter(root.current)
  }, [onEnter])
  return (
    <ViewTransition default="none"
      enter={{ 'whoop-forward': 'whoop-forward', 'whoop-back': 'whoop-back', 'whoop-lateral': 'whoop-reveal', default: 'none' }}
      exit={{ 'whoop-forward': 'whoop-forward', 'whoop-back': 'whoop-back', 'whoop-lateral': 'whoop-still', default: 'none' }}>
      <div ref={root} style={style} className="whoop-sleep ai-scope flex flex-col gap-4 bg-background-secondary-default pb-28">
        <header className="flex items-center justify-between gap-3">
          <Button size="icon" variant="ghost" aria-label={backLabel} onClick={onBack} className="size-11 shrink-0 text-text-primary">
            <RiArrowLeftLine aria-hidden="true" className="size-5 rtl:rotate-180" />
          </Button>
          <h1 data-sleep-heading tabIndex={-1} className="min-w-0 flex-1 text-center text-body-semibold uppercase text-text-primary outline-none">{title}</h1>
          {headerAction ?? <span aria-hidden="true" className="size-11 shrink-0" />}
        </header>
        {children}
        <p className="text-caption-1-regular text-text-secondary">Offline mock data. Reference-informed structure; exact signed-in layout and motion are not yet visually verified.</p>
      </div>
    </ViewTransition>
  )
}

function QualityMarks({ quality }: { quality: SleepQuality }) {
  return <span aria-hidden="true" data-quality={quality} className="whoop-sleep-quality inline-flex w-12 shrink-0 gap-1"><span className="h-1 flex-1 rounded-sm" /><span className="h-1 flex-1 rounded-sm" /><span className="h-1 flex-1 rounded-sm" /></span>
}

function SleepContributor({ day, id, Icon, onClick }: { day: WhoopMockDay; id: SleepContributorId; Icon: typeof RiMoonLine; onClick: () => void }) {
  const value = sleepMetricValue(day, id)
  const quality = sleepQuality(id, value)
  return (
    <Button data-sleep-focus={`metric-${id}`} variant="ghost" onClick={onClick} className="h-auto min-h-16 w-full justify-between gap-3 whitespace-normal rounded-none px-0 py-3 text-start text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring">
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <Icon aria-hidden="true" className="size-5 shrink-0 text-text-secondary" />
        <span className="text-caption-1-semibold uppercase">{SLEEP_METRICS[id].title}</span>
      </span>
      <span className="flex shrink-0 items-center gap-3">
        <QualityMarks quality={quality} />
        <span className="min-w-12 text-end text-headline-bold tabular-nums">{formatNumber.format(value)}%</span>
        <span className="sr-only">{quality}. View explanation.</span>
      </span>
    </Button>
  )
}

function MetricButton({ day, id, onClick }: { day: WhoopMockDay; id: SleepMetricId; onClick: () => void }) {
  const metric = SLEEP_METRICS[id]
  return (
    <Button data-sleep-focus={`metric-${id}`} variant="secondary" onClick={onClick} className="h-auto min-h-20 w-full justify-between gap-3 whitespace-normal rounded-xl border-border-button-default bg-background-primary-default px-4 py-3 text-start text-text-primary">
      <span className="flex flex-col gap-1">
        <span className="text-body-2-medium">{metric.title}</span>
        <span className="text-caption-1-regular text-text-secondary">{id === 'hours' ? `Sleep needed: ${day.sleep.need}` : metric.comparison}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <span className="text-headline-semibold tabular-nums">{formatNumber.format(sleepMetricValue(day, id))}<span className="text-caption-1-regular"> {metric.unit}</span></span>
        <RiInformationLine aria-hidden="true" className="size-4 text-foreground-icon-secondary" />
      </span>
    </Button>
  )
}

function TimeWheels({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <fieldset className="min-w-0 flex-1">
      <legend className="mb-2 text-body-2-semibold text-text-primary">{label}</legend>
      <div dir="ltr" className="flex items-center gap-1">
        <WheelPicker aria-label={`${label} hour`} options={hours} value={String(Math.floor(value / 60)).padStart(2, '0')} onValueChange={(hour) => onChange(Number(hour) * 60 + value % 60)} className="min-w-0 flex-1" />
        <span aria-hidden="true" className="text-body-semibold text-text-primary">:</span>
        <WheelPicker aria-label={`${label} minute`} options={minutes} value={String(value % 60).padStart(2, '0')} onValueChange={(minute) => onChange(Math.floor(value / 60) * 60 + Number(minute))} className="min-w-0 flex-1" />
      </div>
    </fieldset>
  )
}

export default function SleepFlow({ day, days, today, dayLabel, entry, sessionWindow, style, onExit, onDayChange, hasPrevious, hasNext, onSave, onDelete, onRestore }: {
  day: WhoopMockDay; days: readonly WhoopMockDay[]; today: Date; dayLabel: string; entry: SleepEntry; sessionWindow: MockSleepWindow | null
  style: CSSProperties
  onExit: () => void; onDayChange: (offset: number) => void; hasPrevious: boolean; hasNext: boolean
  onSave: (window: MockSleepWindow) => void; onDelete: () => void; onRestore: () => void
}) {
  const [pages, setPages] = useState<Page[]>([entry === 'pillar' ? { kind: 'pillar' } : { kind: 'session' }])
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [range, setRange] = useState<SleepRange>('week')
  const [draft, setDraft] = useState<MockSleepWindow>(() => sessionWindow ?? day.sleep.session)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const page = pages[pages.length - 1]
  const pageKey = page.kind === 'trend' ? `trend-${page.metric}` : page.kind
  const currentRoot = useRef<HTMLDivElement | null>(null)
  const returning = useRef(false)
  const positions = useRef(new Map<string, { scroll: number; focus: string | null }>())
  const session = day.sleep.session
  const timeInBed = sleepWindowMinutes(session.bedtime, session.wakeTime)
  const recordedCategories = session.stageSamples.map((_, index) => formatSleepClock(session.bedtime + index * timeInBed / (session.stageSamples.length - 1)))
  const edited = sessionWindow !== null && (sessionWindow.bedtime !== session.bedtime || sessionWindow.wakeTime !== session.wakeTime)
  const trend = page.kind === 'trend' ? sleepTrend(day, page.metric, range, today, days) : null
  const onEnter = useCallback((element: HTMLDivElement) => {
    currentRoot.current = element
    const saved = returning.current ? positions.current.get(pageKey) : undefined
    whoopScrollContainer(element).scrollTop = saved?.scroll ?? 0
    const heading = element.querySelector<HTMLElement>('[data-sleep-heading]')
    const target = saved?.focus ? element.querySelector<HTMLElement>(`[data-sleep-focus="${saved.focus}"]`) : null
    const focusTarget = target ?? heading
    focusTarget?.focus({ preventScroll: true })
    returning.current = false
  }, [pageKey])

  function rememberPosition(focus?: string) {
    const root = currentRoot.current
    if (root) positions.current.set(pageKey, { scroll: whoopScrollContainer(root).scrollTop, focus: focus ?? document.activeElement?.getAttribute('data-sleep-focus') ?? null })
  }

  function navigate(next: Page, focus?: string) {
    rememberPosition(focus)
    startTransition(() => {
      addTransitionType('whoop-forward')
      setPages((previous) => previous[previous.length - 1].kind === next.kind ? previous : [...previous, next])
    })
  }

  function back() {
    if (pages.length === 1) return onExit()
    returning.current = true
    startTransition(() => {
      addTransitionType('whoop-back')
      setPages((previous) => previous.slice(0, -1))
    })
  }

  function openEditor() {
    if (!sessionWindow) return
    setDraft({ bedtime: sessionWindow.bedtime, wakeTime: sessionWindow.wakeTime })
    setError('')
    setOverlay({ kind: 'edit' })
  }

  function save() {
    const duration = sleepWindowMinutes(draft.bedtime, draft.wakeTime)
    if (duration < session.asleepMinutes) {
      setError(`Time in bed must cover the recorded ${day.sleep.duration} asleep. Times run forward across midnight.`)
      return
    }
    onSave(draft)
    setOverlay(null)
    setNotice('Mock time window saved. Recorded stages, scores and trends are unchanged; no reprocessing is simulated.')
  }

  const selectedDate = new Date(today)
  selectedDate.setDate(selectedDate.getDate() - day.daysAgo)
  const shortDay = day.daysAgo === 0 ? 'Today' : day.daysAgo === 1 ? 'Yesterday' : new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(selectedDate)
  const title = page.kind === 'pillar' ? shortDay : page.kind === 'session' ? 'Sleep details' : SLEEP_METRICS[page.metric].title
  const performanceQuality = sleepQuality('performance', day.scores.sleep)
  const stageSegments = [
    { id: 'deep', name: 'Deep', value: session.deepMinutes, color: 'var(--chart-1)' },
    { id: 'rem', name: 'REM', value: session.remMinutes, color: 'var(--chart-2)' },
    { id: 'light', name: 'Light', value: session.asleepMinutes - session.deepMinutes - session.remMinutes, color: 'var(--chart-3)' },
    { id: 'awake', name: 'Awake', value: timeInBed - session.asleepMinutes, color: 'var(--chart-4)' },
  ]

  return (
    <>
      <SleepPage key={pageKey} title={title} backLabel={pages.length > 1 ? 'Back to previous Sleep screen' : 'Back to WHOOP Home'} onBack={back} onEnter={onEnter} style={style}
        headerAction={page.kind === 'pillar' ? <Button data-sleep-focus="metric-performance" size="icon" variant="ghost" aria-label="About mock Sleep Performance" onClick={() => setOverlay({ kind: 'info', metric: 'performance' })} className="size-11 shrink-0 text-text-secondary"><RiInformationLine aria-hidden="true" className="size-5" /></Button> : undefined}>
        {page.kind !== 'pillar' && <p className="text-caption-1-medium text-text-secondary">{dayLabel} / mock recording</p>}
        {notice && <p role="status" className="rounded-xl bg-background-primary-default p-3 text-body-2-regular text-text-primary">{notice}</p>}
        {page.kind === 'pillar' && <div className="flex items-center justify-between gap-2" role="group" aria-label="Sleep sample day">
          <Button size="icon" variant="ghost" aria-label="Previous sleep day" disabled={!hasPrevious} onClick={() => onDayChange(1)} className="size-11 shrink-0 text-text-secondary"><RiArrowLeftSLine aria-hidden="true" className="size-5 rtl:rotate-180" /></Button>
          <p className="text-center text-caption-1-medium text-text-secondary">{new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric' }).format(selectedDate)} <span className="text-caption-2-regular">/ MOCK DATA</span></p>
          <Button size="icon" variant="ghost" aria-label="Next sleep day" disabled={!hasNext} onClick={() => onDayChange(-1)} className="size-11 shrink-0 text-text-secondary"><RiArrowRightSLine aria-hidden="true" className="size-5 rtl:rotate-180" /></Button>
        </div>}
        {!sessionWindow ? (
          <HCard className={cardClass}>
            <div className="flex flex-col gap-3">
              <h2 className="text-headline-semibold text-text-primary">No mock sleep recorded</h2>
              <p className="text-body-2-regular text-text-secondary">This sample session was deleted locally. Nothing was removed from WHOOP or your real health data.</p>
              <Button variant="outline" onClick={() => { onRestore(); setNotice('Original mock sleep restored.') }}><span className="text-body-2-medium">Restore mock sleep</span></Button>
            </div>
          </HCard>
        ) : page.kind === 'pillar' ? (
          <>
            <section aria-label="Sleep performance" className="flex flex-col items-center gap-3 py-2">
              <ReferenceGauge value={day.scores.sleep} color="var(--chart-1)" label="Sleep performance" />
              <QualityMarks quality={performanceQuality} />
              <span className="sr-only">{performanceQuality}</span>
            </section>
            <HCard className="whoop-sleep-contributors rounded-3xl border border-border-button-default bg-background-primary-default">
              <section aria-label="Sleep contributors">
                <h2 className="sr-only">Sleep contributors</h2>
                <div className="divide-y divide-separator-border">
                  {contributors.map(({ id, Icon }) => <SleepContributor key={id} day={day} id={id} Icon={Icon} onClick={() => setOverlay({ kind: 'info', metric: id })} />)}
                </div>
                <div aria-label="Sleep quality legend" className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-xl bg-background-secondary-default px-3 py-3">
                  {qualities.map((quality) => <span key={quality} className="flex items-center gap-2 text-caption-1-medium capitalize text-text-secondary"><span aria-hidden="true" data-quality={quality} className="whoop-sleep-key h-1 w-3 rounded-sm" />{quality}</span>)}
                </div>
              </section>
            </HCard>
            <HCard className="whoop-sleep-insight rounded-3xl border border-border-button-default bg-background-primary-default">
              <div className="flex flex-col gap-3">
                <p className="text-body-2-medium text-text-primary">This mock night's Sleep Performance is {performanceQuality}. Explore the recording and compare the contributors behind this fictional score.</p>
                <Button data-sleep-focus="session-insight" variant="ghost" onClick={() => navigate({ kind: 'session' }, 'session-insight')} className="h-auto min-h-11 justify-start gap-2 whitespace-normal rounded-xl px-0 text-text-primary"><span className="text-caption-1-bold uppercase">Dive into my sleep</span><RiArrowRightLine aria-hidden="true" className="size-5 shrink-0 rtl:rotate-180" /></Button>
              </div>
            </HCard>
            <section aria-label="Last night's sleep" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-headline-semibold text-text-primary">Last night's sleep</h2>
                <Button data-sleep-focus="edit-session" variant="ghost" onClick={openEditor} className="min-h-11 gap-2 px-2 text-text-primary"><span className="text-caption-1-semibold uppercase">Edit</span><RiPencilLine aria-hidden="true" className="size-4" /></Button>
              </div>
              <Button data-sleep-focus="session" variant="secondary" onClick={() => navigate({ kind: 'session' }, 'session')} className="h-auto min-h-20 justify-between gap-3 whitespace-normal rounded-3xl border-border-button-default bg-background-primary-default p-4 text-start text-text-primary">
                <RiMoonLine aria-hidden="true" className="size-6 shrink-0 text-text-secondary" />
                <span className="flex min-w-0 flex-1 flex-col gap-1"><span className="text-title-2-semibold">{day.sleep.duration}</span><span className="text-caption-1-regular text-text-secondary">{formatSleepClock(sessionWindow.bedtime)} - {formatSleepClock(sessionWindow.wakeTime)}{edited ? ' / edited window' : ''}</span><span className="text-caption-1-regular text-text-secondary">{day.sleep.need} needed</span></span>
                <RiArrowRightSLine aria-hidden="true" className="size-5 shrink-0 rtl:rotate-180" />
              </Button>
            </section>
          </>
        ) : page.kind === 'session' ? (
          <>
            <HCard className={cardClass}>
              <div className="flex flex-col gap-3">
                <h2 className="text-title-2-semibold text-text-primary">{day.sleep.duration} asleep</h2>
                <p className="text-body-regular text-text-primary">{formatSleepClock(sessionWindow.bedtime)} - {formatSleepClock(sessionWindow.wakeTime)}</p>
                <p className="text-body-2-regular text-text-secondary">{formatSleepMinutes(sleepWindowMinutes(sessionWindow.bedtime, sessionWindow.wakeTime))} in bed{edited ? ' (edited locally)' : ''}</p>
                <Button variant="outline" onClick={openEditor}><span className="text-body-2-medium">Edit time in bed</span></Button>
              </div>
            </HCard>
            <HCard className={cardClass}>
              <Tabs defaultValue="stages" variant="segment">
                <TabsList aria-label="Sleep recording chart"><TabsTrigger value="stages"><span className="text-body-2-medium">Sleep stages</span></TabsTrigger><TabsTrigger value="heart"><span className="text-body-2-medium">Heart rate</span></TabsTrigger></TabsList>
                <TabsContent value="stages">
                  <LineChart categories={recordedCategories} series={[{ id: 'stages', name: 'Stage', values: session.stageSamples, color: 'var(--chart-1)' }]} curve="step" domain={[0, 3]} formatValue={(value) => STAGE_NAMES[Math.round(value)]} formatTick={(value) => Number.isInteger(value) ? STAGE_NAMES[value] : ''} label="Original mock sleep stages">
                    <LineChartPlot height={192} /><LineChartTooltip />
                  </LineChart>
                </TabsContent>
                <TabsContent value="heart">
                  <LineChart categories={recordedCategories} series={[{ id: 'heart', name: 'Heart rate', values: session.heartRateSamples, color: 'var(--chart-1)' }]} formatValue={(value) => `${formatNumber.format(value)} bpm`} label="Original mock overnight heart rate">
                    <LineChartPlot height={192} /><LineChartTooltip />
                  </LineChart>
                </TabsContent>
              </Tabs>
              <p className="mt-3 text-caption-1-regular text-text-secondary">Original mock recording, {formatSleepClock(session.bedtime)} - {formatSleepClock(session.wakeTime)}. Sampled stages are illustrative. Editing the time window does not change this recording.</p>
            </HCard>
            <HCard className={cardClass}>
              <div className="flex flex-col gap-3">
                <h2 className="text-headline-semibold text-text-primary">Time in each stage</h2>
                <div className="mx-auto w-36"><DonutChart segments={stageSegments} activeId={null}><DonutChartPlot className="pointer-events-none" /></DonutChart></div>
                <dl className="flex flex-col gap-3">
                  {stageSegments.map((stage) => <div key={stage.id} className="flex justify-between gap-3"><dt className="text-body-2-regular text-text-secondary">{stage.name}</dt><dd className="text-body-2-semibold text-text-primary">{formatSleepMinutes(stage.value)}</dd></div>)}
                </dl>
              </div>
            </HCard>
            <section aria-label="Sleep session metrics" className="flex flex-col gap-3">
              <h2 className="text-headline-semibold text-text-primary">Key metrics</h2>
              {(['efficiency', 'latency', 'wakes', 'respiratory'] satisfies SleepMetricId[]).map((id) => <MetricButton key={id} day={day} id={id} onClick={() => setOverlay({ kind: 'info', metric: id })} />)}
            </section>
            <Button variant="outline" onClick={() => setOverlay({ kind: 'delete' })} className="text-text-error-primary"><span className="text-body-2-medium">Delete mock sleep</span></Button>
          </>
        ) : trend && (
          <HCard className={cardClass}>
            <div className="flex flex-col gap-4">
              <p className="text-title-1-semibold text-text-primary tabular-nums">{formatNumber.format(sleepMetricValue(day, page.metric))} <span className="text-body-2-regular">{SLEEP_METRICS[page.metric].unit}</span></p>
              <Tabs<SleepRange> value={range} onValueChange={setRange} variant="segment">
                <TabsList aria-label="Sleep trend period"><TabsTrigger value="week"><span className="text-body-2-medium">Week</span></TabsTrigger><TabsTrigger value="month"><span className="text-body-2-medium">Month</span></TabsTrigger><TabsTrigger value="six-months"><span className="text-body-2-medium">6 months</span></TabsTrigger></TabsList>
              </Tabs>
              <LineChart categories={trend.categories} series={[{ id: page.metric, name: SLEEP_METRICS[page.metric].title, values: trend.values, color: 'var(--chart-1)' }]} formatValue={(value) => `${formatNumber.format(value)} ${SLEEP_METRICS[page.metric].unit}`} label={`Mock ${SLEEP_METRICS[page.metric].title} trend`}>
                <LineChartPlot height={220} /><LineChartTooltip />
              </LineChart>
              <p className="text-body-2-regular text-text-secondary">{SLEEP_METRICS[page.metric].description}</p>
              <p className="text-caption-1-regular text-text-secondary">{range === 'six-months' ? '26 fictional weekly samples, not calculated weekly averages.' : 'Fictional daily history, not recorded measurements.'} Dates are relative to the selected sample day.</p>
            </div>
          </HCard>
        )}
      </SleepPage>
      <HSheet open={overlay !== null} onClose={() => setOverlay(null)} title={overlay?.kind === 'info' ? SLEEP_METRICS[overlay.metric].title : overlay?.kind === 'edit' ? 'Edit time in bed' : 'Delete mock sleep'}>
        {overlay?.kind === 'info' ? (
          <div className="flex flex-col gap-4">
            <p className="text-body-regular text-text-primary">{SLEEP_METRICS[overlay.metric].description}</p>
            <p className="text-body-2-regular text-text-secondary">{SLEEP_METRICS[overlay.metric].comparison}</p>
            <Button variant="outline" onClick={() => { const metric = overlay.metric; setOverlay(null); setRange('week'); navigate({ kind: 'trend', metric }, `metric-${metric}`) }}><span className="text-body-2-medium">View trend</span></Button>
          </div>
        ) : overlay?.kind === 'edit' ? (
          <div className="ai-scope flex flex-col gap-4">
            <p className="text-body-2-regular text-text-secondary">24-hour time. Changes affect this fictional time window only; recorded scores and stages are not recalculated.</p>
            <div className="flex flex-wrap gap-4">
              <TimeWheels label="Bed time" value={draft.bedtime} onChange={(bedtime) => { setDraft((previous) => ({ ...previous, bedtime })); setError('') }} />
              <TimeWheels label="Wake up time" value={draft.wakeTime} onChange={(wakeTime) => { setDraft((previous) => ({ ...previous, wakeTime })); setError('') }} />
            </div>
            {error && <p role="alert" className="text-body-2-regular text-text-error-primary">{error}</p>}
            <Button onClick={save}><span className="text-body-2-medium">Save mock times</span></Button>
            <Button variant="ghost" onClick={() => setOverlay(null)}><span className="text-body-2-medium">Cancel</span></Button>
          </div>
        ) : overlay?.kind === 'delete' ? (
          <div className="flex flex-col gap-4">
            <p className="text-body-regular text-text-primary">Delete this fictional sleep from the current demo? Real health data is never changed. You can restore the sample from Sleep.</p>
            <Button variant="outline" onClick={() => { onDelete(); setOverlay(null); setNotice('Mock sleep deleted for this day.') }} className="text-text-error-primary"><span className="text-body-2-medium">Delete mock sleep</span></Button>
            <Button variant="ghost" onClick={() => setOverlay(null)}><span className="text-body-2-medium">Cancel</span></Button>
          </div>
        ) : null}
      </HSheet>
    </>
  )
}
