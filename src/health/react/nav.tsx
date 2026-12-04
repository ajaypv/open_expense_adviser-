/**
 * The two bars of the Health side, as in Samsung Health and the old Health to AI app, drawn in the app's own look.
 * The bottom bar moves between the app's places (Home, AI, More), like the Money bar. The pill at the top moves between the body's
 * sections (Today, Heart, Sleep, Activity) and is only there while one of them is open.
 */
import { HealthIcon } from '../ui/HealthIcon'
import type { IconName } from '../ui/icons'
import type { TabId } from '../core/store'

export const SECTIONS: { id: TabId; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Today', icon: 'home' },
  { id: 'heart', label: 'Heart', icon: 'pulse' },
  { id: 'sleep', label: 'Sleep', icon: 'moon' },
  { id: 'activity', label: 'Activity', icon: 'activity' },
]

const PLACES: { id: TabId; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Home', icon: 'home' },
  { id: 'ai', label: 'AI', icon: 'sparkles' },
  { id: 'more', label: 'More', icon: 'more' },
]

export const TAB_TITLES: Record<TabId, string> = { today: 'Home', heart: 'Heart', sleep: 'Sleep', activity: 'Activity', ai: 'AI', more: 'More' }

export const inSection = (id: TabId) => SECTIONS.some((s) => s.id === id)

/** The bottom bar: Home stays lit while any of the body's sections is open. */
export function HealthBottomNav({ current, onSelect }: { current: TabId; onSelect: (id: TabId) => void }) {
  return (
    <nav aria-label="Main" className="border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]">
      <ul className="grid grid-cols-3">
        {PLACES.map((p) => {
          const active = p.id === current || (p.id === 'today' && inSection(current))
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onSelect(p.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-xs font-medium short:min-h-11 ${active ? 'text-ink' : 'text-muted'}`}
              >
                <span className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? 'bg-surface-2' : ''}`}>
                  <HealthIcon name={p.icon} size={21} />
                </span>
                <span className="short:sr-only">{p.label}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** The pill at the top of Home, Heart, Sleep and Activity. Icons only, each with its name for a screen reader. */
export function SectionPill({ current, onSelect }: { current: TabId; onSelect: (id: TabId) => void }) {
  return (
    <nav aria-label="Sections" className="mt-3">
      <ul className="grid grid-cols-4 gap-1 rounded-full bg-surface-2 p-1">
        {SECTIONS.map((s) => {
          const active = s.id === current
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onSelect(s.id)}
                aria-current={active ? 'page' : undefined}
                aria-label={s.label}
                title={s.label}
                className={`flex h-10 w-full items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none ${
                  active ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--ring)]' : 'text-muted'
                }`}
              >
                <HealthIcon name={s.icon} size={20} />
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
