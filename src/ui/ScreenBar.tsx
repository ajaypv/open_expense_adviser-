import type { Goal } from '../db/schema'
import { GoalsButton } from './GoalsButton'
import { Icon } from './Icon'
import { ModeSwitch } from './ModeSwitch'

/** The round button at the top right of a screen that opens Settings: the one place Settings is reached from. */
export function SettingsButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Settings"
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] active:opacity-70 [@media(hover:hover)]:hover:bg-surface-2"
    >
      <Icon name="sliders" size={20} />
    </button>
  )
}

/** The round button beside Settings that opens your year as reels: a tile with a play mark, the same size and look as Settings. */
export function ReelsButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Your year in reels"
      aria-haspopup="dialog"
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-[0_0_0_1px_var(--ring)] active:opacity-70 [@media(hover:hover)]:hover:bg-surface-2"
    >
      <Icon name="reels" size={20} />
    </button>
  )
}

interface ActionProps {
  onOpenSettings?: () => void
  onOpenReels?: () => void
  /** The goals, for what the Goals button says in words; with `onOpenGoals` it puts the Goals button first. */
  goals?: Goal[]
  onOpenGoals?: () => void
}

/** The top right of a screen: the round buttons for Goals and your year as reels (when there is a year to show), then the small Money / Health switch, which is always last. Settings is a tab in the bottom bar. */
export function HeaderActions({ onOpenReels, goals, onOpenGoals }: ActionProps) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      {onOpenGoals && <GoalsButton goals={goals ?? []} onClick={onOpenGoals} />}
      {onOpenReels && <ReelsButton onClick={onOpenReels} />}
      <ModeSwitch />
    </div>
  )
}

/**
 * The top of Activity and Insights, laid out like the top of Home: the name of the screen on the left in the title face, the round
 * buttons on the right (reels, then Settings). Without a handler (a screen drawn on its own) there is only the title.
 */
export function ScreenBar({ title, ...actions }: { title: string } & ActionProps) {
  return (
    <header className="flex items-center justify-between gap-3 pt-3">
      <h1 className="type-greeting min-w-0 truncate">{title}</h1>
      <HeaderActions {...actions} />
    </header>
  )
}
