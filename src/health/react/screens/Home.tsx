/**
 * Home: the 3D body preview at the very top (open with the app, then minimised beside Refresh), the week strip, then (in the order the
 * person chose) the daily metrics, food and water, the AI read of the day and the meals logged. Each thing is here once: the daily check-in is
 * on the Next page, and the detail of heart, sleep and activity is in their own tabs. A switch at the top turns it into the Timeline: the last 30
 * days down a line of dots. Everything below the strip is for the day picked in it. The parts are in `home/`.
 */
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useToday } from '../../../data/useToday'
import { HomePager } from '../../../ui/HomePager'
import { openHomeOn, showHomeView, useHomeTabsSlot } from '../../../ui/homeView'
import { dayKey } from '../../core/util'
import { nextMilestone } from '../../data/milestones'
import { stepGoal } from '../../data/walking'
import { BodyMini } from '../body/BodyMini'
import { useBodyDock } from '../body/bodyDock'
import { celebrate } from '../body/celebrate'
import { useHealth } from '../HealthProvider'
import { Note } from '../kit'
import { HealthNotice, HomeSkeleton } from '../Notices'
import { DayLine } from './home/DayLine'
import { FoodAndWater } from './home/FoodAndWater'
import { DeepDive, type DeepKind } from './home/DeepDive'
import { HomeHero } from './home/HomeHero'
import { HomeTimeline } from './home/HomeTimeline'
import { LayoutSheet } from './home/LayoutSheet'
import { WeightCard } from './home/WeightCard'
import { VitalityCard } from './home/VitalityCard'
import { NextUp } from './home/NextUp'
import { OverviewRings } from './home/OverviewRings'
import { OverviewReveal } from './home/OverviewReveal'
import { OverviewQuick } from './home/OverviewQuick'
import { OverviewToday } from './home/OverviewToday'
import { OverviewUpNext } from './home/OverviewUpNext'
import { OverviewWeek } from './home/OverviewWeek'
import { homeUi, savedHomeView, saveHomeView, streak, useHomeUi } from './home/homeData'
import type { HomeView } from './home/homeData'
import { homeOrder, useHomeLayout, type HomeKey } from './home/homeLayout'
import './home/overview.css'

const overviewDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
const JournalView = lazy(() => import('./home/JournalView'))
const journalPage = <Suspense fallback={<p role="status" className="mt-5 text-body-regular text-text-secondary">Opening Journal...</p>}><JournalView /></Suspense>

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
  const dockOpen = useBodyDock()
  const slot = useHomeTabsSlot()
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
      {homeOrder(layout).includes('body') && <HomeHero />}
      <HomePager
        beside={homeOrder(layout).includes('body') && !dockOpen ? <BodyMini /> : undefined}
        overview={status === 'starting' || status === 'syncing' ? <HomeSkeleton /> : <HealthNotice />}
        timeline={<HealthNotice />} nextPage={<HealthNotice />} journalPage={journalPage}
      />
    </div>
  )

  const shown: Record<HomeKey, ReactNode> = {
    // The line of the day fills the space above the card, under the heading; on another day there is no line.
    rings: isToday ? <OverviewRings data={data} onOpen={setDeep} lead={<DayLine data={data} />} /> : null,
    // The day's own cards (what is left of it, today's goals, the quick things to log) only make sense for today.
    today: isToday ? <OverviewToday data={data} /> : null,
    week: isToday ? <OverviewWeek data={data} /> : null,
    quick: isToday ? <OverviewQuick /> : null,
    upnext: isToday ? <OverviewUpNext data={data} /> : null,
    vitality: isToday ? <VitalityCard data={data} /> : null,
    pager: <FoodAndWater />,
    weight: <WeightCard data={data} />,
    // The body is not in the list: it is at the very top, above the tabs, when it has not been hidden.
    body: null,
  }
  const order = homeOrder(layout)
  const parts = order.filter((k) => shown[k] !== null)
  const showBody = order.includes('body')

  const pickDay = (date: Date) => {
    homeUi.selectDay(date)
    showHomeView('overview')
  }

  // The thumbnail has a row to itself under the tabs when the tabs are in the header; the heading shares that row.
  const heading = showBody && !dockOpen && slot ? '-mt-14 flex min-h-14 w-[calc(100%-4.5rem)] flex-col justify-center' : 'mt-5'

  const overview = (
    <div className="health-overview">
      {/* With the small body beside the tabs, the heading goes up beside it, on the row under the tabs (the figure is on the right, so the heading keeps clear of it). */}
      <header className={heading}>
        <h1 className="text-[1.75rem] font-medium leading-tight tracking-tight text-ink">{isToday ? 'Today at a glance' : 'Day at a glance'}</h1>
        <time dateTime={dayKey(day)} className="mt-1 block text-[0.9375rem] text-ink-2">{overviewDate.format(day)}</time>
      </header>
      {parts.map((k) => (
        k === 'pager' ? <div key={k}>{shown[k]}</div> : <OverviewReveal key={k} stagger={k === 'rings'}>{shown[k]}</OverviewReveal>
      ))}
      {parts.length === 0 && <Note className="mt-4">No data found in this range yet. Make sure your watch or fitness app is writing to Health Connect, then refresh.</Note>}
      <button type="button" onClick={() => setEditing(true)} className="health-overview-press mx-auto mt-5 block min-h-11 rounded-full bg-surface-2 px-5 text-sm font-semibold text-ink active:opacity-80">
        Customise Home
      </button>
    </div>
  )

  return (
    <div ref={box}>
      {showBody && <HomeHero />}
      {/* The body preview, minimised, sits beside the tabs (where the streak used to be); open, it is the card above and the tabs have the row. */}
      <HomePager beside={showBody && !dockOpen ? <BodyMini /> : undefined} nextPage={<NextUp data={data} />} nextLabel="Next" journalPage={journalPage} overview={overview} timeline={<HomeTimeline data={data} today={today} onPickDay={pickDay} />} />
      {deep && <DeepDive kind={deep} data={data} onClose={() => setDeep(null)} />}
      {editing && <LayoutSheet onClose={() => setEditing(false)} />}
    </div>
  )
}
