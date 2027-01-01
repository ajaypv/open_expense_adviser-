import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { RiArrowDownSLine, RiBarChartLine, RiEditLine, RiEqualizerLine, RiFireLine, RiHeartPulseLine } from '@remixicon/react'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { Button } from '@/components/motion/button/base'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useToday } from '../../../data/useToday'
// Temporarily hidden: Health timeline & Today's plan (uncomment to restore)
// import { HomePager } from '../../../ui/HomePager'
// import { openHomeOn, showHomeView } from '../../../ui/homeView'
import { showHomeView } from '../../../ui/homeView'
import { dayKey } from '../../core/util'
import { nextMilestone } from '../../data/milestones'
import { currentWalking, statsFor, stepGoal } from '../../data/walking'
import { celebrate } from '../body/celebrate'
import { useHealth } from '../HealthProvider'
import { HealthNotice, HomeSkeleton } from '../Notices'
import { FoodAndWater, TodayMealsCard } from './home/FoodAndWater'
import { DeepDive, type DeepKind } from './home/DeepDive'
// Temporarily hidden: Health timeline & Today's plan (uncomment to restore)
// import { HomeTimeline } from './home/HomeTimeline'
import { LayoutSheet } from './home/LayoutSheet'
import { BodyCompCard } from './home/BodyCompCard'
import { LabsSummaryCard } from './home/LabsSummaryCard'
import { LiveVitalsCard } from './home/LiveVitalsCard'
import { WeightCard } from './home/WeightCard'
import { VitalityCard } from './home/VitalityCard'
// Temporarily hidden: Today's plan (uncomment to restore)
// import { NextUp } from './home/NextUp'
import { TodayCard } from './home/TodayCard'
import { OverviewReveal } from './home/OverviewReveal'
import { OverviewQuick } from './home/OverviewQuick'
import { OverviewSnapshot } from './home/OverviewSnapshot'
import { OverviewWeek } from './home/OverviewWeek'
import { ScreenTimeHomeCard } from './home/ScreenTimeHomeCard'
import { SleepPerformanceCard } from './home/SleepPerformanceCard'
import { StrainRecoveryCard } from './home/StrainRecoveryCard'
import { StressMovementCard } from './home/StressMovementCard'
// import { TonightSleepCard } from './home/TonightSleepCard'
// import { MyJournalCard } from './home/MyJournalCard'
// import { homeUi, savedHomeView, saveHomeView, streak, useHomeUi } from './home/homeData'
// import type { HomeView } from './home/homeData'
import { homeUi, streak, useHomeUi } from './home/homeData'
import { homeOrder, useHomeLayout, type HomeKey } from './home/homeLayout'
import './home/overview.css'

const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

function DetailRow({ title, icon: Icon, children }: { title: string; icon: typeof RiBarChartLine; children: ReactNode }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const reveal = (open: boolean) => {
    if (!open) return
    requestAnimationFrame(() => {
      const button = trigger.current
      if (button?.getAttribute('aria-expanded') !== 'true' || button.getBoundingClientRect().top < window.innerHeight / 2) return
      button.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    })
  }
  return (
    <Collapsible onOpenChange={reveal} className="border-t border-separator-border">
      <CollapsibleTrigger asChild>
        <Button ref={trigger} variant="ghost" className="group h-auto min-h-12 w-full scroll-mt-4 justify-start gap-3 whitespace-normal rounded-xl px-3 text-start text-body-2-medium text-text-primary outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring">
          <Icon aria-hidden="true" className="size-5 shrink-0 text-text-secondary" />
          {title}
          <RiArrowDownSLine aria-hidden="true" className="ms-auto size-5 shrink-0 text-text-secondary group-aria-expanded:rotate-180" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="pb-4">{children}</CollapsibleContent>
    </Collapsible>
  )
}

/**
 * Remembers which of the two pages was last open (the Overview or the Timeline), as the old app did. The pager does not say when it
 * changes, but it marks the page that is out of view (`data-rest`) once it has come to rest, so this reads that.
 */
// Temporarily hidden along with HomeTimeline & NextUp (uncomment to restore)
// function useRememberHomeView(box: RefObject<HTMLElement | null>) {
//   useEffect(() => {
//     const el = box.current
//     if (!el || typeof MutationObserver === 'undefined') return
//     const look = () => {
//       const open = el.querySelectorAll('[data-page][data-rest="false"]')
//       if (open.length === 1) saveHomeView(open[0].getAttribute('data-page') as HomeView)
//     }
//     const watch = new MutationObserver(look)
//     watch.observe(el, { subtree: true, attributes: true, attributeFilter: ['data-rest'] })
//     return () => watch.disconnect()
//   }, [box])
// }
void (0 as unknown as RefObject<HTMLElement | null>)

/** A step goal reached or a run of days with meals logged earns a small card, once. */
function useCelebrations(on: boolean, steps: number | null, version: number) {
  useEffect(() => {
    if (!on) return
    const timers: number[] = []
    const attempt = (n: number) => {
      timers.push(
        window.setTimeout(
          () => {
            const m = nextMilestone(streak(), steps, stepGoal(), dayKey(new Date()))
            // Something else is open: try again a little later, up to three times.
            if (m && !celebrate(m) && n < 3) attempt(n + 1)
          },
          n === 0 ? 900 : 2500,
        ),
      )
    }
    attempt(0)
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [on, steps, version])
}

export default function HomeScreen() {
  const { data, version, status } = useHealth()
  const today = useToday()
  const { day } = useHomeUi()
  const layout = useHomeLayout()
  const [deep, setDeep] = useState<DeepKind | null>(null)
  const [editing, setEditing] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  // Temporarily hidden: Health timeline & Today's plan (uncomment to restore)
  // useState(() => {
  //   const saved = savedHomeView()
  //   if (saved !== 'overview') openHomeOn(saved)
  //   return null
  // })
  // useRememberHomeView(box)

  const isToday = dayKey(day) === dayKey(today)
  const steps = data?.byId.get('steps')?.today ?? null
  useCelebrations(isToday, steps, version)

  if (!data) return (
    <div ref={box}>
      {/* Temporarily hidden: Health timeline & Today's plan (uncomment to restore)
      <HomePager
        overview={status === 'starting' || status === 'syncing' ? <HomeSkeleton /> : <HealthNotice />}
        timeline={<HealthNotice />} nextPage={<HealthNotice />}
      />
      */}
      {status === 'starting' || status === 'syncing' ? <HomeSkeleton /> : <HealthNotice />}
    </div>
  )

  const walk = isToday ? currentWalking() : null
  const run = walk ? statsFor(walk.days, stepGoal()).streak : 0
  const shown: Record<HomeKey, ReactNode> = {
    rings: isToday ? <TodayCard data={data} onOpen={setDeep} /> : null,
    monitors: isToday ? <div className="mb-3"><OverviewSnapshot data={data} /></div> : null,
    // The day's own cards (what is left of it, the quick things to log) only make sense for today.
    week: isToday ? <DetailRow title="Weekly trends" icon={RiBarChartLine}><OverviewWeek data={data} /></DetailRow> : null,
    quick: isToday ? <OverviewQuick data={data} /> : null,
    stress: isToday ? <StressMovementCard data={data} /> : null,
    strainRecovery: isToday ? <StrainRecoveryCard data={data} /> : null,
    sleepPerf: isToday ? <SleepPerformanceCard data={data} /> : null,
    vitality: isToday ? <DetailRow title="Score & body age" icon={RiHeartPulseLine}><VitalityCard data={data} /></DetailRow> : null,
    pager: <FoodAndWater day={day} isToday={isToday} />,
    todayMeals: <TodayMealsCard day={day} isToday={isToday} />,
    // Temporarily hidden: Tonight's sleep & My journal (uncomment to restore)
    tonightSleep: null, // isToday ? <TonightSleepCard data={data} /> : null,
    journal: null, // isToday ? <MyJournalCard /> : null,
    screenTime: isToday ? <ScreenTimeHomeCard data={data} /> : null,
    weight: <WeightCard data={data} day={day} />,
    bodyComp: isToday ? <BodyCompCard data={data} /> : null,
    liveVitals: isToday ? <LiveVitalsCard data={data} /> : null,
    labsSummary: isToday ? <LabsSummaryCard /> : null,
    body: null,
  }
  const order = homeOrder(layout)
  const parts = order.filter((k) => shown[k] !== null)

  const pickDay = (date: Date) => {
    homeUi.selectDay(date)
    showHomeView('overview')
  }

  const overview = (
    <DirectionProvider locale="en-US">
      <div className="health-overview ai-scope" dir="ltr">
        <div className="mb-1 flex min-h-11 items-center gap-2 text-text-primary">
          <h1 className="me-auto flex min-w-0 flex-wrap items-baseline gap-x-2">
            {isToday && <span className="text-title-2-semibold text-text-primary">Today</span>}
            <time dateTime={dayKey(day)} className="text-caption-1-medium">{dateLabel.format(day)}</time>
          </h1>
          {run > 0 && <span className="flex items-center gap-1 rounded-full bg-background-primary-default px-2 py-1 text-caption-1-medium"><RiFireLine aria-hidden="true" className="size-4" />{run}<span className="sr-only">-day step streak</span></span>}
          {!isToday && <Button variant="secondary" onClick={() => pickDay(today)} className="min-h-11 rounded-full px-3 text-body-2-medium">Today</Button>}
          <Button variant="ghost" size="icon" aria-label="Customise Home" onClick={() => setEditing(true)} className="size-11 shrink-0 rounded-full text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            <RiEqualizerLine aria-hidden="true" className="size-5" />
          </Button>
        </div>
        {(() => {
          const CORE = new Set<HomeKey>(['rings', 'monitors', 'quick'])
          const firstDashIdx = parts.findIndex((k) => !CORE.has(k))
          return parts.map((k, idx) => (
            <div key={k}>
              {idx === firstDashIdx && (
                <div className="mt-4 mb-2.5 flex items-center justify-between px-0.5">
                  <h2 className="text-title-3-semibold text-text-primary">My Dashboard</h2>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-text-secondary hover:text-text-primary active:scale-95 transition"
                  >
                    Customize
                    <RiEditLine aria-hidden="true" className="size-3.5" />
                  </button>
                </div>
              )}
              <OverviewReveal stagger={k === 'rings'}>{shown[k]}</OverviewReveal>
            </div>
          ))
        })()}
        {parts.length === 0 && <Button variant="secondary" onClick={() => setEditing(true)} className="min-h-12 w-full rounded-xl text-body-2-medium">Add sections to Home</Button>}
      </div>
    </DirectionProvider>
  )

  return (
    <div ref={box}>
      {/* Temporarily hidden: Health timeline & Today's plan (uncomment to restore)
      <HomePager nextPage={<NextUp data={data} />} nextLabel="Next" overview={overview} timeline={<HomeTimeline data={data} today={today} onPickDay={pickDay} />} />
      */}
      {overview}
      {deep && <DeepDive kind={deep} data={data} onClose={() => setDeep(null)} />}
      {editing && <LayoutSheet onClose={() => setEditing(false)} />}
    </div>
  )
}
