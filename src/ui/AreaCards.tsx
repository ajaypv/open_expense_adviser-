import { HeartPulse, Wallet, ChevronRight } from 'lucide-react'
import { useAppMode, useEnabledModes, type AppMode } from './appMode'
import { requestProfile } from './profileLink'

const AREAS: { id: Extract<AppMode, 'money' | 'health'>; title: string; sub: string; Icon: typeof Wallet }[] = [
  { id: 'money', title: 'Money', sub: 'Currency • Accounts • Budget • Regular payments • Auto-log', Icon: Wallet },
  { id: 'health', title: 'Health', sub: 'Health Connect • Reminders • Voice • Sensors • Sky', Icon: HeartPulse },
]

/**
 * Money and Health as two compact cards side by side (they scroll sideways when the screen is narrow): the one you are in is marked, and the other
 * switches to that half and opens its full settings. Pressing the one you are in opens its full settings here. What belongs to the whole app (look, text size, updates)
 * stays on the profile's first page.
 */
export function AreaCards({ current, onOpen }: { current: 'money' | 'health'; /** Opens the full settings of the part you are in. */ onOpen: () => void }) {
  const { setMode } = useAppMode()
  const on = useEnabledModes()
  const areas = AREAS.filter((a) => on.includes(a.id) || a.id === current)
  if (areas.length < 2) return null
  return (
    <section aria-label="Your settings by part of the app" className="-mx-5 mt-5">
      <ul className="flex snap-x snap-mandatory scroll-pl-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        {areas.map(({ id, title, sub, Icon }) => {
          const here = id === current
          return (
            <li key={id} className="w-[min(15rem,72%)] shrink-0 snap-start">
              <button
                type="button"
                aria-current={here ? 'page' : undefined}
                onClick={() => {
                  if (here) return onOpen()
                  requestProfile(id, true)
                  setMode(id)
                }}
                className={`flex h-full min-h-[9.5rem] w-full flex-col justify-between rounded-3xl p-4 text-left shadow-[0_0_0_1px_var(--ring)] active:opacity-80 ${here ? 'bg-btn text-btn-ink' : 'bg-surface text-ink'}`}
              >
                <span className="flex items-center justify-between">
                  <span className={`text-xs font-semibold tracking-wide ${here ? 'opacity-80' : 'text-ink-2'}`}>{here ? 'YOU ARE HERE' : 'SWITCH'}</span>
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span>
                  <span className="type-title block">{title}</span>
                  <span className={`mt-1 line-clamp-2 block text-sm ${here ? 'opacity-80' : 'text-ink-2'}`}>{sub}</span>
                </span>
                <span className="mt-3 flex items-center justify-between text-sm font-medium">
                  <span>All settings</span>
                  <ChevronRight size={18} aria-hidden="true" className={here ? '' : 'text-ink-2'} />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
