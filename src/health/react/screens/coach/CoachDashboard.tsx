import type { RemixiconComponentType } from '@remixicon/react'
import {
  RiArrowLeftSLine, RiArrowRightSLine, RiBodyScanLine, RiBatteryChargeLine, RiDropLine, RiFireLine, RiFootprintLine, RiHeartPulseLine, RiMoonLine, RiPulseLine, RiRestaurantLine, RiRunLine, RiSparklingLine, RiSunLine,
} from '@remixicon/react'
import { addTransitionType, startTransition, useEffect, useLayoutEffect, useRef, useState, ViewTransition, type ReactNode } from 'react'
import { Button } from '@/components/motion/button/base'
import { cx } from '@/utils/cx'
import { useBackClose } from '@/ui/backStack'
import { HMeter } from '../../ui'
import { useHealthUi } from '../../HealthUi'
import { collectOvernight, type StoredFeed } from '../../../data/overnight'
import { BodyMetricSheet } from './BodyMetricSheet'
import type { ScanKey } from '../../../data/bodyScan'
import { haptics } from '../../../core/haptics'
import { BodyReadings } from './BodyReadings'
import { coachSnapshot, type SnapshotTile } from '../../../data/coachSnapshot'
import type { AppData } from '../../../data/health'

/** The colour and picture of each figure, from the Health palette, so a tile reads as sleep, heart or food before its words are read. */
const LOOK: Record<string, { Icon: RemixiconComponentType; tone: string }> = {
  food: { Icon: RiRestaurantLine, tone: 'var(--h-nutrition)' },
  todayFood: { Icon: RiRestaurantLine, tone: 'var(--h-nutrition)' },
  sleep: { Icon: RiMoonLine, tone: 'var(--h-sleep)' },
  recovery: { Icon: RiBatteryChargeLine, tone: 'var(--h-activity)' },
  strain: { Icon: RiFireLine, tone: 'var(--h-heart)' },
  steps: { Icon: RiFootprintLine, tone: 'var(--h-activity)' },
  water: { Icon: RiDropLine, tone: 'var(--h-water)' },
  activities: { Icon: RiRunLine, tone: 'var(--h-activity)' },
  heart: { Icon: RiHeartPulseLine, tone: 'var(--h-heart)' },
  stress: { Icon: RiPulseLine, tone: 'var(--h-stress)' },
}

const readingButton = 'h-auto min-w-0 whitespace-normal text-text-primary outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring'
const isPillar = (tile: SnapshotTile) => tile.id === 'sleep' || tile.id === 'recovery' || tile.id === 'strain'

function DailyReadings({ data, onAsk, logMeal, canChat }: {
  data: AppData | null; onAsk: (question: string) => void; logMeal: () => void; canChat: boolean
}) {
  const { openSheet } = useHealthUi()
  const { day } = coachSnapshot(data)
  const ask = (question: string) => { haptics.select(); onAsk(question) }
  const hint = canChat ? 'Ask Coach' : 'Set up Coach'
  const reading = (tile: SnapshotTile) => {
    const { Icon, tone } = LOOK[tile.id]
    const pillar = isPillar(tile)
    return (
      <Button key={tile.id} variant="ghost" onClick={() => ask(tile.ask)}
        aria-label={`${tile.label}: ${tile.value === '–' ? '' : `${tile.value}${tile.unit ? ` ${tile.unit}` : ''}, `}${tile.note}. ${hint}.`}
        className={cx(readingButton, 'flex-col justify-start gap-0.5 rounded-2xl px-1 py-1 @min-[19rem]:py-2', !pillar && 'items-start px-2 text-start @min-[19rem]:px-3')}>
        <span className="flex items-center gap-1 text-caption-1-medium text-text-secondary">
          <Icon aria-hidden="true" className="size-4 shrink-0" style={{ color: tone }} />{tile.label}
        </span>
        <span className={cx('tabular-nums', pillar ? 'text-title-3-semibold' : 'text-body-semibold')}>
          {tile.value}{tile.unit && <span className="text-caption-1-medium text-text-secondary">{tile.unit === '%' ? '%' : ` ${tile.unit}`}</span>}
        </span>
        <span className="text-caption-1-regular text-text-secondary">{tile.note}</span>
      </Button>
    )
  }
  return (
    <section aria-label="Your day" className="@container flex flex-col gap-2">
      <div className="coach-prompt grid grid-cols-3 items-stretch rounded-3xl border border-border-button-default bg-background-primary-default px-1 py-1 @min-[19rem]:py-2">
        {day.filter(isPillar).map(reading)}
      </div>
      <section aria-label="Today's goals" className="health-reference-card flex flex-col gap-1 rounded-3xl border border-border-button-default p-2">
        {day.filter((tile) => tile.goal).map((tile) => {
          const { Icon, tone } = LOOK[tile.id]
          const action = tile.id === 'steps' ? { name: 'Start walk', text: 'Walk', run: () => openSheet('walk') }
            : tile.id === 'water' ? { name: 'Log water', text: 'Log', run: () => openSheet('water') }
              : { name: 'Log meal', text: 'Log', run: logMeal }
          const summary = `${tile.label}: ${tile.value === '–' ? tile.note : `${tile.value} of ${tile.goal}${tile.unit ? ` ${tile.unit}` : ''}, ${tile.note}`}`
          return (
            <div key={tile.id} className="flex items-center gap-2">
              <Button variant="ghost" aria-label={`${summary}. ${hint}.`} onClick={() => ask(tile.ask)}
                className={cx(readingButton, 'min-h-12 flex-1 flex-col gap-1.5 rounded-xl px-2 py-1')}>
                <span className="flex w-full flex-wrap items-center justify-between gap-x-1 text-body-2-medium">
                  <span className="flex items-center gap-1"><Icon className="size-4" aria-hidden="true" style={{ color: tone }} />{tile.id === 'steps' ? 'Steps' : tile.label}</span>
                  {tile.value === '–' ? <span className="text-caption-1-regular text-text-secondary">{tile.note}</span> : (
                    <span className="tabular-nums">{tile.value}<span className="text-caption-1-regular text-text-secondary"> / {tile.goal} {tile.unit}</span></span>
                  )}
                </span>
                {tile.fraction != null && <HMeter label={summary} fraction={tile.fraction} tone={tone} />}
              </Button>
              <Button variant="secondary" aria-label={action.name} onClick={action.run}
                className="min-h-11 w-14 shrink-0 rounded-2xl bg-background-secondary-default px-1 text-caption-1-medium text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                {action.text}
              </Button>
            </div>
          )
        })}
      </section>
      <div className="health-reference-card grid grid-cols-2 rounded-3xl border border-border-button-default p-1">
        {day.filter((tile) => !isPillar(tile) && !tile.goal).map(reading)}
      </div>
    </section>
  )
}

const panels = {
  morning: { title: 'Morning note', Icon: RiSunLine },
  day: { title: 'Daily readings', Icon: RiPulseLine },
  body: { title: 'Body & profile', Icon: RiBodyScanLine },
}
type Panel = keyof typeof panels
const transitions = { 'coach-forward': 'coach-forward', 'coach-back': 'coach-back', default: 'none' }

export function CoachDashboard({ data, onAsk, children, logMeal, canChat }: {
  data: AppData | null; onAsk: (question: string) => void; children: ReactNode; logMeal: () => void; canChat: boolean
}) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const [metric, setMetric] = useState<ScanKey | null>(null)
  const [morning, setMorning] = useState<StoredFeed | null>(null)
  const back = useRef<HTMLButtonElement>(null)
  const lastPanel = useRef<Panel | null>(null)
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => { void collectOvernight().then(setMorning) }, [])
  const navigate = (next: Panel | null) => {
    startTransition(() => {
      addTransitionType(next ? 'coach-forward' : 'coach-back')
      setPanel(next)
    })
  }
  useBackClose(!!panel, () => navigate(null))
  useBackClose(!!metric, () => setMetric(null))
  useLayoutEffect(() => {
    if (!panel && !lastPanel.current) return
    const target = panel ? back.current : container.current?.querySelector<HTMLButtonElement>(`[data-panel="${lastPanel.current}"]`)
    target?.focus({ preventScroll: true })
    const main = container.current?.closest('main')
    if (main) main.scrollTop = 0
    lastPanel.current = panel
  }, [panel])

  return (
    <ViewTransition key={panel ?? 'start'} default="none" enter={transitions} exit={transitions}>
      <div ref={container} className={cx('flex flex-col', panel ? 'gap-2' : 'gap-3')}>
        {!panel ? <>
          {children}
          <div className="coach-links flex flex-col divide-y divide-separator-border">
            {(['morning', 'day', 'body'] as const).map((key) => {
              if (key === 'morning' && !morning) return null
              const { title, Icon } = panels[key]
              return (
                <Button key={key} data-panel={key} variant="ghost" onClick={() => navigate(key)}
                  className="h-auto min-h-13 justify-start gap-3 whitespace-normal rounded-none px-2 py-2 text-start text-body-2-medium text-text-primary outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                  <Icon aria-hidden="true" className="size-5 shrink-0 text-text-secondary" />
                  <span>{title}{key === 'morning' && morning && <span className="block text-caption-1-regular text-text-secondary">{morning.feed.headline}</span>}</span>
                  <RiArrowRightSLine aria-hidden="true" className="ms-auto size-5 shrink-0 text-text-secondary rtl:rotate-180" />
                </Button>
              )
            })}
          </div>
        </> : <>
          <div className="flex flex-wrap items-center gap-1">
            <Button ref={back} variant="ghost" size="icon" aria-label="Back to Coach" onClick={() => navigate(null)}
              className="size-11 text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
              <RiArrowLeftSLine aria-hidden="true" className="size-5 rtl:rotate-180" />
            </Button>
            <div>
              <h1 className="text-title-2-semibold text-text-primary">{panels[panel].title}</h1>
              {panel === 'day' && canChat && <p className="text-caption-1-regular text-text-secondary">Tap a value to ask Coach</p>}
            </div>
            {panel === 'day' && (
              <Button aria-label={canChat ? 'Review my day' : 'Set up Coach'}
                onClick={() => canChat ? onAsk('Review my day so far and suggest one next step based on my readings.') : navigate(null)}
                className="ms-auto min-h-11 gap-1 rounded-full px-2 text-caption-1-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <RiSparklingLine aria-hidden="true" className="size-4" />{canChat ? 'Review' : 'Set up'}
              </Button>
            )}
          </div>
          {panel === 'day' && <DailyReadings data={data} onAsk={canChat ? onAsk : () => navigate(null)} logMeal={logMeal} canChat={canChat} />}
          {panel === 'body' && <BodyReadings data={data} onAsk={onAsk} onMetric={setMetric} />}
          {panel === 'morning' && morning && <MorningNote morning={morning} />}
        </>}
        {metric && <BodyMetricSheet k={metric} onClose={() => setMetric(null)} onAsk={onAsk} />}
      </div>
    </ViewTransition>
  )
}

function MorningNote({ morning }: { morning: StoredFeed }) {
  return (
    <section aria-label="Your morning note" className="flex flex-col gap-3 rounded-3xl border border-border-button-default p-4">
      <h2 className="text-body-semibold text-text-primary">{morning.feed.headline}</h2>
      {morning.feed.summary && <p className="text-body-2-regular text-text-secondary">{morning.feed.summary}</p>}
      <ul className="flex flex-col gap-2.5">
        {morning.feed.items.map((i) => (
          <li key={i.title} className="flex gap-2.5 text-body-2-regular text-text-secondary">
            <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: i.tone === 'good' ? 'var(--h-activity)' : i.tone === 'watch' ? 'var(--h-nutrition)' : 'var(--ink-2)' }} />
            <span><b className="text-text-primary">{i.title}.</b> {i.text}</span>
          </li>
        ))}
      </ul>
      {morning.feed.plan.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-2xl bg-surface-2 p-3">
          <p className="text-caption-1-medium text-text-primary">For today</p>
          <ul className="flex list-disc flex-col gap-1 ps-5 text-body-2-regular text-text-secondary">
            {morning.feed.plan.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
      )}
      {morning.feed.tip && <p className="text-body-2-medium text-text-primary">Try: {morning.feed.tip}</p>}
      <p className="text-caption-2-regular text-text-secondary">Written overnight on this phone (beta) · {new Date(morning.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })} · not medical advice</p>
    </section>
  )
}
