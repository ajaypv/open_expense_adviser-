/**
 * The Health side of the app: its header (on Home the Timeline / Overview / Next tabs), and the small Money / Health switch at the top right, the one bar at the bottom (Home, Vitals, AI, the
 * Money switch, and Scan; Vitals is heart, sleep and activity on one page, with a switch at its top), the screen that is open and the sheets. It is loaded on demand the first time Health is switched on, so the Money side does not carry it.
 * Each screen is its own file in `screens/`; each sheet its own in `sheets/`.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type LazyExoticComponent } from 'react'
import { cx } from '@/utils/cx'
import { handleNativeBack } from '../../native/back'
import { useBackClose } from '../../ui/backStack'
import { ScreenSkeleton } from '../../ui/ScreenSkeleton'
import type { TabId } from '../core/store'
import './../health.css'
import { setHomeTabsSlot } from '../../ui/homeView'
import { ProfileBack, ProfileButton, ProfileProvider } from '../../ui/profile'
import { takeProfileRequest } from '../../ui/profileLink'
import { HealthUiProvider, useHealthUi } from './HealthUi'
import { HealthProvider, useHealth } from './HealthProvider'
import { HealthBottomNav, TAB_TITLES, isVitals } from './nav'
import { VitalsSwitch } from './VitalsSwitch'
import { HealthSky } from '../../ui/MoneySky'
import { PlaceChip } from '../../ui/PlaceChip'
import { useHealthSky } from '../../ui/skyPref'
import { HealthNotice } from './Notices'
import { HealthSheetHost } from './sheets'
import { TaskTrackerSheet, TaskTrackerTrigger } from './sheets/TaskTrackerSheet'
import { useKeyboardOpen } from './useKeyboardOpen'
import { RefreshButton } from '../../components/motion/refresh-button'
import { sounds } from '../core/sounds'
import { DEMO, NATIVE, errText } from '../core/util'
import { toast } from '../core/notify'
import { FOOD_CHANGED } from '../data/food'
import { autoSyncMcp } from '../data/mcpSync'
import { RECORDS_CHANGED } from '../data/records'
import { WATER_CHANGED } from '../data/water'
import { BreakReminders, type MealChange } from '../../native/breakReminders'
import { isAndroidApp } from '../../widget/native'
// import { TodayButton } from '../../ui/TodaySheet' // switched off for now
import { ModeSwitch } from '../../ui/ModeSwitch'

const SCREENS: Record<TabId, LazyExoticComponent<ComponentType>> = {
  today: lazy(() => import('./screens/Home')),
  vitals: lazy(() => import('./screens/VitalsMonitor')),
  heart: lazy(() => import('./screens/Heart')),
  sleep: lazy(() => import('./screens/Sleep')),
  activity: lazy(() => import('./screens/Activity')),
  ai: lazy(() => import('./screens/Ai')),
  journal: lazy(() => import('./screens/home/JournalView')),
  food: lazy(() => import('./screens/Food')),
  more: lazy(() => import('./screens/More')),
  whoop: lazy(() => import('./screens/WhoopHome')),
  profile: lazy(() => import('./screens/Profile')),
}

interface Props {
  /** Releases the launch splash, as the Money side does once it has something to show. */
  onReady?: () => void
  windDown?: boolean
  onWindDownOpened?: () => void
}

export default function HealthApp({ onReady, windDown, onWindDownOpened }: Props) {
  return (
    <HealthProvider>
      <HealthUiProvider chatInCoachTab>
        <HealthShell onReady={onReady} windDown={windDown} onWindDownOpened={onWindDownOpened} />
      </HealthUiProvider>
    </HealthProvider>
  )
}

function HealthShell({ onReady, windDown, onWindDownOpened }: Props) {
  const health = useHealth()
  const { tab, setTab, openSheet } = useHealthUi()
  const [tasksOpen, setTasksOpen] = useState(false)
  const typing = useKeyboardOpen()
  const main = useRef<HTMLElement>(null)
  const scrollAt = useRef<Partial<Record<TabId, number>>>({})
  const lastTab = useRef<TabId>(tab)
  const ready = health.data !== null
  const weatherOn = useHealthSky()
  // Home with its data: the top of the screen is the days and two buttons (not the greeting).
  const home = tab === 'today'

  useEffect(() => {
    if (health.status !== 'starting') onReady?.()
  }, [health.status, onReady])
  useEffect(() => {
    document.title = 'Health - Alifebook'
  }, [])
  // Coming over from Money's profile (its Health card) opens on Health's profile.
  useEffect(() => {
    if (takeProfileRequest('health')) setTab('profile')
  }, [setTab])
  useEffect(() => {
    if (!windDown) return
    openSheet('breathing', { winddown: true })
    onWindDownOpened?.()
  }, [windDown, openSheet, onWindDownOpened])
  useEffect(() => {
    if (!NATIVE || DEMO || !isAndroidApp()) return
    const changed = (event: Event) => {
      const change = (event as CustomEvent<MealChange>).detail
      void BreakReminders.mealChanged(change).then(({ scheduled }) => {
        if (scheduled) toast('A reminder for a 10-minute walk is set.')
      }).catch((e: unknown) => toast(`Could not set the walk reminder: ${errText(e)}`))
    }
    window.addEventListener(FOOD_CHANGED, changed)
    return () => window.removeEventListener(FOOD_CHANGED, changed)
  }, [])
  // Auto-sync (pull Claude writes + push fresh data) on ready, app resume (10 min throttle), and after food/water/med/condition changes (15s debounce).
  const latestHealthData = useRef(health.data)
  latestHealthData.current = health.data
  useEffect(() => {
    if (!NATIVE || DEMO || !ready) return
    void autoSyncMcp(latestHealthData.current, { minGapMs: 5 * 60_000 })
    let timer: ReturnType<typeof setTimeout> | null = null
    const schedule = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        void autoSyncMcp(latestHealthData.current, { minGapMs: 20_000 })
      }, 15_000)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void autoSyncMcp(latestHealthData.current, { minGapMs: 10 * 60_000 })
      }
    }
    window.addEventListener(FOOD_CHANGED, schedule)
    window.addEventListener(WATER_CHANGED, schedule)
    window.addEventListener(RECORDS_CHANGED, schedule)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      if (timer) clearTimeout(timer)
      window.removeEventListener(FOOD_CHANGED, schedule)
      window.removeEventListener(WATER_CHANGED, schedule)
      window.removeEventListener(RECORDS_CHANGED, schedule)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [ready])
  const profileLinks = useMemo(() => ({ open: () => setTab('profile'), close: () => setTab('today') }), [setTab])
  // The phone's back button closes a sheet, then goes to Home, then leaves the app.
  useEffect(() => handleNativeBack(), [])
  useBackClose(tab !== 'today', () => setTab(tab === 'whoop' ? 'profile' : 'today'))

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
    <ProfileProvider value={profileLinks}>
    <div className="health-root mode-root font-gsans relative mx-auto flex h-dvh w-full max-w-xl flex-col md:max-w-2xl" style={{ viewTransitionName: 'tab' }}>
      <main
        ref={main}
        className={cx('relative isolate flex-1 overflow-y-auto overflow-x-hidden overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pt-[env(safe-area-inset-top)] ps-[max(1.25rem,env(safe-area-inset-left))] pe-[max(1.25rem,env(safe-area-inset-right))]',
          tab === 'ai' && typing
            ? 'pb-2'
            : tab === 'ai'
              ? 'pb-[calc(4.5rem+env(safe-area-inset-bottom))]'
              : home
                ? 'pb-[calc(6.75rem+env(safe-area-inset-bottom))]'
                : 'pb-[calc(7rem+env(safe-area-inset-bottom))]')}
      >
        <HealthSky />
        <header className="pt-3">
          <div className="flex items-center justify-between gap-2">
            {tab === 'profile' ? <ProfileBack /> : home ? <TaskTrackerTrigger onClick={() => setTasksOpen(true)} /> : <ProfileButton />}
            {home && health.data && (
              <RefreshButton
                className="ai-scope me-auto min-h-11 border-transparent px-1 text-caption-1-medium text-text-primary hover:bg-background-secondary-default"
                aria-label="Refresh health data" aria-description={health.message} title={health.message}
                labels={{ refresh: DEMO ? 'Demo' : health.data.now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), refreshing: 'Syncing' }}
                sound={sounds.enabled()} onRefresh={health.refresh}
              />
            )}
            <ModeSwitch />
          </div>
          {home && ready && health.status === 'error' && <p role="alert" className="mt-2 text-body-2-regular text-text-error-primary">{health.message}</p>}
          {/* On Home, the Timeline / Overview / Next tabs (the pager draws them here) are in place of the title. */}
          {home ? (
            <div ref={setHomeTabsSlot} className="hidden" />
          ) : tab === 'ai' || tab === 'food' || tab === 'vitals' ? null : (
            <div className="mt-3 min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="type-greeting truncate">{TAB_TITLES[tab]}</h1>
              <PlaceChip on={weatherOn && tab !== 'whoop'} />
            </div>
            <div className="flex items-center gap-2">
              <p className="min-w-0 truncate text-sm text-ink-2" aria-live="polite">
                {tab === 'whoop' ? 'Demo only. No device or account needed.' : health.message || 'Health'}
              </p>
              {/* Refresh lives with the line that says when it was last read, not in the corner. */}
              {ready && tab !== 'journal' && tab !== 'whoop' && tab !== 'profile' && <RefreshChip />}
            </div>
            </div>
          )}
        </header>

        {ready && isVitals(tab) && (
          <div className="mt-4">
            <VitalsSwitch tab={tab} onSelect={setTab} />
          </div>
        )}

        {ready || home || tab === 'more' || tab === 'journal' || tab === 'food' || tab === 'whoop' || tab === 'profile' ? (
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

      {/* No floating "Add or ask" button over the content any more: Scan is beside the bar, the AI tab is where to ask or log, and water, food and
          the check-in are on Home and Next. */}
      {!typing && <HealthBottomNav current={tab} onSelect={setTab} onScan={() => openSheet('chat', { start: 'meal' })} switchOnly={!ready} />}
      <HealthSheetHost />
      <TaskTrackerSheet open={tasksOpen} onClose={() => setTasksOpen(false)} onOpenProfile={() => setTab('profile')} />
    </div>
    </ProfileProvider>
  )
}

/** beUI's Refresh Button, reading Health again: the arrows spin until it is done, then it says Updated. */
function RefreshChip() {
  const health = useHealth()
  return <RefreshButton className="ai-scope h-8 shrink-0 text-xs" sound={sounds.enabled()} onRefresh={() => health.refresh()} />
}
