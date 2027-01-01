/**
 * The Connect side of the app: finding people near you to walk, run, do yoga, train or do something else together. Its header carries the same
 * Money / Health / Connect switch as the other two halves, its bar has Nearby, Plans, Chats and You, and what you open (a person, a plan, a
 * conversation) comes up in a sheet. For now everything is sample data (`data.ts`); a backend and the phone's location come later.
 */
import { PlaceChip } from '../ui/PlaceChip'
import { WEATHER_QUALITY, useWeatherQuality } from '../ui/weatherQuality'
import { WeatherSheet, useSkyTap } from '../ui/WeatherSheet'
import { MessageCircle, MapPin, Map as MapIcon, CalendarDays, Route as RouteIcon, UserRound } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Tabs, TabsList, TabsTrigger } from '../components/motion/tabs'
import { haptics } from '../health/core/haptics'
import { sounds } from '../health/core/sounds'
import { handleNativeBack } from '../native/back'
import { useBackClose } from '../ui/backStack'
import { useAppSwipe, useBarSwipe } from '../ui/barSwipe'
import { ModeSwitch } from '../ui/ModeSwitch'
import { TaskTrackerSheet, TaskTrackerTrigger } from '../health/react/sheets/TaskTrackerSheet'
import './connect.css'
import Chats from './screens/Chats'
import Nearby from './screens/Nearby'
import Plans from './screens/Plans'
import You from './screens/You'
import { ConnectSheets } from './Sheets'
import { ConnectProvider, useConnect, type ConnectTab } from './store'
import { WeatherSky } from '../components/weather/WeatherSky'
import { WeatherIcon } from '../components/weather/WeatherIcon'
import { MOCK_PLACE, describeCode, mockTemps, skyAt, weatherFromCode } from './skyOfDay'
import { homeOf, hourAt, useLivePlace } from './livePlace'
import { INTERESTS, PEOPLE } from './data'
import { ROUTES, shiftRoutes } from './routes'
import { PersonDock } from './PersonDock'

const PLACES: { id: ConnectTab; label: string; title: string; sub: string; Icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>; Screen: ComponentType }[] = [
  { id: 'nearby', label: 'Nearby', title: 'Near you', sub: 'Bandra West', Icon: MapPin, Screen: Nearby },
  { id: 'map', label: 'Map', title: 'Map', sub: 'People around you', Icon: MapIcon, Screen: MapTab },
  { id: 'plans', label: 'Plans', title: 'Plans', sub: 'Groups meeting this week', Icon: CalendarDays, Screen: Plans },
  { id: 'chats', label: 'Chats', title: 'Chats', sub: 'People and groups', Icon: MessageCircle, Screen: Chats },
  { id: 'you', label: 'You', title: 'You', sub: 'How others see you', Icon: UserRound, Screen: You },
]

/** The Map tab draws its map behind the whole page (see ConnectShell), so there is nothing to put in the scrolling area. */
function MapTab() {
  return null
}

const StreetMap = lazy(() => import('./StreetMap').then((m) => ({ default: m.StreetMap })))

export default function ConnectApp({ onReady }: { onReady?: () => void }) {
  return (
    <ConnectProvider>
      <ConnectShell onReady={onReady} />
    </ConnectProvider>
  )
}

function ConnectShell({ onReady }: { onReady?: () => void }) {
  const { tab, setTab, focus, setFocus, radius, filter, setFilter, openSheet } = useConnect()
  const [showRoutes, setShowRoutes] = useState(false)
  const [tasksOpen, setTasksOpen] = useState(false)

  const onMap = tab === 'map'
  // The sky's graphics program takes a moment to build, so the page is drawn first and the sky fades in a few frames later.
  const [skyReady, setSkyReady] = useState(false)
  const skyBox = useRef<HTMLDivElement>(null)
  const [weatherOpen, setWeatherOpen] = useState(false)
  const openWeather = useCallback(() => setWeatherOpen(true), [])
  useEffect(() => {
    const id = window.setTimeout(() => setSkyReady(true), 250)
    return () => window.clearTimeout(id)
  }, [])
  const mapPeople = useMemo(() => PEOPLE.filter((p) => p.km <= radius && (filter === 'all' || p.interests.includes(filter))), [radius, filter])
  const picked = onMap ? mapPeople.find((p) => p.id === focus) ?? null : null
  const calm = useReducedMotion()
  const main = useRef<HTMLElement>(null)
  const was = useRef(tab)
  const place = PLACES.find((p) => p.id === tab) ?? PLACES[0]
  // The sky is the real time and a mock clear day unless the person picks another in You. Real weather will come from the forecast later.
  const { skyHour: preview, skyWeather: weather } = useConnect()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
  // The real place and weather when they are known (and the person has not turned them off); otherwise the sample Bandra West.
  const liveState = useLivePlace()
  const live = liveState.enabled ? liveState.live : null
  const lon = homeOf(liveState)[0]
  const lat = homeOf(liveState)[1]
  const home = useMemo<[number, number]>(() => [lon, lat], [lon, lat])
  const placeName = live?.name ?? MOCK_PLACE.name
  const sunTimes = useMemo(() => (live ? { sunrise: live.sunrise, sunset: live.sunset } : undefined), [live])
  const hour = preview ?? (live ? hourAt(live.utcOffset, now) : now.getHours() + now.getMinutes() / 60)
  // Auto weather follows the forecast; a weather picked in You wins over it.
  const skyWeather: typeof weather = weather === 'clear' && live ? weatherFromCode(live.code, live.cloud, live.rain) : weather
  const sky = useMemo(() => skyAt(hour, skyWeather, sunTimes), [hour, skyWeather, sunTimes])
  useSkyTap(skyBox, openWeather, !onMap && skyReady)
  const skyQ = WEATHER_QUALITY[useWeatherQuality()]
  const temps = useMemo(() => (live && preview === null && weather === 'clear' ? { now: live.temp, high: live.high, low: live.low } : mockTemps(hour, skyWeather)), [live, preview, weather, hour, skyWeather])
  // The sample routes start from where the person really is.
  const mapRoutes = useMemo(() => (showRoutes ? shiftRoutes(ROUTES, lon - MOCK_PLACE.lon, lat - MOCK_PLACE.lat).filter((r) => filter === 'all' || r.kind === filter) : []), [showRoutes, filter, lon, lat])
  const dark = !onMap && sky.condition !== 'cloudy' || hour < (sunTimes?.sunrise ?? MOCK_PLACE.sunrise) - 0.5 || hour > (sunTimes?.sunset ?? MOCK_PLACE.sunset) + 1
  const Screen = place.Screen

  useEffect(() => {
    onReady?.()
  }, [onReady])
  useEffect(() => {
    document.title = 'Connect - Alifebook'
  }, [])
  useEffect(() => handleNativeBack(), [])
  // The phone's back button goes to Nearby before it leaves the app.
  useBackClose(tab !== 'nearby', () => setTab('nearby'))
  useLayoutEffect(() => {
    if (was.current !== tab && main.current) main.current.scrollTop = 0
    was.current = tab
  }, [tab])

  const dir = useRef(1)
  const order = PLACES.findIndex((p) => p.id === tab)
  const prev = useRef(order)
  if (prev.current !== order) {
    dir.current = order > prev.current ? 1 : -1
    prev.current = order
  }

  return (
    <div
      className="connect-root mode-root font-gsans relative mx-auto flex h-dvh w-full max-w-xl flex-col md:max-w-2xl"
      style={{ viewTransitionName: 'tab' }}
    >
      {/* The Map tab: the street map fills the whole page, full view, with the header and the bar floating over it. */}
      {onMap && (
        <div className="absolute inset-0">
          <Suspense fallback={null}>
            <StreetMap page people={mapPeople} radius={radius} focus={focus} onPick={setFocus} routes={mapRoutes} home={home} />
          </Suspense>
        </div>
      )}
      {/* The Map tab's filters, floating over the map: which activity, and whether to draw the walking and running routes. */}
      {onMap && (
        <div role="group" aria-label="Filter the map" className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[7] flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
          <button
            type="button"
            aria-pressed={showRoutes}
            onClick={() => setShowRoutes((v) => !v)}
            className={`glass-card glass-blur inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium outline-none focus-visible:ring-2 active:scale-95 ${showRoutes ? '!bg-[var(--c-accent)] !text-[var(--c-accent-ink)]' : ''}`}
          >
            <RouteIcon size={16} aria-hidden="true" />
            Routes
          </button>
          {[{ id: 'all', label: 'All' }, ...INTERESTS.filter((i) => i.id !== 'other').map((i) => ({ id: i.id, label: i.label }))].map((f) => {
            const on = filter === f.id
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(f.id as typeof filter)}
                className={`glass-card glass-blur min-h-10 shrink-0 rounded-full px-4 text-sm font-medium outline-none focus-visible:ring-2 active:scale-95 ${on ? '!bg-[var(--ink)] !text-[var(--bg)]' : ''}`}
              >
                {f.label}
              </button>
            )
          })}
        </div>
      )}
      <main
        ref={main}
        className={`relative z-[2] flex-1 pt-[max(0.75rem,env(safe-area-inset-top))] overflow-y-auto overflow-x-hidden overscroll-contain pb-[calc(6.5rem+env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] ${onMap ? 'pointer-events-none' : ''}`}
      >
        {/* The weather widget's moving clouds. They are part of the page, so they scroll away with it, and a sky that has scrolled out of sight stops
            drawing. It is drawn at a little over half resolution and 24 frames a second, which a soft sky does not miss, and not at all on the Map tab, where
            the map covers it. */}
        {!onMap && skyReady && (
          <div ref={skyBox} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 animate-[sky-in_0.6s_ease-out_both] overflow-hidden [mask-image:linear-gradient(black_45%,transparent)]">
            <WeatherSky condition={sky.condition} sun={sky.sun} grade={sky.grade} quality={skyQ.quality} fps={skyQ.fps} />
          </div>
        )}
        <WeatherSheet open={weatherOpen} onClose={() => setWeatherOpen(false)} sky={sky} live={live} hour={hour} />
        {/* The Map tab has no title and no switch: the map is the whole page. */}
        {!onMap && (
        <header className="flex items-center justify-between gap-3 pt-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <TaskTrackerTrigger onClick={() => setTasksOpen(true)} />
            <div className="min-w-0">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={place.id}
                initial={calm ? false : { opacity: 0, y: dir.current * 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={calm ? undefined : { opacity: 0, y: dir.current * -8 }}
                transition={{ duration: 0.2, ease: [0.2, 0.7, 0.2, 1] }}
              >
                {tab === 'nearby' ? (
                  <>
                    <p className={`truncate text-xs font-medium leading-none ${dark ? 'text-white/90' : 'text-ink-2'}`}>{place.title}</p>
                    <div className="mt-1 flex min-w-0 items-center gap-2">
                      <h1 className={`shrink-0 text-xl font-bold leading-tight ${dark ? 'text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.35)]' : ''}`}>{placeName}</h1>
                      <div
                        aria-label={`${temps.now} degrees${live?.feels !== undefined ? `, feels like ${live.feels}` : ""}, ${describeCode(live?.code ?? 0)}, high ${temps.high}, low ${temps.low}`}
                        className={`flex shrink-0 items-center gap-1 rounded-full bg-white/20 py-0.5 pl-1 pr-2 text-xs font-semibold backdrop-blur-md ${dark ? 'text-white' : 'text-ink'}`}
                      >
                        <WeatherIcon condition={sky.condition} className="scale-75" />
                        <span>{temps.now}°</span>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <h1 className={`type-greeting truncate ${dark ? 'text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.35)]' : ''}`}>{place.title}</h1>
                    <div className="flex min-w-0 items-center gap-2">
                      <p className={`truncate text-sm ${dark ? 'text-white/90' : 'text-ink-2'}`}>{place.sub}</p>
                      <PlaceChip on={liveState.enabled} />
                    </div>
                  </>
                )}
              </motion.div>
            </AnimatePresence>
            </div>
          </div>
          <ModeSwitch />
        </header>
        )}

        <div className="mt-5">
          <AnimatePresence mode="wait" initial={false}>
            <Fade key={place.id} dir={dir.current} calm={!!calm}>
              <Screen />
            </Fade>
          </AnimatePresence>
        </div>
      </main>

      {picked && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[6] px-3">
          <PersonDock key={picked.id} person={picked} onOpenProfile={() => openSheet('person', picked.id)} />
        </div>
      )}

      <ConnectNav />
      <ConnectSheets />
      <TaskTrackerSheet
        open={tasksOpen}
        onClose={() => setTasksOpen(false)}
        onOpenProfile={() => {
          setTasksOpen(false)
          setTab('you')
        }}
      />
    </div>
  )
}

function Fade({ children, dir, calm }: { children: ReactNode; dir: number; calm: boolean }) {
  return (
    <motion.div
      initial={calm ? false : { opacity: 0, x: dir * 28 }}
      animate={{ opacity: 1, x: 0 }}
      exit={calm ? undefined : { opacity: 0, x: dir * -28 }}
      transition={{ duration: 0.2, ease: [0.2, 0.7, 0.2, 1] }}
    >
      {children}
    </motion.div>
  )
}

/** The bar, drawn as Health's is: a pill with beUI's Tabs, the picked place opening its icon beside its name. A swipe along it changes half of the app. */
function ConnectNav() {
  const { tab, setTab, threads } = useConnect()
  const swipe = useBarSwipe(useAppSwipe())
  const unread = threads.reduce((n, t) => n + t.unread, 0)
  return (
    <nav
      aria-label="Main"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-30 pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-2"
    >
      <div className={`pointer-events-auto mx-auto flex w-fit max-w-full items-center justify-center ${swipe.className}`} {...swipe.handlers}>
        <div className="flex min-w-0 max-w-[24rem] items-center rounded-full border border-[var(--glass-border)] bg-[var(--glass-strong-bg)] p-1 shadow-[0_8px_30px_-8px_rgb(0_0_0/0.28)] backdrop-blur-xl backdrop-saturate-150">
          <Tabs
            className="ai-scope min-w-0"
            icons="selected"
            sound={sounds.enabled()}
            value={tab}
            onValueChange={(v) => {
              haptics.tap()
              setTab(v as ConnectTab)
            }}
          >
            <TabsList className="gap-0 bg-transparent p-0" wrapperClassName="rounded-full">
              {PLACES.map(({ id, label, Icon }) => (
                <TabsTrigger key={id} value={id} icon={<Icon size={16} aria-hidden />} className="relative min-h-12 px-3.5 text-[0.8125rem] short:min-h-11">
                  {label}
                  {id === 'chats' && unread > 0 && tab !== 'chats' && (
                    <span
                      className="absolute right-1 top-1.5 flex size-4 items-center justify-center rounded-full bg-[var(--c-accent)] text-[0.625rem] font-bold tabular-nums text-[var(--c-accent-ink)]"
                      aria-label={`${unread} unread`}
                    >
                      {unread}
                    </span>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      </div>
    </nav>
  )
}
