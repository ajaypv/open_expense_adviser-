/**
 * The bar of the Health side, as in Samsung Health and the old Health to AI app, drawn in the app's own look: the only way between its
 * places. A rounded pill floats clear of the screen's edges with Home, Vitals (heart, sleep and activity, which share one page with a switch
 * at its top), AI, and last the Money/Health switch; beside it, apart, a round Scan button. (More is the round button at the top of the screen, as Settings is on the Money side.)
 */
import { ModeSwitchTab } from '../../ui/ModeSwitchTab'
import { haptics } from '../core/haptics'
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
]

export const TAB_TITLES: Record<TabId, string> = { today: 'Home', heart: 'Heart', sleep: 'Sleep', activity: 'Activity', ai: 'Coach', more: 'More' }

/**
 * Scan, apart from the pill and last of all: a round button, as in Samsung Health, that opens the camera to scan a meal. It is not a place,
 * so it sits outside the pill of places and is never marked as the current one.
 */
function ScanButton({ onScan }: { onScan: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptics.tap()
        onScan()
      }}
      aria-label="Scan food"
      className="relative flex size-12 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring),0_6px_18px_rgb(0_0_0/0.12)] active:opacity-80 short:size-11"
    >
      <HealthIcon name="scan" size={24} />
      <HealthIcon name="plus" size={11} className="absolute" />
    </button>
  )
}

/**
 * The bar. Until Health has data to show (no Health Connect, or no permission yet) there are no places to go to, and nothing to log a meal
 * in, so `switchOnly` leaves just the Money/Health switch: the way back is never lost.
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
  if (isVitals(current)) lastVitals = current
  return (
    <nav
      aria-label="Main"
      className="pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-2"
    >
      <div className="flex items-center justify-center gap-2">
        <ul
          className={`grid rounded-full bg-surface p-1 shadow-[0_0_0_1px_var(--ring),0_6px_18px_rgb(0_0_0/0.12)] ${switchOnly ? 'w-24 grid-cols-1' : 'min-w-0 max-w-80 flex-1 grid-cols-4'}`}
        >
          {(switchOnly ? [] : PLACES).map((p) => {
            const active = p.id === 'vitals' ? isVitals(current) : p.id === current
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onSelect(p.id === 'vitals' ? lastVitals : p.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] font-medium short:min-h-11 ${active ? 'bg-surface-2 text-ink' : 'text-muted'}`}
                >
                  <HealthIcon name={p.icon} size={20} />
                  <span className="short:sr-only">{p.label}</span>
                </button>
              </li>
            )
          })}
          <li>
            <ModeSwitchTab />
          </li>
        </ul>
        {onScan && !switchOnly && <ScanButton onScan={onScan} />}
      </div>
    </nav>
  )
}
