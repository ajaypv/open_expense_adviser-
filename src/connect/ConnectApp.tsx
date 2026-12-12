/**
 * The Connect side of the app: finding people near you to walk, run, do yoga, train or do something else together. Its header carries the same
 * Money / Health / Connect switch as the other two halves, its bar has Nearby, Plans, Chats and You, and what you open (a person, a plan, a
 * conversation) comes up in a sheet. For now everything is sample data (`data.ts`); a backend and the phone's location come later.
 */
import { MessageCircle, MapPin, CalendarDays, UserRound } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, type ComponentType, type ReactNode } from 'react'
import { Tabs, TabsList, TabsTrigger } from '../components/motion/tabs'
import { haptics } from '../health/core/haptics'
import { sounds } from '../health/core/sounds'
import { handleNativeBack } from '../native/back'
import { useBackClose } from '../ui/backStack'
import { useAppSwipe, useBarSwipe } from '../ui/barSwipe'
import { ModeSwitch } from '../ui/ModeSwitch'
import './connect.css'
import Chats from './screens/Chats'
import Nearby from './screens/Nearby'
import Plans from './screens/Plans'
import You from './screens/You'
import { ConnectSheets } from './Sheets'
import { ConnectProvider, useConnect, type ConnectTab } from './store'

const PLACES: { id: ConnectTab; label: string; title: string; sub: string; Icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>; Screen: ComponentType }[] = [
  { id: 'nearby', label: 'Nearby', title: 'Near you', sub: 'Bandra West', Icon: MapPin, Screen: Nearby },
  { id: 'plans', label: 'Plans', title: 'Plans', sub: 'Groups meeting this week', Icon: CalendarDays, Screen: Plans },
  { id: 'chats', label: 'Chats', title: 'Chats', sub: 'People and groups', Icon: MessageCircle, Screen: Chats },
  { id: 'you', label: 'You', title: 'You', sub: 'How others see you', Icon: UserRound, Screen: You },
]

export default function ConnectApp({ onReady }: { onReady?: () => void }) {
  return (
    <ConnectProvider>
      <ConnectShell onReady={onReady} />
    </ConnectProvider>
  )
}

function ConnectShell({ onReady }: { onReady?: () => void }) {
  const { tab, setTab } = useConnect()
  const calm = useReducedMotion()
  const main = useRef<HTMLElement>(null)
  const was = useRef(tab)
  const place = PLACES.find((p) => p.id === tab) ?? PLACES[0]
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
      className="connect-root font-gsans relative mx-auto flex h-dvh w-full max-w-xl flex-col pt-[env(safe-area-inset-top)] md:max-w-2xl"
      style={{ viewTransitionName: 'tab' }}
    >
      <main
        ref={main}
        className="relative flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pb-[calc(6.5rem+env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))]"
      >
        <header className="flex items-center justify-between gap-3 pt-3">
          <div className="min-w-0">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={place.id}
                initial={calm ? false : { opacity: 0, y: dir.current * 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={calm ? undefined : { opacity: 0, y: dir.current * -8 }}
                transition={{ duration: 0.2, ease: [0.2, 0.7, 0.2, 1] }}
              >
                <h1 className="type-greeting truncate">{place.title}</h1>
                <p className="truncate text-sm text-ink-2">{place.sub}</p>
              </motion.div>
            </AnimatePresence>
          </div>
          <ModeSwitch />
        </header>

        <div className="mt-5">
          <AnimatePresence mode="wait" initial={false}>
            <Fade key={place.id} dir={dir.current} calm={!!calm}>
              <Screen />
            </Fade>
          </AnimatePresence>
        </div>
      </main>

      <ConnectNav />
      <ConnectSheets />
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
        <div className="flex min-w-0 max-w-[22rem] items-center rounded-full bg-surface p-1 shadow-[0_0_0_1px_var(--ring),0_6px_18px_rgb(0_0_0/0.12)]">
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
