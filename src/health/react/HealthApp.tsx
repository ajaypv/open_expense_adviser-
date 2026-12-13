/**
 * The Health side of the app: its header (on Home the Timeline / Overview / Next tabs), and the small Money / Health switch at the top right, the one bar at the bottom (Home, Vitals, AI, the
 * Money switch, and Scan; Vitals is heart, sleep and activity on one page, with a switch at its top), the screen that is open and the sheets. It is loaded on demand the first time Health is switched on, so the Money side does not carry it.
 * Each screen is its own file in `screens/`; each sheet its own in `sheets/`.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, type ComponentType, type LazyExoticComponent } from 'react'
import { useToday } from '../../data/useToday'
import { handleNativeBack } from '../../native/back'
import { useBackClose } from '../../ui/backStack'
import { greetingFor } from '../../ui/HomeHeader'
import { ScreenSkeleton } from '../../ui/ScreenSkeleton'
import type { TabId } from '../core/store'
import './../health.css'
import { setHomeTabsSlot } from '../../ui/homeView'
import { HealthUiProvider, useHealthUi } from './HealthUi'
import { HealthProvider, useHealth } from './HealthProvider'
import { HealthBottomNav, TAB_TITLES, isVitals } from './nav'
import { VitalsSwitch } from './VitalsSwitch'
import { HealthSky } from '../../ui/MoneySky'
import { HealthNotice, HomeSkeleton, HomeTabsGhost } from './Notices'
import { HealthSheetHost } from './sheets'
import { RefreshButton } from '../../components/motion/refresh-button'
import { sounds } from '../core/sounds'
import { ModeSwitch } from '../../ui/ModeSwitch'

const SCREENS: Record<TabId, LazyExoticComponent<ComponentType>> = {
  today: lazy(() => import('./screens/Home')),
  heart: lazy(() => import('./screens/Heart')),
  sleep: lazy(() => import('./screens/Sleep')),
  activity: lazy(() => import('./screens/Activity')),
  ai: lazy(() => import('./screens/Ai')),
  more: lazy(() => import('./screens/More')),
}

interface Props {
  /** Releases the launch splash, as the Money side does once it has something to show. */
  onReady?: () => void
}

export default function HealthApp({ onReady }: Props) {
  return (
    <HealthProvider>
      <HealthUiProvider>
        <HealthShell onReady={onReady} />
      </HealthUiProvider>
    </HealthProvider>
  )
}

function HealthShell({ onReady }: Props) {
  const health = useHealth()
  const { tab, setTab, openSheet } = useHealthUi()
  const today = useToday()
  const main = useRef<HTMLElement>(null)
  const scrollAt = useRef<Partial<Record<TabId, number>>>({})
  const lastTab = useRef<TabId>(tab)
  const ready = health.data !== null
  // Home with its data: the top of the screen is the days and two buttons (not the greeting).
  const home = ready && tab === 'today'

  useEffect(() => {
    if (health.status !== 'starting') onReady?.()
  }, [health.status, onReady])
  useEffect(() => {
    document.title = 'Health - Alifebook'
  }, [])
  // The phone's back button closes a sheet, then goes to Home, then leaves the app.
  useEffect(() => handleNativeBack(), [])
  useBackClose(ready && tab !== 'today', () => setTab('today'))

  // Each screen keeps its place while another is open.
  useLayoutEffect(() => {
    const el = main.current
    if (!el || lastTab.current === tab) return
    scrollAt.current[lastTab.current] = el.scrollTop
    lastTab.current = tab
    el.scrollTop = scrollAt.current[tab] ?? 0
  }, [tab])

  const Screen = SCREENS[tab]

  return (
    <div className="health-root mode-root font-gsans relative mx-auto flex h-dvh w-full max-w-xl flex-col pt-[env(safe-area-inset-top)] md:max-w-2xl" style={{ viewTransitionName: 'tab' }}>
      <main
        ref={main}
        className="relative isolate flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pb-[calc(6.5rem+env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))]"
      >
        <HealthSky />
        <header className="flex items-center justify-between gap-3 pt-3">
          {/* On Home, at the top left, the Timeline / Overview / Next tabs (the pager draws them here), in place of the greeting and the time of the last update. */}
          {tab === 'today' && !health.data && (health.status === 'starting' || health.status === 'syncing') ? (
            <div className="min-w-0 flex-1"><HomeTabsGhost /></div>
          ) : home && health.data ? (
            <div ref={setHomeTabsSlot} className="min-w-0 flex-1" />
          ) : (
            <div className="min-w-0">
              <h1 className="type-greeting truncate">{tab === 'today' ? greetingFor(today) : TAB_TITLES[tab]}</h1>
              <div className="flex items-center gap-2">
                <p className="min-w-0 truncate text-sm text-ink-2" aria-live="polite">
                  {health.message || 'Health'}
                </p>
                {/* Refresh lives with the line that says when it was last read, not in the corner. */}
                {ready && <RefreshChip />}
              </div>
            </div>
          )}
          {/* The Money / Health switch is the corner of every screen, as on the Money side; More is a place in the bar below. */}
          <ModeSwitch />
        </header>

        {ready && isVitals(tab) && (
          <div className="mt-4">
            <VitalsSwitch tab={tab} onSelect={setTab} />
          </div>
        )}

        {ready ? (
          <Suspense fallback={<ScreenSkeleton label={TAB_TITLES[tab]} />}>
            <div key={tab} className="mt-4">
              <Screen />
            </div>
          </Suspense>
        ) : (
          <div className="mt-4">
            {tab === 'today' && (health.status === 'starting' || health.status === 'syncing') ? <HomeSkeleton /> : <HealthNotice />}
          </div>
        )}

        {/* Home has no line under a title, so its refresh sits at the end of the page, beside when it was last read. */}
        {ready && tab === 'today' && (
          <div className="mt-6 flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-sm text-ink-2">{health.message || 'Health'}</p>
            <RefreshChip />
          </div>
        )}
      </main>

      {/* No floating "Add or ask" button over the content any more: Scan is beside the bar, the AI tab is where to ask or log, and water, food and
          the check-in are on Home and Next. */}
      <HealthBottomNav current={tab} onSelect={setTab} onScan={() => openSheet('chat', { start: 'meal' })} switchOnly={!ready} />
      <HealthSheetHost />
    </div>
  )
}

/** beUI's Refresh Button, reading Health again: the arrows spin until it is done, then it says Updated. */
function RefreshChip() {
  const health = useHealth()
  return <RefreshButton className="ai-scope h-8 shrink-0 text-xs" sound={sounds.enabled()} onRefresh={() => health.refresh()} />
}
