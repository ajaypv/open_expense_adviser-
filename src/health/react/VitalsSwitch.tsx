import { haptics } from '../core/haptics'
import type { TabId } from '../core/store'
import { HealthIcon } from '../ui/HealthIcon'
import type { IconName } from '../ui/icons'

const OPTIONS: { id: TabId; label: string; icon: IconName }[] = [
  { id: 'heart', label: 'Recovery', icon: 'heart' },
  { id: 'sleep', label: 'Sleep', icon: 'moon' },
  { id: 'activity', label: 'Strain', icon: 'activity' },
]

/**
 * The switch at the top of the Vitals page: heart, sleep and activity are one place in the bar and one page, and this is how to move between
 * them. They are still three tabs underneath, so a link anywhere in the app that says "open Sleep" lands here with Sleep picked.
 */
export function VitalsSwitch({ tab, onSelect }: { tab: TabId; onSelect: (id: TabId) => void }) {
  return (
    <div role="group" aria-label="Recovery, sleep or strain" className="grid grid-cols-3 gap-1 rounded-full bg-surface-2 p-1 shadow-[inset_0_0_0_1px_var(--ring)]">
      {OPTIONS.map((o) => {
        const on = o.id === tab
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => {
              if (on) return
              haptics.select()
              onSelect(o.id)
            }}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none ${on ? 'bg-btn text-btn-ink' : 'text-ink-2 active:bg-surface'}`}
          >
            <HealthIcon name={o.icon} size={16} />
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
