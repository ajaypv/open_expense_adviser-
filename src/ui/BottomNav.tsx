import { useRef } from 'react'
import { Tabs, TabsList, TabsTrigger } from '../components/motion/tabs'
import { sounds } from '../health/core/sounds'
import { Icon, type IconName } from './Icon'

export type Tab = 'home' | 'activity' | 'insights' | 'settings'

/** The tabs of the bottom bar, Settings last. Goals are reached from the round button at the top of a screen, and the Money/Health switch is at the top right. */
export const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'activity', label: 'Activity', icon: 'list' },
  { id: 'insights', label: 'Insights', icon: 'bars' },
  { id: 'settings', label: 'Settings', icon: 'sliders' },
]

/** Every screen, in the order a switch between them slides: Settings is past Insights, to the right. */
export const TAB_ORDER: Tab[] = ['home', 'activity', 'insights', 'settings']

/** What the bar says of a screen, for the title of the page. */
export const TAB_LABELS: Record<Tab, string> = { home: 'Home', activity: 'Activity', insights: 'Insights', settings: 'Settings' }

/** How far a finger must travel along the bar, and how much more sideways than up or down, for it to count as a swipe. */
const SWIPE_MIN = 40
const SWIPE_SLOPE = 1.5

interface Props {
  current: Tab
  onSelect: (tab: Tab) => void
  /** A swipe along the bar: `left` is the finger going left. The bar does not decide what it means. */
  onSwipe?: (direction: 'left' | 'right') => void
}

export function BottomNav({ current, onSelect, onSwipe }: Props) {
  const from = useRef<{ x: number; y: number } | null>(null)
  const swallow = useRef(false)

  return (
    <nav
      aria-label="Main"
      className={`pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-1 ${onSwipe ? 'touch-pan-y' : ''}`}
      onPointerDown={(e) => {
        if (!onSwipe || e.pointerType === 'mouse') return
        from.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerCancel={() => (from.current = null)}
      onPointerUp={(e) => {
        const start = from.current
        from.current = null
        if (!start || !onSwipe) return
        const dx = e.clientX - start.x
        const dy = e.clientY - start.y
        if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * SWIPE_SLOPE) return
        // The click that follows letting go must not press the tab the finger ended on.
        swallow.current = true
        window.setTimeout(() => (swallow.current = false), 120)
        onSwipe(dx < 0 ? 'left' : 'right')
      }}
      onClickCapture={(e) => {
        if (!swallow.current) return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      {/* beUI's Tabs (icons="selected"): the picked tab opens its icon beside its name on a sliding pill, and ticks when Sounds is on. */}
      <div className="mx-auto w-fit max-w-full rounded-full bg-surface p-1 shadow-[0_0_0_1px_var(--ring),0_6px_18px_rgb(0_0_0/0.12)]">
      <Tabs<Tab> className="ai-scope" icons="selected" sound={sounds.enabled()} value={current} onValueChange={onSelect}>
        <TabsList className="mx-auto flex gap-0 bg-transparent p-0" wrapperClassName="rounded-full">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id} icon={<Icon name={tab.icon} size={17} />} className="min-h-12 px-3.5 text-[0.8125rem] short:min-h-11">
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      </div>
    </nav>
  )
}
