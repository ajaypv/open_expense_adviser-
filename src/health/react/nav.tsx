/**
 * The bar of the Health side, as in Samsung Health and the old Health to AI app, drawn in the app's own look: the only way between its
 * places. A rounded pill floats clear of the screen's edges with Home, Vitals (heart, sleep and activity, which share one page with a switch
 * at its top), AI, and last the Money/Health switch; beside it, apart, a round Scan button. (More is the round button at the top of the screen, as Settings is on the Money side.)
 */
import { Button } from '../../components/motion/button/base'
import { useAppSwipe, useBarSwipe } from '../../ui/barSwipe'
import { Tabs, TabsList, TabsTrigger } from '../../components/motion/tabs'
import { haptics } from '../core/haptics'
import { sounds } from '../core/sounds'
import { HealthIcon } from '../ui/HealthIcon'
import type { IconName } from '../ui/icons'
import type { TabId } from '../core/store'

/** The three tabs that share the Vitals page. Each is still a tab of its own for links ("open Sleep"); the bar shows them as one place. */
export const VITALS: TabId[] = ['heart', 'sleep', 'activity']
export const isVitals = (id: TabId) => VITALS.includes(id)
/** The one of the three that was open last, which is where the Vitals place goes when it is tapped. */
let lastVitals: TabId = 'heart'

const PLACES: { id: TabId | 'vitals'; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Home', icon: 'home' },
  { id: 'vitals', label: 'Vitals', icon: 'pulse' },
  { id: 'ai', label: 'Coach', icon: 'assistant' },
  { id: 'more', label: 'More', icon: 'more' },
]

export const TAB_TITLES: Record<TabId, string> = { today: 'Home', heart: 'Heart', sleep: 'Sleep', activity: 'Activity', ai: 'Coach', more: 'More' }

/**
 * Scan, apart from the pill and last of all: a round button, as in Samsung Health, that opens the camera to scan a meal. It is not a place,
 * so it sits outside the pill of places and is never marked as the current one.
 */
function ScanButton({ onScan }: { onScan: () => void }) {
  return (
    // beUI's Button as a round icon: it presses in and ticks, and `ai-scope` gives it the app's colours.
    <Button
      type="button"
      size="icon"
      variant="secondary"
      sound={sounds.enabled()}
      onClick={() => {
        haptics.tap()
        onScan()
      }}
      aria-label="Scan food"
      className="ai-scope relative h-12 w-12 shrink-0 border-0 bg-surface text-ink shadow-[0_0_0_1px_var(--ring),0_6px_18px_rgb(0_0_0/0.12)] short:h-11 short:w-11"
    >
      <HealthIcon name="scan" size={24} />
      <HealthIcon name="plus" size={11} className="absolute" />
    </Button>
  )
}

/**
 * The bar. Until Health has data to show (no Health Connect, or no permission yet) there are no places to go to, and nothing to log a meal
 * in, so `switchOnly` draws nothing; the Money / Health switch at the top right is still there, so the way back is never lost.
 *
 * The places are beUI's Tabs (icons="selected"): a pill slides to the picked place and opens its icon beside the name, and the others are
 * just their names. Its soft tick plays on a pick when Sounds is on (More). `ai-scope` gives the beUI parts the app's colours.
 */
export function HealthBottomNav({
  current,
  onSelect,
  onScan,
  switchOnly = false,
}: {
  current: TabId
  onSelect: (id: TabId) => void
  /** Opens the camera to scan a meal; without it there is no Scan button. */
  onScan?: () => void
  switchOnly?: boolean
}) {
  const swipe = useBarSwipe(useAppSwipe())
  if (isVitals(current)) lastVitals = current
  // Until there is something to go to the bar is not drawn; the Money / Health switch at the top is always there.
  if (switchOnly) return null
  // More is the round button at the top of the screen, not a place, so on it no place is picked.
  const picked = isVitals(current) ? 'vitals' : PLACES.some((p) => p.id === current) ? current : ''
  return (
    <nav
      aria-label="Main"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-30 pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-2"
    >
      <div className={`pointer-events-auto mx-auto flex w-fit max-w-full items-center justify-center gap-2 ${swipe.className}`} {...swipe.handlers}>
        <div
          className="flex min-w-0 max-w-[22rem] items-center rounded-full bg-surface p-1 shadow-[0_0_0_1px_var(--ring),0_6px_18px_rgb(0_0_0/0.12)]"
        >
          <Tabs
              className="ai-scope min-w-0"
              icons="selected"
              sound={sounds.enabled()}
              value={picked}
              onValueChange={(v) => {
                haptics.tap()
                onSelect(v === 'vitals' ? lastVitals : (v as TabId))
              }}
            >
              <TabsList className="gap-0 bg-transparent p-0" wrapperClassName="rounded-full">
                {PLACES.map((p) => (
                  <TabsTrigger key={p.id} value={p.id} icon={<HealthIcon name={p.icon} size={16} />} className="min-h-12 px-3.5 text-[0.8125rem] short:min-h-11">
                    {p.label}
                  </TabsTrigger>
                ))}
              </TabsList>
          </Tabs>
        </div>
        {onScan && <ScanButton onScan={onScan} />}
      </div>
    </nav>
  )
}
