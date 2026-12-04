/**
 * The Health side of the app: its header (on Home the compact strip of days, the streak, Refresh and More), the one bar at the bottom (Home, Heart, Sleep, Activity, AI, the
 * Money switch, and Scan), the screen that is open and the sheets. It is loaded on demand the first time Health is switched on, so the Money side does not carry it.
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
import { StreakChip } from './screens/home/StreakChip'
import { WeekStrip } from './screens/home/WeekStrip'
import { HealthUiProvider, useHealthUi } from './HealthUi'
import { HealthProvider, useHealth } from './HealthProvider'
import { HealthBottomNav, TAB_TITLES } from './nav'
import { HealthNotice } from './Notices'
import { HealthSheetHost } from './sheets'
import { HButton, HIconButton } from './ui'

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
  // Home with its data: the top of the screen is the days, the streak and the buttons (not the greeting).
  const home = ready && tab === 'today'

  useEffect(() => {
    if (health.status !== 'starting') onReady?.()
  }, [health.status, onReady])
  useEffect(() => {
    document.title = 'Health - Expense Tracker'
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
  const syncing = health.status === 'syncing'

  return (
    <div className="health-root mx-auto flex h-dvh w-full max-w-xl flex-col pt-[env(safe-area-inset-top)] md:max-w-2xl">
      <main
        ref={main}
        className="relative flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pb-6 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))]"
      >
        <header className="flex items-center justify-between gap-3 pt-3">
          {/* On Home, at the top left, the days as a compact strip, in place of the greeting and the time of the last update. */}
          {home && health.data ? (
            <WeekStrip data={health.data} />
          ) : (
            <div className="min-w-0">
              <h1 className="type-greeting truncate">{tab === 'today' ? greetingFor(today) : TAB_TITLES[tab]}</h1>
              <p className="truncate text-sm text-ink-2" aria-live="polite">
                {health.message || 'Health'}
              </p>
            </div>
          )}
          <div className="flex shrink-0 items-center gap-2">
            {/* The streak is at the top, on Home. */}
            {home && <StreakChip compact />}
            {ready && <HIconButton icon="refresh" label="Refresh" onClick={() => void health.refresh()} disabled={syncing} />}
            {/* More is here, as Settings is at the top on the Money side: the bar at the bottom is for the places of the day. */}
            {ready && <HIconButton icon="more" label="More" onClick={() => setTab('more')} />}
          </div>
        </header>

        {ready ? (
          <Suspense fallback={<ScreenSkeleton label={TAB_TITLES[tab]} />}>
            <div key={tab} className="mt-4">
              <Screen />
            </div>
          </Suspense>
        ) : (
          <div className="mt-4">
            <HealthNotice />
          </div>
        )}
      </main>

      {ready && (
        <div className="pointer-events-none relative">
          <div className="absolute bottom-3 right-[max(1rem,env(safe-area-inset-right))]">
            <HButton onClick={() => openSheet('add')} className="pointer-events-auto flex items-center gap-2 shadow-[0_0_0_1px_var(--ring)]">
              Add or ask
            </HButton>
          </div>
        </div>
      )}
      <HealthBottomNav current={tab} onSelect={setTab} onScan={() => openSheet('chat', { start: 'meal' })} switchOnly={!ready} />
      <HealthSheetHost />
    </div>
  )
}
