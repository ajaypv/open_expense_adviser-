import { Switch } from '../screens/settings/parts'
import { setModeEnabled, useEnabledModes, type AppMode } from './appMode'
import type { IconName } from './Icon'

/** Where the code lives: anyone can read it, report a problem or send a change. */
export const REPO_URL = 'https://github.com/ajaypv/open_expense_adviser-'

const PARTS: { id: AppMode; label: string; detail: string; icon: IconName }[] = [
  { id: 'money', label: 'Money', detail: 'Log spending by typing it, budgets, insights and a map of where it went. Always on.', icon: 'card' },
  { id: 'health', label: 'Health', detail: 'Steps, sleep, heart and food, read from Health Connect on this phone.', icon: 'heart' },
  { id: 'connect', label: 'Connect', detail: 'Find people nearby to walk, run or work out with, and plan it together.', icon: 'pin' },
  { id: 'walk', label: 'Walk', detail: 'Live illustrated neighborhood map, walking friends, leaderboard, chats and badges.', icon: 'bolt' },
  { id: 'dress', label: 'Style', detail: 'Swipe to mix and match tops, bottoms and shoes from your wardrobe.', icon: 'spark' },
]

/** One switch for each part of the app. Money is the base and stays on; the other two can be turned off here, at the start and in Settings. */
export function AppParts() {
  const on = useEnabledModes()
  return (
    <div className="divide-y divide-line overflow-hidden rounded-3xl bg-surface px-4 shadow-[0_0_0_1px_var(--ring)]">
      {PARTS.map((p) => (
        <div key={p.id} className="py-2">
          <Switch label={p.label} detail={p.detail} icon={p.icon} checked={on.includes(p.id)} disabled={p.id === 'money'} onChange={(v) => setModeEnabled(p.id, v)} />
        </div>
      ))}
    </div>
  )
}

/** The open-source line: what it is, and a way in for anyone who wants to read it or help. */
export function OpenSourceNote({ className = '' }: { className?: string }) {
  return (
    <p className={`text-sm text-ink-2 ${className}`}>
      Free and open source, with no account and no ads.{' '}
      <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink underline">
        View it on GitHub
      </a>{' '}
      to read the code, report a problem or contribute.
    </p>
  )
}
