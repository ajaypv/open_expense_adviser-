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

/** The three tabs that share the Vitals sub-views. Each is still a tab of its own for links ("open Sleep"). */
export const VITALS: TabId[] = ['heart', 'sleep', 'activity']
export const isVitals = (id: TabId) => VITALS.includes(id)

const PLACES: { id: TabId | 'vitals'; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Home', icon: 'home' },
  { id: 'vitals', label: 'Vitals', icon: 'pulse' },
  { id: 'food', label: 'Food', icon: 'food' },
  { id: 'ai', label: 'Coach', icon: 'assistant' },
]

export const TAB_TITLES: Record<TabId, string> = { today: 'Home', vitals: 'Health monitor', heart: 'Recovery', sleep: 'Sleep', activity: 'Strain', journal: 'Activity', food: 'Food', ai: 'Coach', more: 'More', whoop: 'WHOOP Home', profile: 'Profile' }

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
      className="ai-scope relative h-12 w-12 shrink-0 border-0 bg-surface/90 text-ink backdrop-blur-xl shadow-[0_0_0_1.5px_color-mix(in_srgb,var(--health-recovery,#2E947F)_55%,transparent),0_10px_28px_rgb(0_0_0/0.45)] short:h-11 short:w-11"
    >
      <HealthIcon name="scan" size={24} />
      <HealthIcon name="plus" size={11} className="absolute" />
    </Button>
  )
}

/**
 * Before Health Connect is ready, Home and More remain available for local features such as Screen time.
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
  const places = switchOnly ? PLACES.filter(p => p.id === 'today' || p.id === 'food') : PLACES
  // More is the round button at the top of the screen, not a place, so on it no place is picked.
  const picked = current === 'vitals' || isVitals(current) ? 'vitals' : PLACES.some((p) => p.id === current) ? current : ''
  return (
    <nav
      aria-label="Main"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-bg via-bg/85 to-transparent pt-8 pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]"
    >
      <div className={`pointer-events-auto mx-auto flex w-fit max-w-full items-center justify-center gap-2 ${swipe.className}`} {...swipe.handlers}>
        <div
          className="flex min-w-0 max-w-[22rem] items-center rounded-full bg-surface/90 p-1 backdrop-blur-xl shadow-[0_0_0_1px_var(--ring),0_10px_30px_rgb(0_0_0/0.45)]"
        >
          <Tabs
              className="ai-scope min-w-0"
              icons="selected"
              sound={sounds.enabled()}
              value={picked}
              onValueChange={(v) => {
                haptics.tap()
                onSelect(v === 'vitals' ? 'vitals' : (v as TabId))
              }}
            >
              <TabsList className="gap-0 bg-transparent p-0" wrapperClassName="rounded-full">
                {places.map((p) => (
                  <TabsTrigger key={p.id} value={p.id} icon={<HealthIcon name={p.icon} size={16} />} className="min-h-12 px-2 text-[0.75rem] min-[400px]:px-3 min-[400px]:text-[0.8125rem] short:min-h-11">
                    {p.label}
                  </TabsTrigger>
                ))}
              </TabsList>
          </Tabs>
        </div>
        {onScan && !switchOnly && <ScanButton onScan={onScan} />}
      </div>
    </nav>
  )
}
