/**
 * Home: the three daily readings, then (in the order the
 * person chose) the day's activities, dashboard, food and water, and body explorer. Each thing is here once: the daily check-in is
 * on the Next page, and the detail of heart, sleep and activity is in their own tabs. A switch at the top turns it into the Timeline: the last 30
 * days down a line of dots. Everything below the strip is for the day picked in it. The parts are in `home/`.
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { DirectionProvider } from '@/components/foundations/direction/direction'
import { Button } from '@/components/motion/button/base'
import { useToday } from '../../../data/useToday'
import { HomePager } from '../../../ui/HomePager'
import { openHomeOn, showHomeView } from '../../../ui/homeView'
import { dayKey } from '../../core/util'
import { nextMilestone } from '../../data/milestones'
import { stepGoal } from '../../data/walking'
// Hidden for now: the small body preview beside the tabs.
// import { BodyMini } from '../body/BodyMini'
// import { useBodyDock } from '../body/bodyDock' // only the hidden body preview used it
import { celebrate } from '../body/celebrate'
import { useHealth } from '../HealthProvider'
import { Note } from '../kit'
import { HealthNotice, HomeSkeleton } from '../Notices'
import { FoodAndWater } from './home/FoodAndWater'
import { DeepDive, type DeepKind } from './home/DeepDive'
// import { HomeHero } from './home/HomeHero' // Your body today: commented out for now
import { HomeTimeline } from './home/HomeTimeline'
import { LayoutSheet } from './home/LayoutSheet'
import { WeightCard } from './home/WeightCard'
import { VitalityCard } from './home/VitalityCard'
import { NextUp } from './home/NextUp'
import { TodayCard } from './home/TodayCard'
import { OverviewReveal } from './home/OverviewReveal'
import { OverviewQuick } from './home/OverviewQuick'
import { OverviewWeek } from './home/OverviewWeek'
import { homeUi, savedHomeView, saveHomeView, streak, useHomeUi } from './home/homeData'
import type { HomeView } from './home/homeData'
import { homeOrder, useHomeLayout, type HomeKey } from './home/homeLayout'
import './home/overview.css'


/**
 * Remembers which of the two pages was last open (the Overview or the Timeline), as the old app did. The pager does not say when it
 * changes, but it marks the page that is out of view (`data-rest`) once it has come to rest, so this reads that.
 */
function useRememberHomeView(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = box.current
    if (!el || typeof MutationObserver === 'undefined') return
    const look = () => {
      // At rest exactly one page is not marked as out of view: that is the one that is open. (While the pages move, none is marked.)
      const open = el.querySelectorAll('[data-page][data-rest="false"]')
      if (open.length === 1) saveHomeView(open[0].getAttribute('data-page') as HomeView)
    }
    const watch = new MutationObserver(look)
    watch.observe(el, { subtree: true, attributes: true, attributeFilter: ['data-rest'] })
    return () => watch.disconnect()
  }, [box])
}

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
  // const dockOpen = useBodyDock() // only the hidden body preview used it
  const [deep, setDeep] = useState<DeepKind | null>(null)
  const [editing, setEditing] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  // Home opens on the page that was last open (set before the pager is made, so it does not slide there).
  useState(() => {
    const saved = savedHomeView()
    if (saved !== 'overview') openHomeOn(saved)
    return null
  })
  useRememberHomeView(box)

  const isToday = dayKey(day) === dayKey(today)
  const steps = data?.byId.get('steps')?.today ?? null
  useCelebrations(isToday, steps, version)

  if (!data) return (
    <div ref={box}>
      {/* Your body today (HomeHero) is commented out for now: {homeOrder(layout).includes('body') && <HomeHero />} */}
      <HomePager
        // beside={homeOrder(layout).includes('body') && !dockOpen ? <BodyMini /> : undefined}
        overview={status === 'starting' || status === 'syncing' ? <HomeSkeleton /> : <HealthNotice />}
        timeline={<HealthNotice />} nextPage={<HealthNotice />}
      />
    </div>
  )

  const shown: Record<HomeKey, ReactNode> = {
    rings: isToday ? <TodayCard data={data} onOpen={setDeep} /> : null,
    // The day's own cards (what is left of it, the quick things to log) only make sense for today.
    week: isToday ? <OverviewWeek data={data} /> : null,
    quick: isToday ? <OverviewQuick data={data} /> : null,
    vitality: isToday ? <VitalityCard data={data} /> : null,
    pager: <FoodAndWater />,
    weight: <WeightCard data={data} />,
    // Your body today is commented out for now: body: <HomeHero />,
    body: null,
  }
  const order = homeOrder(layout)
  const parts = order.filter((k) => shown[k] !== null)
  // const showBody = order.includes('body') // only the hidden body preview used it

  const pickDay = (date: Date) => {
    homeUi.selectDay(date)
    showHomeView('overview')
  }

  const overview = (
    <DirectionProvider locale="en-US">
      <div className="health-overview" dir="ltr">
        {parts.map((k) => (
          k === 'pager' ? <div key={k}>{shown[k]}</div> : <OverviewReveal key={k} stagger={k === 'rings'}>{shown[k]}</OverviewReveal>
        ))}
        {parts.length === 0 && <Note className="mt-4">No data found in this range yet. Make sure your watch or fitness app is writing to Health Connect, then refresh.</Note>}
        <Button variant="secondary" onClick={() => setEditing(true)} className="health-overview-press mx-auto mt-5 flex min-h-11 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"><span className="text-body-2-semibold">Customise Home</span></Button>
      </div>
    </DirectionProvider>
  )

  return (
    <div ref={box}>
      {/* Keep the body shortcut available while the daily readings lead the overview. */}
      {/* The small body preview beside the tabs is hidden for now: beside={showBody && !dockOpen ? <BodyMini /> : undefined} */}
      <HomePager nextPage={<NextUp data={data} />} nextLabel="Next" overview={overview} timeline={<HomeTimeline data={data} today={today} onPickDay={pickDay} />} />
      {deep && <DeepDive kind={deep} data={data} onClose={() => setDeep(null)} />}
      {editing && <LayoutSheet onClose={() => setEditing(false)} />}
    </div>
  )
}
