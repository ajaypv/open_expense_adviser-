import { Tabs, TabsList, TabsTrigger } from '../components/motion/tabs'
import { sounds } from '../health/core/sounds'
import { useBarSwipe } from './barSwipe'
import { Icon, type IconName } from './Icon'

export type Tab = 'home' | 'activity' | 'insights' | 'map' | 'settings'

/** The tabs of the bottom bar, Settings last. Goals are reached from the round button at the top of a screen, and the Money/Health switch is at the top right. */
export const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'activity', label: 'Activity', icon: 'list' },
  { id: 'insights', label: 'Insights', icon: 'bars' },
  { id: 'map', label: 'Map', icon: 'pin' },
  { id: 'settings', label: 'Settings', icon: 'sliders' },
]

/** Every screen, in the order a switch between them slides: Settings is past Insights, to the right. */
export const TAB_ORDER: Tab[] = ['home', 'activity', 'insights', 'map', 'settings']

/** What the bar says of a screen, for the title of the page. */
export const TAB_LABELS: Record<Tab, string> = { home: 'Home', activity: 'Activity', insights: 'Insights', map: 'Map', settings: 'Settings' }

interface Props {
  current: Tab
  onSelect: (tab: Tab) => void
  /** A swipe along the bar: `left` is the finger going left. The bar does not decide what it means (the app uses it to go between Money and Health). */
  onSwipe?: (direction: 'left' | 'right') => void
}

export function BottomNav({ current, onSelect, onSwipe }: Props) {
  const swipe = useBarSwipe(onSwipe)

  return (
    <nav
      aria-label="Main"
      className={`pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-1 ${swipe.className}`}
      {...swipe.handlers}
    >
      {/* beUI's Tabs (icons="selected"): the picked tab opens its icon beside its name on a sliding pill, and ticks when Sounds is on. */}
      <div className="mx-auto w-fit max-w-full rounded-full bg-surface p-1 shadow-[0_0_0_1px_var(--ring),0_6px_18px_rgb(0_0_0/0.12)]">
      <Tabs<Tab> className="ai-scope" icons="selected" sound={sounds.enabled()} value={current} onValueChange={onSelect}>
        <TabsList className="mx-auto flex gap-0 bg-transparent p-0" wrapperClassName="rounded-full">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id} icon={<Icon name={tab.icon} size={17} />} className="min-h-12 px-2.5 text-[0.8125rem] min-[420px]:px-3.5 short:min-h-11">
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      </div>
    </nav>
  )
}
